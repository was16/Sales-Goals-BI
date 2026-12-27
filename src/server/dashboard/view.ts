import type { z } from "zod";
import { toCents } from "@/lib/money";
import type { dashboardSchema, directionSchema, orderSchema } from "./schema";

type DashboardData = z.infer<typeof dashboardSchema>;
type Totals = NonNullable<DashboardData["company"]>;
type Seller = NonNullable<DashboardData["ranking"]>[number];
type Charts = NonNullable<DashboardData["charts"]>;
export type Order = z.infer<typeof orderSchema>;
export type Direction = z.infer<typeof directionSchema>;
export type Summary = ReturnType<typeof summarize>;
export type Day = ReturnType<typeof listDays>[number];

const toMonth = (day: string) => day.slice(0, "YYYY-MM".length);

/** With two decimals, never rounded up, so that 100 means that the goal was reached. */
export function percentOf(netCents: number, goalCents: number | null) {
  if (goalCents === null) return null;
  // BigInt drops the rest of the division, and has no limit and no -0.
  return Number((BigInt(netCents) * BigInt(10_000)) / BigInt(goalCents)) / 100;
}

const netCentsOf = ({ sold, returned }: { sold: number; returned: number }) =>
  toCents(sold) - toCents(returned);

export function summarize(totals: Totals) {
  const netCents = netCentsOf(totals);
  const goalCents = totals.goal === null ? null : toCents(totals.goal);

  return {
    sold: totals.sold,
    returned: totals.returned,
    net: netCents / 100,
    saleCount: totals.sale_count,
    returnCount: totals.return_count,
    goal: totals.goal,
    percent: percentOf(netCents, goalCents),
    /** Negative when the net is below the goal; null without a goal. */
    difference: goalCents === null ? null : (netCents - goalCents) / 100,
  };
}

/** A fraction, so that percentages compare by their exact value. Null without a goal. */
function rankValue(seller: Seller, order: Order) {
  switch (order) {
    case "net":
      return { top: netCentsOf(seller), bottom: 1 };
    case "goal":
      return seller.goal === null
        ? null
        : { top: netCentsOf(seller), bottom: toCents(seller.goal) };
    case "sales":
      return { top: seller.sale_count - seller.full_return_count, bottom: 1 };
  }
}

type Fraction = NonNullable<ReturnType<typeof rankValue>>;

/** Above zero when `a` is higher than `b`. */
function compareFractions(a: Fraction, b: Fraction) {
  const difference = BigInt(a.top) * BigInt(b.bottom) - BigInt(b.top) * BigInt(a.bottom);
  return difference > 0 ? 1 : difference < 0 ? -1 : 0;
}

/** The position does not depend on the direction: 1 is always the highest value. */
export function rankSellers(sellers: Seller[], order: Order, direction: Direction) {
  const ranked = sellers.map((seller) => ({ seller, value: rankValue(seller, order) }));

  return ranked
    .toSorted((a, b) => {
      const byName = a.seller.name.localeCompare(b.seller.name, "en");
      // Sellers without a goal come last in both directions.
      if (!a.value || !b.value) return Number(!a.value) - Number(!b.value) || byName;
      const byValue = compareFractions(a.value, b.value);
      return (direction === "asc" ? byValue : -byValue) || byName;
    })
    .map(({ seller, value }) => ({
      name: seller.name,
      position:
        value &&
        1 + ranked.filter((other) => other.value && compareFractions(other.value, value) > 0).length,
      ...summarize(seller),
    }));
}

/** Every day of the month. `net` and `accumulated` are null for days that have not come yet. */
export function listDays(charts: Charts, month: string, today: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const goalCents = charts.goal === null ? null : toCents(charts.goal);
  const netCents = new Map(charts.days.map(({ day, net }) => [day, toCents(net)]));
  // After a time zone change, a sale can be from tomorrow.
  const lastDay = [today, ...netCents.keys()].reduce((a, b) => (a > b ? a : b));
  let accumulatedCents = 0;

  return Array.from({ length: dayCount }, (_, index) => {
    const day = `${month}-${String(index + 1).padStart(2, "0")}`;
    const hasCome = day <= lastDay;
    const dayCents = netCents.get(day) ?? 0;
    accumulatedCents += dayCents;
    return {
      day,
      net: hasCome ? dayCents / 100 : null,
      accumulated: hasCome ? accumulatedCents / 100 : null,
      /** The goal at an even pace; null without a goal. */
      pace: goalCents === null ? null : Math.round((goalCents * (index + 1)) / dayCount) / 100,
    };
  });
}

/** The parts that the user cannot see stay null. */
export function buildDashboard(data: DashboardData, order: Order, direction: Direction) {
  const month = toMonth(data.month);
  return {
    month,
    currentMonth: toMonth(data.today),
    own: data.own && summarize(data.own),
    company: data.company && summarize(data.company),
    ranking: data.ranking && rankSellers(data.ranking, order, direction),
    days: data.charts && listDays(data.charts, month, data.today),
  };
}
