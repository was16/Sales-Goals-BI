/** Must match the currency_code type in the database. */
export const CURRENCIES = ["USD", "BRL", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export function formatMoney(amount: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

/** For the axis of a chart. For example, "R$10K". */
export function formatShortMoney(amount: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

const percentFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** For example, "75.20%". */
export function formatPercent(percent: number) {
  return `${percentFormat.format(percent)}%`;
}

/** Whole cents, because sums of decimals are not exact. */
export function toCents(amount: number) {
  return Math.round(amount * 100);
}
