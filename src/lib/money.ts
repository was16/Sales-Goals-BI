/** Must match the currency_code type in the database. */
export const CURRENCIES = ["USD", "BRL", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export function formatMoney(amount: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}
