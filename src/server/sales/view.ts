import type { Permission } from "@/lib/permissions";

type SaleRow = {
  number: number;
  sold_on: string;
  amount: number;
  canceled_at: string | null;
  source: "manual" | "webhook";
  external_id: string | null;
  memberships: { display_name: string };
  sale_returns: { amount: number; canceled_at: string | null }[];
};

type ReturnRow = {
  id: string;
  returned_on: string;
  amount: number;
  canceled_at: string | null;
  sales: { number: number; memberships: { display_name: string } };
};

// Whole cents, because sums of decimals are not exact.
const toCents = (amount: number) => Math.round(amount * 100);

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
    canCancel: !canceled && row.returned_on >= today && permissions.includes("return_sales"),
  };
}
