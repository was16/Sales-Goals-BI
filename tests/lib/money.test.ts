import { expect, it } from "vitest";
import { formatMoney, formatPercent, formatShortMoney, toCents } from "@/lib/money";

it.each([
  ["USD", "$50,000.00"],
  ["BRL", "R$50,000.00"],
  ["EUR", "€50,000.00"],
] as const)("formats %s in US English", (currency, text) => {
  expect(formatMoney(50000, currency)).toBe(text);
});

it.each([
  [0, "R$0"],
  [950, "R$950"],
  [2500, "R$2.5K"],
  [1050, "R$1.05K"],
  [10000, "R$10K"],
  [-20000, "-R$20K"],
  [1200000, "R$1.2M"],
])("shortens %d to %s", (amount, text) => {
  expect(formatShortMoney(amount, "BRL")).toBe(text);
});

it.each([
  [0, "0.00%"],
  [75.2, "75.20%"],
  [-0.56, "-0.56%"],
  [1250.5, "1,250.50%"],
])("formats the percentage %d as %s", (percent, text) => {
  expect(formatPercent(percent)).toBe(text);
});

it("turns amounts into whole cents", () => {
  expect(toCents(0.1) + toCents(0.2)).toBe(30);
  expect(toCents(9999999999.99)).toBe(999999999999);
});
