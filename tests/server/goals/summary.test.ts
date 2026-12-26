import { expect, it } from "vitest";
import { summarizeGoals } from "@/server/goals/summary";

const sellers = [
  { id: "ana", display_name: "Ana" },
  { id: "bia", display_name: "Bia" },
];
const goal = (seller_id: string | null, target_amount: number) => ({ seller_id, target_amount });

it("lists every seller, with or without a goal", () => {
  expect(summarizeGoals(sellers, [goal(null, 1000), goal("ana", 400)])).toEqual({
    companyAmount: 1000,
    sellers: [
      { id: "ana", name: "Ana", amount: 400 },
      { id: "bia", name: "Bia", amount: null },
    ],
    sellerTotal: 400,
    difference: -600,
  });
});

it.each([
  ["above", 900, 100],
  ["equal", 1000, 0],
  ["below", 1100, -100],
])("compares the total with the company goal: %s", (_, company, difference) => {
  const summary = summarizeGoals(sellers, [goal(null, company), goal("ana", 400), goal("bia", 600)]);
  expect(summary).toMatchObject({ sellerTotal: 1000, difference });
});

it("has no difference without a company goal", () => {
  const summary = summarizeGoals(sellers, [goal("ana", 400)]);
  expect(summary).toMatchObject({ companyAmount: null, sellerTotal: 400, difference: null });
});

it("handles a month without goals", () => {
  const summary = summarizeGoals(sellers, []);
  expect(summary).toMatchObject({ companyAmount: null, sellerTotal: 0, difference: null });
});

it("adds decimals exactly", () => {
  const summary = summarizeGoals(sellers, [goal(null, 0.3), goal("ana", 0.1), goal("bia", 0.2)]);
  expect(summary).toMatchObject({ sellerTotal: 0.3, difference: 0 });
});
