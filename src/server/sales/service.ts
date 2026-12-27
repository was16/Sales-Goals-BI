import "server-only";
import type { z } from "zod";
import { isMonth, shiftMonth } from "@/lib/month";
import { AMOUNT_MESSAGE } from "@/server/amount";
import { canManage, listSellers, requireOrganization } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import {
  pageSchema,
  saleNumberSchema,
  type cancelReturnSchema,
  type cancelSaleSchema,
  type recordSaleSchema,
  type returnSaleSchema,
} from "./schema";
import { toReturn, toSale } from "./view";

const PAGE_SIZE = 50;

/** Translates the error codes about sales; rethrows anything else. */
export function salesError(error: { code: string }) {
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
  const [sales, returns, total, sellers] = await Promise.all([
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
  };
}

/** One sale with all its returns, or null if the user cannot see a sale with that number. */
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
        "id, number, sold_on, amount, canceled_at, source, external_id, memberships(display_name), sale_returns(id, returned_on, amount, canceled_at)",
      )
      .eq("organization_id", organizationId)
      .eq("number", number.data)
      .order("returned_at", { referencedTable: "sale_returns", ascending: false })
      .order("id", { referencedTable: "sale_returns" })
      .maybeSingle(),
  ]);
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    ...toSale(data, today, permissions),
    returns: data.sale_returns.map((row) => toReturn({ ...row, sales: data }, today, permissions)),
  };
}

export async function recordSale({
  organizationId,
  amount,
  sellerId,
}: z.infer<typeof recordSaleSchema>): Promise<{ number: number; error?: never } | { error: string }> {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_sale", {
    organization_id: organizationId,
    amount,
    seller_id: sellerId,
  });
  return error ? { error: salesError(error) } : { number: data };
}

export async function cancelSale({
  organizationId,
  saleId,
}: z.infer<typeof cancelSaleSchema>): Promise<{ error?: string }> {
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
}: z.infer<typeof returnSaleSchema>): Promise<{ error?: string }> {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("return_sale", {
    organization_id: organizationId,
    sale_id: saleId,
    amount,
  });
  return error ? { error: salesError(error) } : {};
}

export async function cancelReturn({
  organizationId,
  returnId,
}: z.infer<typeof cancelReturnSchema>): Promise<{ error?: string }> {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_return", {
    organization_id: organizationId,
    return_id: returnId,
  });
  return error ? { error: salesError(error) } : {};
}
