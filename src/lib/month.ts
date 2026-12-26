// A month is a "YYYY-MM" string, so months sort and compare as text.

const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** True for months from 2000-01 to 2099-12. */
export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
}

/** The month `by` months later, or null outside the range of `isMonth`. */
export function shiftMonth(month: string, by: number): string | null {
  const [year, number] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, number - 1 + by)).toISOString().slice(0, 7);
  return isMonth(shifted) ? shifted : null;
}

/** For example, "December 2026". */
export function formatMonth(month: string) {
  return monthFormat.format(new Date(`${month}-01T00:00:00Z`));
}
