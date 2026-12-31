import { toCents } from "@/lib/money";
import type { Permission } from "@/lib/permissions";

type SaleRow = {
  number: number;
  sold_on: string;
  amount: number;
  canceled_at: string | null;
  source: "manual" | "webhook";
  external_id: string | null;
  memberships: { display_name: string };
  /** In the order of the sale. */
  sale_items: { name: string }[];
  sale_returns: { amount: number; canceled_at: string | null }[];
};

type ReturnRow = {
  id: string;
  returned_on: string;
  amount: number;
  canceled_at: string | null;
  sales: { number: number; memberships: { display_name: string } };
  sale_return_items: { sale_items: { name: string; position: number } }[];
};

type LineRow = {
  id: string;
  name: string;
  code: string;
  list_price: number;
  price: number;
};

type ReturnedLinesRow = {
  amount: number;
  /** The part of the amount that was not given back. */
  fee: number;
  canceled_at: string | null;
  sale_return_items: { sale_item_id: string }[];
};

export type Situation = "active" | "partly_returned" | "returned" | "canceled";

function situationOf(canceled: boolean, returnedCents: number, leftCents: number): Situation {
  if (canceled) return "canceled";
  if (returnedCents === 0) return "active";
  return leftCents > 0 ? "partly_returned" : "returned";
}

// The can* flags only decide which buttons appear: the database enforces the rules.

export function toSale(row: SaleRow, today: string, permissions: readonly Permission[]) {
  const returnedCents = row.sale_returns
    .filter(({ canceled_at }) => canceled_at === null)
    .reduce((sum, { amount }) => sum + toCents(amount), 0);
  const leftCents = toCents(row.amount) - returnedCents;
  const canceled = row.canceled_at !== null;

  return {
    number: row.number,
    day: row.sold_on,
    sellerName: row.memberships.display_name,
    amount: row.amount,
    returned: returnedCents / 100,
    left: leftCents / 100,
    canceled,
    situation: situationOf(canceled, returnedCents, leftCents),
    /** The names of the products. Empty for sales from before the app had them. */
    products: row.sale_items.map(({ name }) => name),
    source: row.source,
    /** The id of the sale in the system that sent it. Null for sales recorded by hand. */
    externalId: row.external_id,
    canCancel:
      !canceled &&
      row.sold_on >= today &&
      returnedCents === 0 &&
      permissions.includes("cancel_sales"),
    canReturn:
      !canceled && row.sold_on < today && leftCents > 0 && permissions.includes("return_sales"),
  };
}

export function toReturn(row: ReturnRow, today: string, permissions: readonly Permission[]) {
  const canceled = row.canceled_at !== null;

  return {
    id: row.id,
    saleNumber: row.sales.number,
    day: row.returned_on,
    sellerName: row.sales.memberships.display_name,
    amount: row.amount,
    canceled,
    /** The names of what came back, in the order of the sale. Empty for returns by amount. */
    products: row.sale_return_items
      .map(({ sale_items }) => sale_items)
      .toSorted((a, b) => a.position - b.position)
      .map(({ name }) => name),
    canCancel: !canceled && row.returned_on >= today && permissions.includes("return_sales"),
  };
}

/** The products of a sale, and which ones came back. */
export function toLines(items: readonly LineRow[], returns: readonly ReturnedLinesRow[]) {
  const returned = new Set(
    returns
      .filter(({ canceled_at }) => canceled_at === null)
      .flatMap(({ sale_return_items }) => sale_return_items.map(({ sale_item_id }) => sale_item_id)),
  );

  return items.map(({ id, name, code, list_price, price }) => ({
    id,
    name,
    code,
    price,
    /** The price of the list when it was sold. */
    listPrice: list_price,
    returned: returned.has(id),
  }));
}

/** What came back in a return, in the order of the sale, and how the money was split. */
export function toReturnedLines(row: ReturnedLinesRow, items: readonly LineRow[]) {
  const returned = new Set(row.sale_return_items.map(({ sale_item_id }) => sale_item_id));
  return {
    fee: row.fee,
    refunded: (toCents(row.amount) - toCents(row.fee)) / 100,
    /** The names of the products. Empty for returns by amount. */
    items: items.filter(({ id }) => returned.has(id)).map(({ name }) => name),
  };
}
