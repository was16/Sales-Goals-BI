import type { z } from "zod";
import { toCents } from "@/lib/money";
import { versionOn, workingDays, type Calendar } from "@/server/calendar/rules";
import type { dashboardSchema, directionSchema, orderSchema } from "./schema";

type DashboardData = z.infer<typeof dashboardSchema>;
type Progress = NonNullable<DashboardData["company"]>;
type Seller = NonNullable<DashboardData["ranking"]>[number];
type Totals = Omit<Seller, "name">;
type Product = NonNullable<DashboardData["products"]>[number];
type Charts = NonNullable<DashboardData["charts"]>;
export type Order = z.infer<typeof orderSchema>;
export type Direction = z.infer<typeof directionSchema>;
export type Today = NonNullable<ReturnType<typeof describeToday>>;
/** The numbers of a card. Without `today` in a past month. */
export type Summary = ReturnType<typeof summarize> & { today: Today | null };
export type Day = ReturnType<typeof listDays>[number];
export type RankedSeller = ReturnType<typeof rankSellers>[number];
export type TopProducts = ReturnType<typeof topProducts>;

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
    /** Without the sales returned in full. Those can be from earlier months, so it stops at zero. */
    saleCount: Math.max(0, totals.sale_count - totals.full_return_count),
    returnCount: totals.return_count,
    fullReturnCount: totals.full_return_count,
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

/**
 * The position does not depend on the direction: 1 is always the highest value.
 * `aboveZero` is about the result in the order.
 */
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
      aboveZero: value !== null && value.top > 0,
      ...summarize(seller),
    }));
}

/** Every day of the month, as "YYYY-MM-DD". */
function daysOf(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from(
    { length: dayCount },
    (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`,
  );
}

/** The part of the working day number `index` (from 0) when `count` days share `cents`. */
function shareOf(cents: number, count: number, index: number) {
  if (cents <= 0) return 0;
  return Math.floor(cents / count) + (index < cents % count ? 1 : 0);
}

/**
 * Every day of the month. `net` and `accumulated` are null for days that have not come yet.
 * Each past day uses the goal and the calendar that it had, so later changes do not move it.
 */
export function listDays(charts: Charts, calendar: Calendar, month: string, today: string) {
  const days = daysOf(month);
  const netCents = new Map(charts.days.map(({ day, net }) => [day, toCents(net)]));
  // After a time zone change, a sale can be from tomorrow.
  const lastDay = [today, ...netCents.keys()].reduce((a, b) => (a > b ? a : b));

  const isWorkingDayNow = workingDays(calendar, today, today);
  const daysLeft = days.filter((day) => day >= today && isWorkingDayNow(day));
  const daysAfterToday = daysLeft.filter((day) => day > today);
  let beforeTodayCents = 0;
  let monthCents = 0;
  for (const [day, cents] of netCents) {
    monthCents += cents;
    if (day < today) beforeTodayCents += cents;
  }

  /** The goal of a working day from today on. */
  function comingGoal(day: string, goalCents: number) {
    if (day > today && monthCents >= goalCents) return 0;
    if (day > today && beforeTodayCents >= goalCents) {
      // Returns of today reopened a goal that was reached before.
      return shareOf(goalCents - monthCents, daysAfterToday.length, daysAfterToday.indexOf(day));
    }
    return shareOf(goalCents - beforeTodayCents, daysLeft.length, daysLeft.indexOf(day));
  }

  let accumulatedCents = 0;
  let paceCents: number | null = null;

  return days.map((day) => {
    const hasCome = day <= lastDay;
    const dayCents = netCents.get(day) ?? 0;
    const beforeCents = accumulatedCents;
    accumulatedCents += dayCents;

    const isWorking = day < today ? workingDays(calendar, day, today) : isWorkingDayNow;
    const isWorkingDay = isWorking(day);
    const goal = versionOn(charts.goals, day, today)?.amount ?? null;
    let dailyGoalCents: number | null = null;

    if (goal === null) {
      paceCents = null;
    } else {
      const goalCents = toCents(goal);
      paceCents ??= beforeCents;
      if (isWorkingDay) {
        const count = days.filter((other) => other >= day && isWorking(other)).length;
        paceCents += (goalCents - paceCents) / count;
        dailyGoalCents =
          day < today ? shareOf(goalCents - beforeCents, count, 0) : comingGoal(day, goalCents);
      }
    }

    return {
      day,
      isWorkingDay,
      net: hasCome ? dayCents / 100 : null,
      accumulated: hasCome ? accumulatedCents / 100 : null,
      /** Zero when nothing was left to sell; null on a day off and without a goal. */
      dailyGoal: dailyGoalCents === null ? null : dailyGoalCents / 100,
      /** The goal at an even pace; null without a goal. */
      pace: paceCents === null ? null : Math.round(paceCents) / 100,
    };
  });
}

type Status =
  | "open"
  | "no_goal"
  | "reached_before"
  | "reopened"
  | "reached_today"
  | "no_days_left";

/** `beforeCents` is the net before today, and `nowCents` the net of the month. */
function statusOf(
  goalCents: number | null,
  beforeCents: number,
  nowCents: number,
  daysLeft: number,
  daysAfterToday: number,
): Status {
  if (goalCents === null) return "no_goal";
  const wasReached = beforeCents >= goalCents;
  if (nowCents >= goalCents) return wasReached ? "reached_before" : "reached_today";
  if (daysLeft === 0 || (wasReached && daysAfterToday === 0)) return "no_days_left";
  return wasReached ? "reopened" : "open";
}

/** The situation of today and the forecast of the month. Null in a past month. */
export function describeToday(totals: Progress, calendar: Calendar, month: string, today: string) {
  if (month !== toMonth(today)) return null;

  const days = daysOf(month);
  const isWorkingDayNow = workingDays(calendar, today, today);
  const isWorkingDay = isWorkingDayNow(today);
  const daysLeft = days.filter((day) => day >= today && isWorkingDayNow(day)).length;
  const daysPassed = days.filter(
    (day) => day < today && workingDays(calendar, day, today)(day),
  ).length;

  const goalCents = totals.goal === null ? null : toCents(totals.goal);
  const beforeCents = toCents(totals.net_before_today);
  const nowCents = netCentsOf(totals);
  const status = statusOf(
    goalCents,
    beforeCents,
    nowCents,
    daysLeft,
    daysLeft - Number(isWorkingDay),
  );
  // The average of the days that passed, for every working day left. Never below the net of now.
  const forecastCents =
    daysPassed > 0 && daysLeft > 0
      ? Math.max(nowCents, Math.round((beforeCents * (daysPassed + daysLeft)) / daysPassed))
      : null;

  return {
    isWorkingDay,
    /** Today included. */
    workingDaysLeft: daysLeft,
    /** The share of the working days that passed, today included. Null without working days. */
    daysPassedPercent: percentOf(
      daysPassed + Number(isWorkingDay),
      daysPassed + daysLeft > 0 ? daysPassed + daysLeft : null,
    ),
    /** Of today. */
    net: (nowCents - beforeCents) / 100,
    status,
    /** Of today or, on a day off, of the next working days. Only when the status is open. */
    dailyGoal:
      status === "open" && goalCents !== null
        ? shareOf(goalCents - beforeCents, daysLeft, 0) / 100
        : null,
    forecast:
      forecastCents === null
        ? null
        : { amount: forecastCents / 100, percent: percentOf(forecastCents, goalCents) },
  };
}

const TOP_COUNT = 5;

/** The first products by one number and, when it is equal, by the other one and by name. */
function topBy(products: Product[], valueOf: (product: Product) => number, otherOf: typeof valueOf) {
  const top = products
    .filter((product) => valueOf(product) > 0)
    .toSorted(
      (a, b) =>
        valueOf(b) - valueOf(a) || otherOf(b) - otherOf(a) || a.name.localeCompare(b.name, "en"),
    )
    .slice(0, TOP_COUNT);

  return top.map((product) => ({
    name: product.name,
    saleCount: Math.max(0, product.sale_count),
    amount: product.amount,
    /** The percentage of the first one, for the bar. */
    share: percentOf(valueOf(product), valueOf(top[0])) ?? 0,
  }));
}

/** The best-selling products in both orders, so that the page does not ask again to change it. */
export function topProducts(products: Product[]) {
  const countOf = (product: Product) => product.sale_count;
  const centsOf = (product: Product) => toCents(product.amount);
  return {
    byCount: topBy(products, countOf, centsOf),
    byAmount: topBy(products, centsOf, countOf),
  };
}

/** The parts that the user cannot see stay null. */
export function buildDashboard(data: DashboardData, order: Order, direction: Direction) {
  const { calendar, today } = data;
  const month = toMonth(data.month);
  // The database sends the calendar with every part that uses it.
  const progress = (totals: Progress | null) =>
    totals &&
    calendar && { ...summarize(totals), today: describeToday(totals, calendar, month, today) };

  return {
    month,
    currentMonth: toMonth(today),
    own: progress(data.own),
    company: progress(data.company),
    ranking: data.ranking && rankSellers(data.ranking, order, direction),
    days: data.charts && calendar && listDays(data.charts, calendar, month, today),
    products: data.products && topProducts(data.products),
  };
}
