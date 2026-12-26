import { expect, it } from "vitest";
import { formatMoney } from "@/lib/money";

it.each([
  ["USD", "$50,000.00"],
  ["BRL", "R$50,000.00"],
  ["EUR", "€50,000.00"],
] as const)("formats %s in US English", (currency, text) => {
  expect(formatMoney(50000, currency)).toBe(text);
});
