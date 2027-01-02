/** Must match the currency_code type in the database. */
export const CURRENCIES = ["USD", "BRL", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Whole cents, because sums of decimals are not exact. */
export function toCents(amount: number) {
  return Math.round(amount * 100);
}
