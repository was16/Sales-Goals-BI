import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { shiftMonth } from "@/lib/month";
import { AMOUNT_MESSAGE } from "@/server/amount";
import { canManage, listSellers, requireOrganization } from "@/server/organizations/service";
import { getProductChoices } from "@/server/products/service";
import { createClient } from "@/server/supabase/server";
import type { Message } from "@/texts/messages";
import {
  LINES_MESSAGE,
  listSchema,
  REPEATED_MESSAGE,
  RETURN_LINES_MESSAGE,
  saleNumberSchema,
  type cancelReturnSchema,
  type cancelSaleSchema,
  type findSaleSchema,
  type recordSaleSchema,
  type returnSaleSchema,
} from "./schema";
import { toLines, toReturn, toReturnedLines, toSale } from "./view";

const PAGE_SIZE = 20;

/** The fields of a line, by the names that the database uses. */
const LINE_FIELDS: Record<string, string> = {
  product_id: "productId",
  sale_item_id: "saleItemId",
};

/** Translates the error codes about sales; rethrows anything else. */
export function salesError(error: { code: string; details?: string; hint?: string }): Problem {
  // The database gives the positions of the lines with the problem. For example, "0,2".
  const onLines = (field: string, sentence: Message): Problem => ({
    errors: Object.fromEntries(
      (error.details ?? "")
        .split(",")
        .map((position) => [`items[${position}].${field}`, [{ sentence }]]),
    ),
  });

  switch (error.code) {
    case "SG027":
      return { errors: { items: [{ sentence: LINES_MESSAGE }] } };
    case "SG028": {
      const field = error.hint ?? "";
      return onLines(LINE_FIELDS[field] ?? field, "Check this value.");
    }
    case "SG029":
      return onLines("productId", "This product was not found.");
    case "SG030":
      return onLines("productId", "This product was archived.");
    case "SG033":
      return onLines("saleItemId", "This was already returned.");
    case "SG034":
      return {
        errors: {
          amount: [{ sentence: "The refund is higher than the value of these products." }],
        },
      };
    case "SG041":
      return onLines("productId", REPEATED_MESSAGE);
    default:
      return { message: { sentence: salesMessage(error) } };
  }
}

function salesMessage(error: { code: string }): Message {
  switch (error.code) {
    case "42501":
      return "You no longer have permission to do this.";
    case "SG004":
      return "This person is not a seller in this organization.";
    case "SG005":
      return AMOUNT_MESSAGE;
    case "SG008":
      return "This sale was not found.";
    case "SG009":
      return "This was already canceled.";
    case "SG010":
      return "The day is over, so this can no longer be canceled.";
    case "SG011":
      return "This sale has a return, so it cannot be canceled.";
    case "SG012":
      return "Returns start on the day after the sale. Until then, cancel the sale instead.";
    case "SG013":
      return "The return is higher than the amount left.";
    case "SG031":
      return "The total goes up to 9999999999.99.";
    case "SG032":
      return "This page is out of date. Reload it and try again.";
    default:
      throw error;
  }
}

/**
 * For who lost the permission with the page open. Without a call, it is not recorded as an attempt to
 * get around the app. The database checks it again.
 */
const REFUSED = { error: salesError({ code: "42501" }) };

/** Only the database works out the day, so that the pages and the write functions always agree. */
async function getToday(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_day", { organization_id: organizationId });
  if (error) throw error;
  return data;
}

type Answer<Row> = {
  data: Row[] | null;
  count: number | null;
  error: { code: string } | null;
};

/** One page of a list, with the number of all its rows. A page past the end gives the first one. */
async function readPage<Row, Item>(
  requestedPage: number,
  read: (from: number, to: number) => PromiseLike<Answer<Row>>,
  toItem: (row: Row) => Item,
) {
  let page = requestedPage;
  let { data, count, error } = await read((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error?.code === "PGRST103" && page > 1) {
    page = 1;
    ({ data, count, error } = await read(0, PAGE_SIZE - 1));
  }
  if (error) throw error;
  return { items: (data ?? []).map(toItem), page, count: count ?? 0, pageSize: PAGE_SIZE };
}

/** What a list asks the database for. The days go from `start` until the day before `end`. */
type ListQuery = {
  organizationId: string;
  start: string;
  end: string;
  page: number;
  seller?: string;
  product?: string;
  status?: "active" | "canceled";
};

const SALE_FIELDS =
  "number, sold_on, amount, canceled_at, source, external_id, memberships(display_name), sale_items(name), sale_returns(amount, canceled_at)";

async function readSales(
  { organizationId, start, end, page, seller, product, status }: ListQuery,
  toItem: (row: Parameters<typeof toSale>[0]) => ReturnType<typeof toSale>,
) {
  const supabase = await createClient();
  return readPage(
    page,
    (from, to) => {
      const sales = supabase.from("sales");
      const options = { count: "exact" } as const;
      let query = product
        ? sales
            // A second time, so that each row keeps all its products.
            .select(`${SALE_FIELDS}, filter:sale_items!inner(product_id)`, options)
            .eq("filter.product_id", product)
        : sales.select(SALE_FIELDS, options);
      query = query
        .eq("organization_id", organizationId)
        .gte("sold_on", start)
        .lt("sold_on", end);
      if (seller) query = query.eq("seller_id", seller);
      if (status === "active") query = query.is("canceled_at", null);
      if (status === "canceled") query = query.not("canceled_at", "is", null);
      return query
        .order("number", { ascending: false })
        .order("position", { referencedTable: "sale_items" })
        .range(from, to);
    },
    toItem,
  );
}

const RETURN_FIELDS =
  "id, returned_on, amount, canceled_at, sales!inner(number, memberships(display_name)), sale_return_items(sale_items(name, position))";

async function readReturns(
  { organizationId, start, end, page, seller, product, status }: ListQuery,
  toItem: (row: Parameters<typeof toReturn>[0]) => ReturnType<typeof toReturn>,
) {
  const supabase = await createClient();
  return readPage(
    page,
    (from, to) => {
      const returns = supabase.from("sale_returns");
      const options = { count: "exact" } as const;
      let query = product
        ? returns
            .select(
              `${RETURN_FIELDS}, filter:sale_return_items!inner(sale_items!inner(product_id))`,
              options,
            )
            .eq("filter.sale_items.product_id", product)
        : returns.select(RETURN_FIELDS, options);
      query = query
        .eq("organization_id", organizationId)
        .gte("returned_on", start)
        .lt("returned_on", end);
      if (seller) query = query.eq("sales.seller_id", seller);
      if (status === "active") query = query.is("canceled_at", null);
      if (status === "canceled") query = query.not("canceled_at", "is", null);
      return query
        .order("returned_at", { ascending: false })
        .order("id")
        .range(from, to);
    },
    toItem,
  );
}

/**
 * The sales or the returns of the requested month, or of the current one if it is missing, invalid
 * or in the future. RLS limits sellers to their own.
 */
export async function getSales(organizationId: string, query: Record<string, unknown>) {
  const { role, permissions } = await requireOrganization(organizationId);
  const requested = listSchema.parse(query);
  const canRecord = permissions.includes("record_sales");
  // A filter that the person does not have is ignored, so that no row is missing without a reason.
  const filters = {
    seller: canManage(role) ? requested.seller : undefined,
    product: canRecord ? requested.product : undefined,
    status: requested.status,
  };

  const today = await getToday(organizationId);
  const currentMonth = today.slice(0, "YYYY-MM".length);
  const month =
    requested.month && requested.month <= currentMonth ? requested.month : currentMonth;
  const start = `${month}-01`;
  const end = `${shiftMonth(month, 1) ?? "2100-01"}-01`;
  const list = { organizationId, start, end, page: requested.page, ...filters };

  const supabase = await createClient();
  const [sales, returns, total, sellers, products] = await Promise.all([
    requested.tab === "sales" ? readSales(list, (row) => toSale(row, today, permissions)) : null,
    requested.tab === "returns"
      ? readReturns(list, (row) => toReturn(row, today, permissions))
      : null,
    supabase.rpc("sales_total", { organization_id: organizationId, month: start }),
    canManage(role) ? listSellers(organizationId) : null,
    canRecord ? getProductChoices(organizationId) : null,
  ]);
  if (total.error) throw total.error;

  return {
    month,
    currentMonth,
    /** Of the whole month. The filters do not change it. */
    total: total.data,
    filters,
    /** Only the list of the open tab is read. The other one is null. */
    sales,
    returns,
    /** Null for sellers, who only see and record their own sales. */
    sellers,
    /** Every product, for the filter. Null for people who cannot record sales, like the next one. */
    filterProducts: products && products.map(({ id, name }) => ({ id, name })),
    /** What can be sold. */
    products:
      products &&
      products
        .filter(({ archived }) => !archived)
        .map(({ id, name, price }) => ({ id, name, price })),
  };
}

/** One sale with its products and all its returns, or null if the user cannot see a sale with that number. */
export async function getSale(organizationId: string, requestedNumber: unknown) {
  const { permissions } = await requireOrganization(organizationId);
  const number = saleNumberSchema.safeParse(String(requestedNumber));
  if (!number.success) return null;

  const supabase = await createClient();
  const [today, { data, error }] = await Promise.all([
    getToday(organizationId),
    supabase
      .from("sales")
      .select(
        "id, number, sold_on, amount, canceled_at, source, external_id, memberships(display_name), sale_items(id, name, code, list_price, price), sale_returns(id, returned_on, amount, fee, canceled_at, sale_return_items(sale_item_id, sale_items(name, position)))",
      )
      .eq("organization_id", organizationId)
      .eq("number", number.data)
      .order("position", { referencedTable: "sale_items" })
      .order("returned_at", { referencedTable: "sale_returns", ascending: false })
      .order("id", { referencedTable: "sale_returns" })
      .maybeSingle(),
  ]);
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    ...toSale(data, today, permissions),
    /** Empty for sales from before the app had products. */
    lines: toLines(data.sale_items, data.sale_returns),
    returns: data.sale_returns.map((row) => ({
      ...toReturn({ ...row, sales: data }, today, permissions),
      ...toReturnedLines(row, data.sale_items),
    })),
  };
}

/** For the field that opens a sale by its number. */
export async function findSale({
  organizationId,
  number,
}: z.infer<typeof findSaleSchema>): Promise<{ error?: Problem }> {
  if (await getSale(organizationId, number)) return {};
  return { error: { errors: { number: [{ sentence: "This sale was not found." }] } } };
}

export async function recordSale({
  organizationId,
  items,
  sellerId,
}: z.infer<typeof recordSaleSchema>): Promise<
  { number: number; error?: never } | { error: Problem }
> {
  const { permissions } = await requireOrganization(organizationId);
  if (!permissions.includes("record_sales")) return REFUSED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_sale", {
    organization_id: organizationId,
    items: items.map(({ productId, price }) => ({ product_id: productId, price })),
    seller_id: sellerId,
  });
  return error ? { error: salesError(error) } : { number: data };
}

export async function cancelSale({
  organizationId,
  saleId,
}: z.infer<typeof cancelSaleSchema>): Promise<{ error?: Problem }> {
  const { permissions } = await requireOrganization(organizationId);
  if (!permissions.includes("cancel_sales")) return REFUSED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_sale", {
    organization_id: organizationId,
    sale_id: saleId,
  });
  return error ? { error: salesError(error) } : {};
}

export async function returnSale({
  organizationId,
  saleId,
  amount,
  items,
}: z.infer<typeof returnSaleSchema>): Promise<{ error?: Problem }> {
  const { permissions } = await requireOrganization(organizationId);
  if (!permissions.includes("return_sales")) return REFUSED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("return_sale", {
    organization_id: organizationId,
    sale_id: saleId,
    amount,
    items: items?.map(({ saleItemId }) => ({ sale_item_id: saleItemId })),
  });
  // The only code whose text is not the one of a new sale.
  if (error?.code === "SG027") return { error: { errors: { items: [{ sentence: RETURN_LINES_MESSAGE }] } } };
  return error ? { error: salesError(error) } : {};
}

export async function cancelReturn({
  organizationId,
  returnId,
}: z.infer<typeof cancelReturnSchema>): Promise<{ error?: Problem }> {
  const { permissions } = await requireOrganization(organizationId);
  if (!permissions.includes("return_sales")) return REFUSED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_return", {
    organization_id: organizationId,
    return_id: returnId,
  });
  return error ? { error: salesError(error) } : {};
}
