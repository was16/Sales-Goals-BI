// The days that the audit searches. A day is a "YYYY-MM-DD" string, in the time zone of the
// organization, so `today` always comes from the server.
import { formatDay } from "@/lib/day";
import { isMonth, shiftMonth } from "@/lib/month";

export const PERIOD_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last-7-days", label: "Last 7 days" },
  { value: "last-30-days", label: "Last 30 days" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-year", label: "This year" },
  { value: "all", label: "All time" },
] as const;

export type PeriodOption = (typeof PERIOD_OPTIONS)[number]["value"];

/** Both days are included. All time has none. */
export type Days = { from: string; to: string } | { from: null; to: null };

/** The option is null for days that somebody chose. */
export type Period = { option: PeriodOption | null } & Days;

export const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2099-12-31";

const isOption = (value: unknown): value is PeriodOption =>
  PERIOD_OPTIONS.some((option) => option.value === value);

const firstOfMonth = (month: string) => `${month}-01`;
const monthOf = (day: string) => day.slice(0, "YYYY-MM".length);

/** Can leave the range of `isDay`. */
export function shiftDay(day: string, by: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** A day that exists, from 2000 to 2099. */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // JavaScript reads February 30 as a day of March.
  const date = new Date(`${value}T00:00:00Z`);
  const isReal = !Number.isNaN(date.getTime()) && shiftDay(value, 0) === value;
  return isReal && value >= FIRST_DAY && value <= LAST_DAY;
}

export function lastOfMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, "YYYY-MM-DD".length);
}

export function periodDays(option: PeriodOption, today: string): Days {
  switch (option) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: shiftDay(today, -1), to: shiftDay(today, -1) };
    case "last-7-days":
      return { from: shiftDay(today, -6), to: today };
    case "last-30-days":
      return { from: shiftDay(today, -29), to: today };
    case "this-month":
      return { from: firstOfMonth(monthOf(today)), to: today };
    case "last-month": {
      const month = shiftMonth(monthOf(today), -1) ?? monthOf(today);
      return { from: firstOfMonth(month), to: lastOfMonth(month) };
    }
    case "this-year":
      return { from: `${today.slice(0, "YYYY".length)}-01-01`, to: today };
    case "all":
      return { from: null, to: null };
  }
}

const optionPeriod = (option: PeriodOption, today: string): Period => ({
  option,
  ...periodDays(option, today),
});

const isMissing = (value: unknown) => value === undefined || value === "";

/**
 * Two days as somebody gave them, or null when they say nothing useful. One alone is that day.
 * In the wrong order, they are swapped. The future has no entries, so an end after today is today.
 */
export function chosenPeriod(from: unknown, to: unknown, today: string): Period | null {
  const first = isMissing(from) ? to : from;
  const last = isMissing(to) ? from : to;
  if (!isDay(first) || !isDay(last)) return null;
  const [start, end] = first <= last ? [first, last] : [last, first];
  if (start > today) return null;
  return { option: null, from: start, to: end < today ? end : today };
}

/** From the address of the page, so each value can be anything. What is invalid is ignored. */
export function readPeriod(
  query: { from?: unknown; to?: unknown; period?: unknown; month?: unknown },
  today: string,
): Period {
  const chosen = chosenPeriod(query.from, query.to, today);
  if (chosen) return chosen;
  if (isOption(query.period)) return optionPeriod(query.period, today);

  // Addresses from before, when the audit had months.
  const { month } = query;
  const currentMonth = monthOf(today);
  if (month === "all") return optionPeriod("all", today);
  if (month === currentMonth) return optionPeriod("this-month", today);
  if (isMonth(month) && month < currentMonth) {
    return { option: null, from: firstOfMonth(month), to: lastOfMonth(month) };
  }
  return optionPeriod("last-30-days", today);
}

/** For example, "Last 7 days", "Dec 1, 2026" or "Dec 1, 2026 to Dec 5, 2026". */
export function periodText({ option, from, to }: Period) {
  if (option !== null || from === null) {
    return PERIOD_OPTIONS.find(({ value }) => value === (option ?? "all"))?.label ?? "";
  }
  return from === to ? formatDay(from) : `${formatDay(from)} to ${formatDay(to)}`;
}

/** What the address says. An option stays relative: "last 7 days" always ends today. */
export function periodQuery({ option, from, to }: Period): Record<string, string> {
  return option !== null || from === null ? { period: option ?? "all" } : { from, to };
}
