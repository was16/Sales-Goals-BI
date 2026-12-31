import "server-only";
import type { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { isMonth, shiftMonth } from "@/lib/month";
import { AMOUNT_MESSAGE } from "@/server/amount";
import { canManage, listSellers, requireOrganization } from "@/server/organizations/service";
import { getSellableProducts } from "@/server/products/service";
import { createClient } from "@/server/supabase/server";
import {
  LINES_MESSAGE,
  pageSchema,
  REPEATED_MESSAGE,
  RETURN_LINES_MESSAGE,
  saleNumberSchema,
  type cancelReturnSchema,
  type cancelSaleSchema,
  type recordSaleSchema,
  type returnSaleSchema,
} from "./schema";
import { toLines, toReturn, toReturnedLines, toSale } from "./view";

const PAGE_SIZE = 50;

/** What went wrong, for a form: one message about the whole form, or messages by field. */
type SalesError = Pick<FormState, "message" | "errors">;

/** The fields of a line, by the names that the database uses. */
const LINE_FIELDS: Record<string, string> = {
  product_id: "productId",
  sale_item_id: "saleItemId",
};

/** Translates the error codes about sales; rethrows anything else. */
export function salesError(error: { code: string; details?: string; hint?: string }): SalesError {
  // The database gives the positions of the lines with the problem. For example, "0,2".
  const onLines = (field: string, message: string): SalesError => ({
    errors: Object.fromEntries(
      (error.details ?? "").split(",").map((position) => [`items[${position}].${field}`, [message]]),
    ),
  });

  switch (error.code) {
    case "SG027":
      return { errors: { items: [LINES_MESSAGE] } };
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
      return { errors: { amount: ["The refund is higher than the value of these products."] } };
    case "SG041":
      return onLines("productId", REPEATED_MESSAGE);
    default:
      return { message: salesMessage(error) };
  }
}

function salesMessage(error: { code: string }) {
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

/** Only the database works out the day, so that the pages and the write functions always agree. */
async function getToday(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_day", { organization_id: organizationId });
  if (error) throw error;
  return data;
}

/** First and last row of a page, plus one row that tells whether there is another page. */
function pageRange(page: number): [from: number, to: number] {
  const from = (page - 1) * PAGE_SIZE;
  return [from, from + PAGE_SIZE];
}

function toPage<Row, Item>(rows: Row[], page: number, toItem: (row: Row) => Item) {
  return { items: rows.slice(0, PAGE_SIZE).map(toItem), page, hasNext: rows.length > PAGE_SIZE };
}

/**
 * The sales and returns of the requested month, or of the current one if it is missing, invalid
 * or in the future. RLS limits sellers to their own.
 */
export async function getSales(
  organizationId: string,
  requested: { month: unknown; page: unknown; returnsPage: unknown },
) {
  const { role, permissions } = await requireOrganization(organizationId);
  const today = await getToday(organizationId);
  const currentMonth = today.slice(0, "YYYY-MM".length);
  const month =
    isMonth(requested.month) && requested.month <= currentMonth ? requested.month : currentMonth;
  const page = pageSchema.parse(requested.page);
  const returnsPage = pageSchema.parse(requested.returnsPage);
  const start = `${month}-01`;
  const end = `${shiftMonth(month, 1) ?? "2100-01"}-01`;

  const supabase = await createClient();
  const [sales, returns, total, sellers, products] = await Promise.all([
    supabase
      .from("sales")
      .select(
        "number, sold_on, amount, canceled_at, source, external_id, memberships(display_name), sale_returns(amount, canceled_at)",
      )
      .eq("organization_id", organizationId)
      .gte("sold_on", start)
      .lt("sold_on", end)
      .order("number", { ascending: false })
      .range(...pageRange(page)),
    supabase
      .from("sale_returns")
      .select("id, returned_on, amount, canceled_at, sales(number, memberships(display_name))")
      .eq("organization_id", organizationId)
      .gte("returned_on", start)
      .lt("returned_on", end)
      .order("returned_at", { ascending: false })
      .order("id")
      .range(...pageRange(returnsPage)),
    supabase.rpc("sales_total", { organization_id: organizationId, month: start }),
    canManage(role) ? listSellers(organizationId) : null,
    permissions.includes("record_sales") ? getSellableProducts(organizationId) : null,
  ]);
  if (sales.error) throw sales.error;
  if (returns.error) throw returns.error;
  if (total.error) throw total.error;

  return {
    month,
    currentMonth,
    total: total.data,
    sales: toPage(sales.data, page, (row) => toSale(row, today, permissions)),
    returns: toPage(returns.data, returnsPage, (row) => toReturn(row, today, permissions)),
    /** Null for sellers, who only see and record their own sales. */
    sellers,
    /** What can be sold. Null for people who cannot record sales. */
    products,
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
        "id, number, sold_on, amount, canceled_at, source, external_id, memberships(display_name), sale_items(id, name, code, list_price, price), sale_returns(id, returned_on, amount, fee, canceled_at, sale_return_items(sale_item_id))",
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

export async function recordSale({
  organizationId,
  items,
  sellerId,
}: z.infer<typeof recordSaleSchema>): Promise<
  { number: number; error?: never } | { error: SalesError }
> {
  await requireOrganization(organizationId);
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
}: z.infer<typeof cancelSaleSchema>): Promise<{ error?: SalesError }> {
  await requireOrganization(organizationId);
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
}: z.infer<typeof returnSaleSchema>): Promise<{ error?: SalesError }> {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("return_sale", {
    organization_id: organizationId,
    sale_id: saleId,
    amount,
    items: items?.map(({ saleItemId }) => ({ sale_item_id: saleItemId })),
  });
  // The only code whose text is not the one of a new sale.
  if (error?.code === "SG027") return { error: { errors: { items: [RETURN_LINES_MESSAGE] } } };
  return error ? { error: salesError(error) } : {};
}

export async function cancelReturn({
  organizationId,
  returnId,
}: z.infer<typeof cancelReturnSchema>): Promise<{ error?: SalesError }> {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_return", {
    organization_id: organizationId,
    return_id: returnId,
  });
  return error ? { error: salesError(error) } : {};
}
