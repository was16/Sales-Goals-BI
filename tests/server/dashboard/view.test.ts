import { describe, expect, it } from "vitest";
import {
  buildDashboard,
  listDays,
  percentOf,
  rankSellers,
  summarize,
  type Direction,
  type Order,
} from "@/server/dashboard/view";

const totals = { sold: 0, returned: 0, sale_count: 0, return_count: 0, goal: null };

function seller(name: string, values: Partial<Parameters<typeof rankSellers>[0][number]> = {}) {
  return { ...totals, full_return_count: 0, name, ...values };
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
    expect(summarize({ sold, returned, goal, sale_count: 3, return_count: 1 })).toEqual({
      sold,
      returned,
      goal,
      saleCount: 3,
      returnCount: 1,
      ...result,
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
    expect(rankSellers(returned, "sales", "desc")[1]).toMatchObject({ saleCount: 3, returnCount: 2 });
  });
});

describe("listDays", () => {
  const charts = (days: Record<string, number>, goal: number | null = null) => ({
    goal,
    days: Object.entries(days).map(([day, net]) => ({ day, net })),
  });

  it("lists every day of a past month, also without sales", () => {
    const days = listDays(
      charts({ "2026-11-02": 0.1, "2026-11-04": 0.2, "2026-11-30": -0.4 }, 100),
      "2026-11",
      "2026-12-27",
    );
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ day: "2026-11-01", net: 0, accumulated: 0, pace: 3.33 });
    expect(days[3]).toEqual({ day: "2026-11-04", net: 0.2, accumulated: 0.3, pace: 13.33 });
    expect(days[29]).toEqual({ day: "2026-11-30", net: -0.4, accumulated: -0.1, pace: 100 });
  });

  it("stops today in the current month, but the pace goes on", () => {
    const days = listDays(charts({ "2026-12-01": 10 }, 310), "2026-12", "2026-12-03");
    expect(days).toHaveLength(31);
    expect(days[2]).toEqual({ day: "2026-12-03", net: 0, accumulated: 10, pace: 30 });
    expect(days[3]).toEqual({ day: "2026-12-04", net: null, accumulated: null, pace: 40 });
    expect(days[30]).toEqual({ day: "2026-12-31", net: null, accumulated: null, pace: 310 });
  });

  it("has one day on the first day of a month", () => {
    const days = listDays(charts({}), "2027-01", "2027-01-01");
    expect(days.filter(({ net }) => net !== null)).toEqual([
      { day: "2027-01-01", net: 0, accumulated: 0, pace: null },
    ]);
  });

  it("goes up to a sale from tomorrow", () => {
    const days = listDays(charts({ "2026-12-04": 5 }), "2026-12", "2026-12-03");
    expect(days.findLast(({ accumulated }) => accumulated !== null)).toMatchObject({
      day: "2026-12-04",
      accumulated: 5,
    });
  });

  it("knows leap years", () => {
    expect(listDays(charts({}), "2028-02", "2028-03-01")).toHaveLength(29);
    expect(listDays(charts({}), "2027-02", "2028-03-01")).toHaveLength(28);
  });

  it("without sales, returns or a goal, has zeros and no pace", () => {
    const days = listDays(charts({}), "2026-11", "2026-12-27");
    expect(days.every(({ net, accumulated, pace }) => net === 0 && accumulated === 0 && pace === null)).toBe(true);
  });
});

describe("buildDashboard", () => {
  const parts = {
    own: { ...totals, sold: 10 },
    company: { ...totals, sold: 20.3, returned: 0.1 },
    ranking: [seller("Ana", { sold: 20.2 })],
    charts: { goal: null, days: [{ day: "2026-12-01", net: 0.1 }, { day: "2026-12-02", net: 20.1 }] },
  };
  const data = { today: "2026-12-27", month: "2026-12-01", ...parts };

  it("gives the months and every part", () => {
    const dashboard = buildDashboard(data, "net", "desc");
    expect(dashboard).toMatchObject({
      month: "2026-12",
      currentMonth: "2026-12",
      own: { net: 10 },
      company: { net: 20.2 },
      ranking: [{ position: 1, name: "Ana", net: 20.2 }],
    });
    // The accumulated chart ends at the net of the company.
    expect(dashboard.days?.[26].accumulated).toBe(20.2);
  });

  it.each([
    ["own", "own"],
    ["company", "company"],
    ["ranking", "ranking"],
    ["charts", "days"],
  ] as const)("keeps %s null", (part, result) => {
    const dashboard = buildDashboard({ ...data, [part]: null }, "net", "desc");
    const { own, company, ranking, days } = dashboard;
    const missing = Object.entries({ own, company, ranking, days }).filter(([, value]) => value === null);
    expect(missing.map(([name]) => name)).toEqual([result]);
  });
});
