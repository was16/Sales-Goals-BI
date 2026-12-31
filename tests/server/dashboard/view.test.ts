import { describe, expect, it } from "vitest";
import {
  buildDashboard,
  describeToday,
  listDays,
  percentOf,
  rankSellers,
  summarize,
  topProducts,
  type Direction,
  type Order,
} from "@/server/dashboard/view";

const totals = {
  sold: 0,
  returned: 0,
  sale_count: 0,
  return_count: 0,
  full_return_count: 0,
  goal: null,
};

function seller(name: string, values: Partial<Parameters<typeof rankSellers>[0][number]> = {}) {
  return { ...totals, name, ...values };
}

describe("percentOf", () => {
  it.each([
    ["99.999%", 99_999, 100_000, 99.99],
    ["exactly 100%", 100_000, 100_000, 100],
    ["above 100%", 250_000, 100_000, 250],
    ["-0.567%", -567, 100_000, -0.56],
    ["-0.001%", -1, 100_000, 0],
    ["the largest amounts", 999_999_999_998, 999_999_999_999, 99.99],
    ["the largest amount of the smallest goal", 999_999_999_999, 1, 99_999_999_999_900],
  ])("%s", (_, net, goal, percent) => {
    // toBe tells 0 from -0.
    expect(percentOf(net, goal)).toBe(percent);
  });

  it("is null without a goal", () => {
    expect(percentOf(100, null)).toBeNull();
  });
});

describe("summarize", () => {
  it.each([
    ["without a goal", 100.1, 0.2, null, { net: 99.9, percent: null, difference: null }],
    ["not reached", 80, 5, 100, { net: 75, percent: 75, difference: -25 }],
    ["reached", 100.3, 0.2, 100.1, { net: 100.1, percent: 100, difference: 0 }],
    ["above", 130, 5, 100, { net: 125, percent: 125, difference: 25 }],
    ["negative", 0, 10, 100, { net: -10, percent: -10, difference: -110 }],
  ])("%s", (_, sold, returned, goal, result) => {
    const counts = { sale_count: 3, return_count: 1, full_return_count: 0 };
    expect(summarize({ sold, returned, goal, ...counts })).toEqual({
      sold,
      returned,
      goal,
      saleCount: 3,
      returnCount: 1,
      fullReturnCount: 0,
      ...result,
    });
  });

  it.each([
    ["one of three sales", 3, 1, 2],
    ["a sale of an earlier month, without sales in this one", 0, 1, 0],
    ["more sales of earlier months than there are in this one", 1, 3, 0],
  ])("does not count %s returned in full", (_, sale_count, full_return_count, saleCount) => {
    const returned = { sold: 100, returned: 30, return_count: 3, goal: null };
    expect(summarize({ ...returned, sale_count, full_return_count })).toMatchObject({
      sold: 100,
      returned: 30,
      net: 70,
      saleCount,
      returnCount: 3,
      fullReturnCount: full_return_count,
    });
  });
});

describe("rankSellers", () => {
  const ranking = (sellers: ReturnType<typeof seller>[], order: Order, direction: Direction) =>
    rankSellers(sellers, order, direction).map(({ position, name }) => [position, name]);

  const sellers = [
    // Net 300, 30%, 1 sale.
    seller("Ana", { sold: 320, returned: 20, sale_count: 1, goal: 1000 }),
    // Net 100, 100%, 3 sales.
    seller("Bia", { sold: 100, sale_count: 3, goal: 100 }),
    // Net 200, 50%, 2 sales.
    seller("Caio", { sold: 200, sale_count: 2, goal: 400 }),
  ];

  it.each([
    ["net", ["Ana", "Caio", "Bia"]],
    ["goal", ["Bia", "Caio", "Ana"]],
    ["sales", ["Bia", "Caio", "Ana"]],
  ] as const)("orders by %s in both directions, with the same positions", (order, names) => {
    const highestFirst = names.map((name, index) => [index + 1, name]);
    expect(ranking(sellers, order, "desc")).toEqual(highestFirst);
    expect(ranking(sellers, order, "asc")).toEqual(highestFirst.toReversed());
  });

  // Also in supabase/tests/tv.test.sql.
  it("shares positions and lists ties by name in both directions", () => {
    const tied = [seller("Caio"), seller("Édson", { sold: 5 }), seller("Dora", { sold: 5 })];
    expect(ranking(tied, "net", "desc")).toEqual([
      [1, "Dora"],
      [1, "Édson"],
      [3, "Caio"],
    ]);
    expect(ranking(tied, "net", "asc")).toEqual([
      [3, "Caio"],
      [1, "Dora"],
      [1, "Édson"],
    ]);
  });

  it("keeps the given order when the names are equal too", () => {
    const equal = [seller("Ana", { goal: 1 }), seller("Ana", { goal: 2 })];
    expect(rankSellers(equal, "net", "desc").map(({ goal }) => goal)).toEqual([1, 2]);
    expect(rankSellers(equal, "net", "asc").map(({ goal }) => goal)).toEqual([1, 2]);
  });

  it("compares the exact percentages, not the ones shown", () => {
    const close = [
      seller("Ana", { sold: 333.33, goal: 1000 }),
      seller("Bia", { sold: 333.34, goal: 1000 }),
    ];
    const ranked = rankSellers(close, "goal", "desc");
    expect(ranked.map(({ percent }) => percent)).toEqual([33.33, 33.33]);
    expect(ranked.map(({ position, name }) => [position, name])).toEqual([
      [1, "Bia"],
      [2, "Ana"],
    ]);
  });

  // Also in supabase/tests/tv.test.sql.
  it("tells apart percentages that only differ after 20 decimals", () => {
    const close = [
      seller("Caio", { sold: 900 }),
      seller("Dora", { sold: 9_999_999_999.97, goal: 9_999_999_999.98 }),
      seller("Édson", { sold: 9_999_999_999.98, goal: 9_999_999_999.99 }),
    ];
    expect(ranking(close, "goal", "desc")).toEqual([
      [1, "Édson"],
      [2, "Dora"],
      [null, "Caio"],
    ]);
  });

  it("puts sellers without a goal last by percentage, without a position", () => {
    const mixed = [
      seller("Zoe", { sold: 900 }),
      seller("Bia", { returned: 10, goal: 100 }),
      seller("Ana", { sold: 800 }),
      seller("Caio", { goal: 100 }),
    ];
    expect(ranking(mixed, "goal", "desc")).toEqual([
      [1, "Caio"],
      [2, "Bia"],
      [null, "Ana"],
      [null, "Zoe"],
    ]);
    expect(ranking(mixed, "goal", "asc")).toEqual([
      [2, "Bia"],
      [1, "Caio"],
      [null, "Ana"],
      [null, "Zoe"],
    ]);
  });

  it("does not count sales returned in full, only by number of sales", () => {
    const returned = [
      seller("Ana", { sale_count: 3, return_count: 2, full_return_count: 2 }),
      seller("Bia", { sale_count: 2, return_count: 2 }),
      seller("Caio", { full_return_count: 1 }),
    ];
    expect(ranking(returned, "sales", "desc")).toEqual([
      [1, "Bia"],
      [2, "Ana"],
      [3, "Caio"],
    ]);
    expect(rankSellers(returned, "sales", "desc")[1]).toMatchObject({ saleCount: 1, returnCount: 2 });
  });

  it("orders by the exact number of sales, also below the zero that it shows", () => {
    const returned = [
      seller("Ana", { full_return_count: 2 }),
      seller("Bia", { full_return_count: 1 }),
      seller("Caio"),
    ];
    expect(ranking(returned, "sales", "desc")).toEqual([
      [1, "Caio"],
      [2, "Bia"],
      [3, "Ana"],
    ]);
    expect(rankSellers(returned, "sales", "desc").map(({ saleCount }) => saleCount)).toEqual([0, 0, 0]);
  });

  it("tells whose result in the order is above zero", () => {
    const sellers = [
      seller("Ana", { sold: 10, goal: 100_000_000, sale_count: 1, full_return_count: 1 }),
      seller("Bia", { returned: 5, goal: 100, sale_count: 1 }),
      seller("Caio", { sold: 0.01 }),
      seller("Dora"),
    ];
    const above = (order: Order) =>
      rankSellers(sellers, order, "desc")
        .filter(({ aboveZero }) => aboveZero)
        .map(({ name }) => name);
    expect(above("net")).toEqual(["Ana", "Caio"]);
    // Less than 0.01% is shown as 0, but it is above zero.
    expect(above("goal")).toEqual(["Ana"]);
    expect(above("sales")).toEqual(["Bia"]);
  });
});

type Calendar = Parameters<typeof listDays>[1];
type Goals = Parameters<typeof listDays>[0]["goals"];

const calendarOf = (weekdays: number[], dates: Calendar["dates"] = []): Calendar => ({
  weeks: [{ from: "2000-01-01", weekdays }],
  dates,
});
const MONDAY_TO_FRIDAY = calendarOf([1, 2, 3, 4, 5]);
const dayOff = (day: string, from = "2000-01-01") => ({
  day,
  kind: "day_off" as const,
  repeats: false,
  from,
  until: null,
});

/** The goal known since the first day of 2026, unless its versions are given. */
function chartsOf(days: Record<string, number>, goal: number | null | Goals = null) {
  const goals = Array.isArray(goal) ? goal : goal === null ? [] : [{ from: "2026-01-01", amount: goal }];
  return { goals, days: Object.entries(days).map(([day, net]) => ({ day, net })) };
}

/** The days of December 2026, which starts on a Tuesday and has 23 days from Monday to Friday. */
function december(
  today: string,
  sales: Record<string, number>,
  goal: number | null | Goals,
  calendar = MONDAY_TO_FRIDAY,
) {
  const days = listDays(chartsOf(sales, goal), calendar, "2026-12", today);
  return { days, on: (date: number) => days[date - 1] };
}

const sumInCents = (amounts: (number | null)[]) =>
  amounts.reduce<number>((sum, amount) => sum + Math.round((amount ?? 0) * 100), 0);

describe("listDays", () => {
  it("lists every day of a past month, also without sales", () => {
    const days = listDays(
      chartsOf({ "2026-11-02": 0.1, "2026-11-04": 0.2, "2026-11-30": -0.4 }, 100),
      MONDAY_TO_FRIDAY,
      "2026-11",
      "2026-12-27",
    );
    expect(days).toHaveLength(30);
    // A Sunday, before the first of the 21 working days.
    expect(days[0]).toEqual({
      day: "2026-11-01",
      isWorkingDay: false,
      net: 0,
      accumulated: 0,
      dailyGoal: null,
      pace: 0,
    });
    expect(days[3]).toMatchObject({ day: "2026-11-04", net: 0.2, accumulated: 0.3, pace: 14.29 });
    expect(days[29]).toMatchObject({ day: "2026-11-30", net: -0.4, accumulated: -0.1, pace: 100 });
  });

  it("stops today in the current month, but the goals and the pace go on", () => {
    const { days, on } = december("2026-12-03", { "2026-12-01": 10 }, 230);
    expect(days).toHaveLength(31);
    expect(on(3)).toMatchObject({ day: "2026-12-03", net: 0, accumulated: 10, pace: 30 });
    expect(on(4)).toEqual({
      day: "2026-12-04",
      isWorkingDay: true,
      net: null,
      accumulated: null,
      dailyGoal: 10.48,
      pace: 40,
    });
    expect(on(31)).toMatchObject({ day: "2026-12-31", net: null, accumulated: null, pace: 230 });
  });

  it("has one day on the first day of a month", () => {
    const days = listDays(chartsOf({}), MONDAY_TO_FRIDAY, "2027-01", "2027-01-01");
    expect(days.filter(({ net }) => net !== null)).toMatchObject([
      { day: "2027-01-01", net: 0, accumulated: 0, pace: null },
    ]);
  });

  it("knows leap years", () => {
    expect(listDays(chartsOf({}), MONDAY_TO_FRIDAY, "2028-02", "2028-03-01")).toHaveLength(29);
    expect(listDays(chartsOf({}), MONDAY_TO_FRIDAY, "2027-02", "2028-03-01")).toHaveLength(28);
  });

  it("without sales, returns or a goal, has zeros, no goals and no pace", () => {
    const days = listDays(chartsOf({}), MONDAY_TO_FRIDAY, "2026-11", "2026-12-27");
    for (const day of days) {
      expect(day).toMatchObject({ net: 0, accumulated: 0, dailyGoal: null, pace: null });
    }
  });
});

describe("listDays, daily goals", () => {
  it("divides what is left by the working days left", () => {
    const { days, on } = december("2026-12-15", { "2026-12-01": 33.33 }, 1000);
    expect(on(1).dailyGoal).toBe(43.48);
    expect(on(2).dailyGoal).toBe(43.94);
    expect(on(5).dailyGoal).toBeNull();
    const coming = days.slice(14).filter(({ isWorkingDay }) => isWorkingDay);
    expect(coming.map(({ dailyGoal }) => dailyGoal)).toEqual([...Array(12).fill(74.36), 74.35]);
  });

  it("adds up to the goal minus the net before today, on every day and in every week", () => {
    const sales = { "2026-12-01": 33.33, "2026-12-06": 12.01, "2026-12-14": -7.77 };
    for (const goal of [1000, 999.99, 175_000.01]) {
      for (let count = 1; count <= 7; count++) {
        const calendar = calendarOf([7, 6, 5, 4, 3, 2, 1].slice(0, count));
        for (let date = 1; date <= 31; date++) {
          const today = `2026-12-${String(date).padStart(2, "0")}`;
          const past = Object.fromEntries(Object.entries(sales).filter(([day]) => day < today));
          const { days } = december(today, { ...past, [today]: 5.55 }, goal, calendar);
          const coming = days.slice(date - 1);
          if (!coming.some(({ isWorkingDay }) => isWorkingDay)) continue;
          expect(sumInCents(coming.map(({ dailyGoal }) => dailyGoal))).toBe(
            Math.round(goal * 100) - sumInCents(Object.values(past)),
          );
          const equal = coming.flatMap(({ dailyGoal }) => dailyGoal ?? []);
          expect(sumInCents([equal[0]]) - sumInCents([equal.at(-1) ?? 0])).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("days off have no goal, but their sales count", () => {
    const calendar = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-08")]);
    const { days, on } = december("2026-12-31", { "2026-12-05": 210 }, 1000, calendar);
    expect(on(5)).toMatchObject({ isWorkingDay: false, net: 210, dailyGoal: null });
    expect(on(8)).toMatchObject({ isWorkingDay: false, dailyGoal: null });
    for (const { isWorkingDay, dailyGoal } of days) expect(dailyGoal === null).toBe(!isWorkingDay);
    // 790.00 for the 18 working days from the 7th on.
    expect(on(7).dailyGoal).toBe(43.89);
  });

  it("does not move the goal of today with the sales of today", () => {
    const goalOfToday = (net: number) =>
      december("2026-12-15", { "2026-12-01": 100, "2026-12-15": net }, 1000).on(15).dailyGoal;
    expect(goalOfToday(0)).toBe(69.24);
    expect(goalOfToday(500)).toBe(69.24);
    expect(goalOfToday(2000)).toBe(69.24);
    expect(goalOfToday(-50)).toBe(69.24);
  });

  it("is higher after a bad day and lower after a good one", () => {
    const { on } = december("2026-12-31", { "2026-12-01": 10, "2026-12-02": 90 }, 1000);
    expect(on(1).dailyGoal).toBe(43.48);
    expect(on(2).dailyGoal).toBe(45);
    expect(on(3).dailyGoal).toBe(42.86);
  });

  it("is zero when nothing was left, and comes back after returns of an earlier day", () => {
    const sales = { "2026-12-01": 1010, "2026-12-03": -200 };
    const { on } = december("2026-12-31", sales, 1000);
    expect(on(2).dailyGoal).toBe(0);
    expect(on(3).dailyGoal).toBe(0);
    // 190.00 for the 20 working days from the 4th on.
    expect(on(4).dailyGoal).toBe(9.5);
  });

  it("when returns of today reopen the goal, the days after today share what is left now", () => {
    const { days, on } = december("2026-12-15", { "2026-12-01": 1010, "2026-12-15": -200 }, 1000);
    expect(on(15).dailyGoal).toBe(0);
    expect(on(16).dailyGoal).toBe(15.84);
    expect(sumInCents(days.slice(14).map(({ dailyGoal }) => dailyGoal))).toBe(190_00);
  });

  it("when the sales of today reach the goal, the coming days have zero", () => {
    const { days, on } = december("2026-12-15", { "2026-12-01": 90, "2026-12-15": 20 }, 100);
    expect(on(15).dailyGoal).toBe(0.77);
    const coming = days.slice(15).filter(({ isWorkingDay }) => isWorkingDay);
    expect(coming).toHaveLength(12);
    expect(coming.every(({ dailyGoal }) => dailyGoal === 0)).toBe(true);
  });

  it("without working days left, has no goals from today on", () => {
    const calendar = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-30"), dayOff("2026-12-31")]);
    const { on } = december("2026-12-30", {}, 1000, calendar);
    expect(on(29).dailyGoal).toBe(1000);
    expect(on(30).dailyGoal).toBeNull();
    expect(on(31)).toMatchObject({ dailyGoal: null, pace: 1000 });
  });

  it("goes up to a sale from tomorrow, which does not change the goal of today", () => {
    const { days, on } = december("2026-12-15", { "2026-12-01": 100, "2026-12-16": 50 }, 1000);
    expect(days.findLast(({ accumulated }) => accumulated !== null)).toMatchObject({
      day: "2026-12-16",
      accumulated: 150,
    });
    expect(on(15).dailyGoal).toBe(69.24);
    expect(on(16).dailyGoal).toBe(69.23);
  });
});

describe("listDays, history", () => {
  const today = "2026-12-15";
  const sales = { "2026-12-01": 33.33, "2026-12-09": 100, "2026-12-15": 5 };
  const goals = (...versions: [string, number | null][]) =>
    versions.map(([from, amount]) => ({ from, amount }));
  const before = december(today, sales, goals(["2026-12-01", 1000])).days;

  it.each<[string, Goals, Calendar]>([
    ["the goal", goals(["2026-12-01", 1000], [today, 1200]), MONDAY_TO_FRIDAY],
    ["the goal, removed", goals(["2026-12-01", 1000], [today, null]), MONDAY_TO_FRIDAY],
    [
      "the days of the week",
      goals(["2026-12-01", 1000]),
      { ...MONDAY_TO_FRIDAY, weeks: [...MONDAY_TO_FRIDAY.weeks, { from: today, weekdays: [1, 6] }] },
    ],
    [
      "a date, added",
      goals(["2026-12-01", 1000]),
      { ...MONDAY_TO_FRIDAY, dates: [dayOff("2026-12-08", today), dayOff("2026-12-25", today)] },
    ],
  ])("after a change of %s, past days stay the same", (_, versions, calendar) => {
    const after = december(today, sales, versions, calendar).days;
    expect(after.slice(0, 14)).toEqual(before.slice(0, 14));
    expect(after.slice(14)).not.toEqual(before.slice(14));
  });

  it("after a date is removed, past days stay the same", () => {
    const withDate = (until: string | null) =>
      calendarOf([1, 2, 3, 4, 5], [
        { ...dayOff("2026-12-08"), until },
        { ...dayOff("2026-12-25"), until },
      ]);
    const listed = december(today, sales, 1000, withDate(null));
    const removed = december(today, sales, 1000, withDate(today));
    expect(removed.days.slice(0, 14)).toEqual(listed.days.slice(0, 14));
    expect(removed.on(8).isWorkingDay).toBe(false);
    expect(removed.on(25).isWorkingDay).toBe(true);
    expect(listed.on(25).isWorkingDay).toBe(false);
  });

  it("uses the new values from today on", () => {
    const { days, on } = december(today, sales, goals(["2026-12-01", 1000], [today, 1200]));
    // 1,066.67 for 13 working days.
    expect(on(15).dailyGoal).toBe(82.06);
    expect(sumInCents(days.slice(14).map(({ dailyGoal }) => dailyGoal))).toBe(1066_67);
    expect(on(31).pace).toBe(1200);
  });

  it("follows a goal set, removed, and removed and set again during the month", () => {
    const set = december("2026-12-22", {}, goals(["2026-12-10", 1600]));
    expect(set.on(9)).toMatchObject({ dailyGoal: null, pace: null });
    // 16 working days left.
    expect(set.on(10)).toMatchObject({ dailyGoal: 100, pace: 100 });

    const removed = december("2026-12-22", {}, goals(["2026-12-01", 2300], ["2026-12-10", null]));
    expect(removed.on(9)).toMatchObject({ dailyGoal: 135.3, pace: 700 });
    expect(removed.days.slice(9).every(({ dailyGoal }) => dailyGoal === null)).toBe(true);

    const again = december(
      "2026-12-22",
      { "2026-12-02": 100 },
      goals(["2026-12-01", 2300], ["2026-12-10", null], ["2026-12-14", 1500]),
    );
    expect(again.on(9).dailyGoal).not.toBeNull();
    expect(again.on(11).dailyGoal).toBeNull();
    // 1,400.00 for 14 working days.
    expect(again.on(14).dailyGoal).toBe(100);
  });

  it("gives the same closed month after any later change", () => {
    const calendar = {
      weeks: [...MONDAY_TO_FRIDAY.weeks, { from: "2027-01-02", weekdays: [7] }],
      dates: [
        dayOff("2026-12-10", "2027-01-02"),
        { ...dayOff("2026-12-25"), until: "2027-01-02" },
      ],
    };
    const known = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-25")]);
    const closed = december("2027-01-01", sales, 1000, known).days;
    expect(december("2027-02-10", sales, 1000, calendar).days).toEqual(closed);
    expect(closed[24].isWorkingDay).toBe(false);
  });
});

describe("listDays, pace", () => {
  it("only goes up on working days", () => {
    const { on } = december("2027-01-05", {}, 175_000);
    expect(on(15).pace).toBe(83_695.65);
    expect(on(5).pace).toBe(on(4).pace);
    expect(on(6).pace).toBe(on(4).pace);
    expect(on(7).pace).toBeGreaterThan(on(6).pace ?? 0);
    expect(on(31).pace).toBe(175_000);
  });

  it.each<[string, number, number | null, number]>([
    ["raised", 1000, 1300, 1300],
    ["lowered", 1000, 300, 300],
    ["set", 0, 700, 700],
  ])("ends at a goal that is %s during the month", (_, first, second, end) => {
    const versions = [
      ...(first > 0 ? [{ from: "2026-12-01", amount: first }] : []),
      { from: "2026-12-16", amount: second },
    ];
    const { on } = december("2026-12-22", { "2026-12-03": 77.77 }, versions);
    expect(on(31).pace).toBe(end);
  });

  it("falls to a goal below it, in equal steps", () => {
    const versions = [{ from: "2026-12-01", amount: 2300 }, { from: "2026-12-16", amount: 600 }];
    const { on } = december("2026-12-22", {}, versions);
    // From 1,100.00 to 600.00 in 12 working days.
    expect(on(15).pace).toBe(1100);
    expect(on(16).pace).toBe(1058.33);
    expect(on(17).pace).toBe(1016.67);
    expect(on(31).pace).toBe(600);
  });

  it("starts from the net of the days before when the goal is set or set again", () => {
    const sales = { "2026-12-02": 100, "2026-12-10": 50, "2026-12-14": 999 };
    const set = december("2026-12-22", sales, [{ from: "2026-12-14", amount: 1550 }]);
    expect(set.on(13).pace).toBeNull();
    // 150.00, and then 1,400.00 in 14 working days.
    expect(set.on(14).pace).toBe(250);
    expect(set.on(31).pace).toBe(1550);

    const again = december("2026-12-22", sales, [
      { from: "2026-12-01", amount: 2300 },
      { from: "2026-12-10", amount: null },
      { from: "2026-12-14", amount: 1550 },
    ]);
    expect(again.on(9).pace).toBe(700);
    expect(again.on(10).pace).toBeNull();
    expect(again.on(13).pace).toBeNull();
    expect(again.days.slice(13)).toEqual(set.days.slice(13));
  });
});

describe("describeToday", () => {
  /** In December 2026, with the net before today, the net of today and the goal. */
  const situation = (
    today: string,
    before: number,
    net: number,
    goal: number | null,
    calendar = MONDAY_TO_FRIDAY,
  ) =>
    describeToday(
      { ...totals, sold: before + net, net_before_today: before, goal },
      calendar,
      "2026-12",
      today,
    );
  const TUESDAY = "2026-12-15";
  const SUNDAY = "2026-12-20";

  it.each<[string, string, number, number, number | null, object]>([
    // The next two and the last working day are also in supabase/tests/tv.test.sql.
    ["open", "2026-12-02", 0, 1000, 22_000, { workingDaysLeft: 22, net: 1000, dailyGoal: 1000 }],
    ["open", TUESDAY, 33.33, 5, 1000, { workingDaysLeft: 13, net: 5, dailyGoal: 74.36 }],
    ["open", SUNDAY, 100, 0, 1000, { workingDaysLeft: 9, net: 0, dailyGoal: 100 }],
    ["no_goal", TUESDAY, 100, 5, null, { workingDaysLeft: 13, net: 5, dailyGoal: null }],
    ["no_goal", SUNDAY, 100, 5, null, { workingDaysLeft: 9, net: 5, dailyGoal: null }],
    ["reached_before", TUESDAY, 1000, 5, 1000, { dailyGoal: null }],
    ["reached_before", SUNDAY, 1010, -10, 1000, { dailyGoal: null }],
    ["reached_today", TUESDAY, 900, 100, 1000, { dailyGoal: null }],
    ["reached_today", SUNDAY, 900, 150, 1000, { dailyGoal: null }],
    ["reopened", TUESDAY, 1010, -200, 1000, { workingDaysLeft: 13, net: -200, dailyGoal: null }],
    ["reopened", SUNDAY, 1010, -200, 1000, { workingDaysLeft: 9, dailyGoal: null }],
    // The last working day.
    ["open", "2026-12-31", 900, 50, 1000, { workingDaysLeft: 1, dailyGoal: 100 }],
    ["no_days_left", "2026-12-31", 1010, -200, 1000, { workingDaysLeft: 1, dailyGoal: null }],
  ])("%s on %s, with %d before, %d today and the goal %s", (status, today, before, net, goal, rest) => {
    expect(situation(today, before, net, goal)).toMatchObject({
      status,
      isWorkingDay: today !== SUNDAY,
      ...rest,
    });
  });

  it.each([
    ["something is left", 900, 0],
    ["returns of today reopened the goal", 1010, -200],
  ])("no_days_left on a day off with none left, when %s", (_, before, net) => {
    const calendar = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-31")]);
    expect(situation("2026-12-31", before, net, 1000, calendar)).toMatchObject({
      status: "no_days_left",
      isWorkingDay: false,
      workingDaysLeft: 0,
      dailyGoal: null,
      forecast: null,
    });
  });

  it("tells how much of the working days passed, with today", () => {
    // 10 working days: every Tuesday and every Thursday.
    const calendar = calendarOf([2, 4]);
    const passed = (today: string, days = calendar) =>
      situation(today, 0, 0, null, days)?.daysPassedPercent;
    expect(passed("2026-12-10")).toBe(40);
    // A day off after the same 4 days.
    expect(passed("2026-12-11")).toBe(40);
    expect(passed("2026-12-01")).toBe(10);
    expect(passed("2026-12-31")).toBe(100);
    expect(passed("2026-12-10", calendarOf([]))).toBeNull();
  });

  it("has the same daily goal as the chart", () => {
    for (let date = 1; date <= 31; date++) {
      const today = `2026-12-${String(date).padStart(2, "0")}`;
      const { days } = december(today, date > 1 ? { "2026-12-01": 33.33 } : {}, 1000);
      const next = days.slice(date - 1).find(({ isWorkingDay }) => isWorkingDay);
      expect(situation(today, date > 1 ? 33.33 : 0, 12, 1000)?.dailyGoal).toBe(next?.dailyGoal);
    }
  });

  it("is null in a past month", () => {
    const past = { ...totals, sold: 100, net_before_today: 100, goal: 1000 };
    expect(describeToday(past, MONDAY_TO_FRIDAY, "2026-11", TUESDAY)).toBeNull();
  });

  describe("forecast", () => {
    // Every working day but the first one of the month, so that 17 passed and 5 are left.
    const calendar = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-01")]);
    const forecast = (...values: Parameters<typeof situation>) => situation(...values)?.forecast;

    it("projects the average of the days that passed", () => {
      expect(forecast("2026-12-25", 126_000, 500, 175_000, calendar)).toEqual({
        amount: 163_058.82,
        percent: 93.17,
      });
    });

    it("has no percentage without a goal", () => {
      expect(forecast("2026-12-25", 126_000, 500, null, calendar)).toEqual({
        amount: 163_058.82,
        percent: null,
      });
    });

    it("is null on the first working day, and without working days left", () => {
      expect(forecast("2026-12-01", 0, 500, 1000)).toBeNull();
      expect(forecast("2026-12-02", 100, 0, 1000)).toEqual({ amount: 2300, percent: 230 });
      const lastDaysOff = calendarOf([1, 2, 3, 4, 5], [dayOff("2026-12-31")]);
      expect(forecast("2026-12-31", 900, 0, 1000, lastDaysOff)).toBeNull();
    });

    it("is never below the net so far", () => {
      expect(forecast("2026-12-02", 10, 500, 1000)).toEqual({ amount: 510, percent: 51 });
    });

    it("can be negative", () => {
      expect(forecast("2026-12-02", -10, -5, 1000)).toEqual({ amount: -15, percent: -1.5 });
      expect(forecast("2026-12-02", -10, -500, 1000)).toEqual({ amount: -230, percent: -23 });
    });

    it("counts sales on days off", () => {
      // Three weekend days with 300.00 in all, and 4 working days without sales.
      expect(forecast("2026-12-07", 300, 0, 1000)).toEqual({ amount: 1725, percent: 172.5 });
    });

    it("counts the days that passed as they were known", () => {
      const changed = {
        weeks: [...MONDAY_TO_FRIDAY.weeks, { from: "2026-12-07", weekdays: [1, 2, 3, 4, 5, 6, 7] }],
        dates: [],
      };
      // 4 days passed, and 25 are left.
      expect(forecast("2026-12-07", 400, 0, 1000, changed)?.amount).toBe(2900);
    });
  });
});

describe("topProducts", () => {
  const product = (name: string, sale_count: number, amount: number) => ({ name, sale_count, amount });
  const names = (products: ReturnType<typeof product>[]) => {
    const { byCount, byAmount } = topProducts(products);
    return [byCount, byAmount].map((list) => list.map(({ name }) => name));
  };

  it("has both orders, with the part of the first one", () => {
    const { byCount, byAmount } = topProducts([product("B", 2, 900), product("A", 3, 300)]);
    expect(byCount).toEqual([
      { name: "A", saleCount: 3, amount: 300, share: 100 },
      { name: "B", saleCount: 2, amount: 900, share: 66.66 },
    ]);
    expect(byAmount).toEqual([
      { name: "B", saleCount: 2, amount: 900, share: 100 },
      { name: "A", saleCount: 3, amount: 300, share: 33.33 },
    ]);
  });

  it("stops at the fifth", () => {
    const products = [1, 2, 3, 4, 5, 6].map((number) => product(`P${number}`, number, 10 - number));
    expect(names(products)).toEqual([
      ["P6", "P5", "P4", "P3", "P2"],
      ["P1", "P2", "P3", "P4", "P5"],
    ]);
  });

  it("breaks ties by the other number, and then by name", () => {
    expect(names([product("B", 2, 100), product("C", 2, 200), product("A", 2, 100)])).toEqual([
      ["C", "A", "B"],
      ["C", "A", "B"],
    ]);
    expect(names([product("B", 1, 100), product("C", 2, 100), product("Á", 1, 100)])).toEqual([
      ["C", "Á", "B"],
      ["C", "Á", "B"],
    ]);
  });

  it("only lists what is above zero in the chosen number", () => {
    // Returns of an earlier month can leave one of the numbers at zero, or below it.
    expect(names([product("A", 0, 50), product("B", 1, 0), product("C", -1, 20)])).toEqual([
      ["B"],
      ["A", "C"],
    ]);
    expect(topProducts([product("C", -1, 20)]).byAmount[0].saleCount).toBe(0);
  });

  it("is empty without products", () => {
    expect(topProducts([])).toEqual({ byCount: [], byAmount: [] });
  });
});

describe("buildDashboard", () => {
  const parts = {
    own: { ...totals, sold: 10, net_before_today: 4 },
    company: { ...totals, sold: 20.3, returned: 0.1, net_before_today: 20.2 },
    ranking: [seller("Ana", { sold: 20.2 })],
    charts: chartsOf({ "2026-12-01": 0.1, "2026-12-02": 20.1 }, 100),
    products: [{ name: "Installation", sale_count: 1, amount: 20.1 }],
  };
  const data = {
    today: "2026-12-27",
    month: "2026-12-01",
    calendar: MONDAY_TO_FRIDAY,
    ...parts,
  };

  it("gives the months and every part", () => {
    const dashboard = buildDashboard(data, "net", "desc");
    expect(dashboard).toMatchObject({
      month: "2026-12",
      currentMonth: "2026-12",
      own: { net: 10, today: { net: 6, status: "no_goal", workingDaysLeft: 4 } },
      company: { net: 20.2, today: { net: 0 } },
      ranking: [{ position: 1, name: "Ana", net: 20.2 }],
      products: { byCount: [{ name: "Installation" }], byAmount: [{ name: "Installation" }] },
    });
    // The accumulated chart ends at the net of the company.
    expect(dashboard.days?.[26].accumulated).toBe(20.2);
    expect(dashboard.days?.[30].pace).toBe(100);
  });

  it("has nothing about today in a past month", () => {
    const { own, company } = buildDashboard({ ...data, today: "2027-01-02" }, "net", "desc");
    expect(own?.today).toBeNull();
    expect(company?.today).toBeNull();
  });

  it("only gives the ranking and the products when the calendar was not sent", () => {
    const without = { ...data, calendar: null, own: null, company: null, charts: null };
    const { own, company, days, ranking, products } = buildDashboard(without, "net", "desc");
    expect([own, company, days]).toEqual([null, null, null]);
    expect(ranking).toHaveLength(1);
    expect(products?.byCount).toHaveLength(1);
  });

  it.each([
    ["own", "own"],
    ["company", "company"],
    ["ranking", "ranking"],
    ["charts", "days"],
    ["products", "products"],
  ] as const)("keeps %s null", (part, result) => {
    const dashboard = buildDashboard({ ...data, [part]: null }, "net", "desc");
    const { own, company, ranking, days, products } = dashboard;
    const missing = Object.entries({ own, company, ranking, days, products }).filter(
      ([, value]) => value === null,
    );
    expect(missing.map(([name]) => name)).toEqual([result]);
  });
});
