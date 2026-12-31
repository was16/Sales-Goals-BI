import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { dashboardSchema } from "@/server/dashboard/schema";
import { buildDashboard, type Summary } from "@/server/dashboard/view";
import { tvSchema } from "@/server/tv/schema";

// The numbers of TV mode are calculated in SQL, and the ones of the dashboard in TypeScript. This
// runs both on the same data, so a rule that changes on one side only makes it fail.

const ORDERS = ["goal", "net", "sales"] as const;

const numbersSchema = tvSchema.pick({ is_working_day: true, company: true, ranking: true });
const caseSchema = z.object({
  name: z.string(),
  dashboard: dashboardSchema,
  sellers: z.array(z.object({ key: z.string(), dashboard: dashboardSchema })),
  tv: z.object({ goal: numbersSchema, net: numbersSchema, sales: numbersSchema }),
});
type Case = z.infer<typeof caseSchema>;
type TvNumbers = NonNullable<Case["tv"]["net"]["company"]>;

let cases: Case[];

beforeAll(() => {
  const output = execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_sales-goals-bi", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"],
    {
      input: readFileSync(new URL("./tv-parity.sql", import.meta.url)),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  cases = output
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => caseSchema.parse(JSON.parse(line)));
});

/** The situation of today on the dashboard. For example, "open" or "open, day off". */
function situationOf({ today }: Summary) {
  if (!today) throw new Error("The dashboard is not of the current month.");
  return today.isWorkingDay ? today.status : `${today.status}, day off`;
}

function compareToday(summary: Summary, tv: TvNumbers, where: string) {
  const { today } = summary;
  expect(tv.amounts, where).toMatchObject({ net: summary.net, goal: summary.goal, day_net: today?.net });
  expect(tv.month?.percent ?? null, where).toBe(summary.percent);
  expect(tv.month?.reached ?? null, where).toBe(
    summary.difference === null ? null : summary.difference >= 0,
  );

  switch (situationOf(summary)) {
    case "open":
      expect(tv.amounts?.day_goal, where).toBe(today?.dailyGoal);
      expect(tv.day, where).not.toBeNull();
      break;
    case "reached_today":
      expect(tv.month?.reached, where).toBe(true);
      expect(tv.day?.reached, where).toBe(true);
      break;
    default:
      expect(tv.day, where).toBeNull();
      expect(tv.amounts?.day_goal, where).toBeNull();
  }
}

/** The company and every seller, with their numbers on both sides. */
function everyoneOf({ name, dashboard, sellers, tv }: Case) {
  const company = buildDashboard(dashboard, "net", "desc").company;
  return [
    { where: `${name}: company`, summary: company, numbers: tv.net.company },
    ...sellers.map(({ key, dashboard }) => ({
      where: `${name}: ${key}`,
      summary: buildDashboard(dashboard, "net", "desc").own,
      numbers: tv.net.ranking?.find((seller) => seller.key === key) ?? null,
    })),
  ].map(({ where, summary, numbers }) => {
    if (!summary || !numbers) throw new Error(`${where} is missing.`);
    return { where, summary, numbers };
  });
}

describe("TV mode and the dashboard", () => {
  it("has every case", () => {
    expect(cases.map(({ name }) => name)).toEqual([
      "seed, Aurora Home Stores",
      "seed, Harbor Sports",
      ...Array.from({ length: 60 }, (_, index) => `random ${index + 1}`),
      "reached today",
      "reopened today",
      "returned products",
    ]);
  });

  it.each(ORDERS)("rank the sellers equally by %s", (order) => {
    for (const { name, dashboard, tv } of cases) {
      const { ranking, company } = buildDashboard(dashboard, order, "desc");
      expect(
        tv[order].ranking?.map((seller) => ({
          name: seller.name,
          position: seller.position,
          percent: seller.month?.percent ?? null,
          net: seller.amounts?.net,
          saleCount: seller.sale_count,
          aboveZero: seller.above_zero,
        })),
        name,
      ).toEqual(
        ranking?.map(({ name, position, percent, net, saleCount, aboveZero }) => ({
          name,
          position,
          percent,
          net,
          saleCount,
          aboveZero,
        })),
      );
      expect(tv[order].company?.month?.percent ?? null, name).toBe(company?.percent);
      expect(tv[order].company?.amounts?.net, name).toBe(company?.net);
      expect(tv[order].company?.sale_count, name).toBe(company?.saleCount);
    }
  });

  it("agree about the month and today, for the company and for every seller", () => {
    for (const item of cases) {
      const everyone = everyoneOf(item);
      expect(everyone, item.name).toHaveLength(1 + (item.dashboard.ranking?.length ?? NaN));
      for (const { where, summary, numbers } of everyone) {
        expect(item.tv.net.is_working_day, where).toBe(summary.today?.isWorkingDay);
        compareToday(summary, numbers, where);
      }
    }
  });

  it("go through every situation on the fixed day", () => {
    const fixed = cases.filter(({ name }) => !name.startsWith("seed"));
    const situations = new Set(
      fixed.flatMap((item) => everyoneOf(item).map(({ summary }) => situationOf(summary))),
    );
    expect([...situations]).toEqual(expect.arrayContaining(["open", "reached_today", "reopened"]));
    expect([...situations].some((situation) => situation.endsWith("day off"))).toBe(true);
  });

  it("have the company and a seller in the two special cases", () => {
    const special = (name: string) => {
      const found = cases.find((item) => item.name === name);
      return found ? everyoneOf(found).map(({ summary }) => situationOf(summary)) : [];
    };
    expect(special("reached today")[0]).toBe("reached_today");
    expect(special("reached today").slice(1)).toContain("reached_today");
    expect(special("reopened today")[0]).toBe("reopened");
    expect(special("reopened today").slice(1)).toContain("reopened");
  });
});
