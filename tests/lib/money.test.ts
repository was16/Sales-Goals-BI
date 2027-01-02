import { expect, it } from "vitest";
import { toCents } from "@/lib/money";

it("turns amounts into whole cents", () => {
  expect(toCents(0.1) + toCents(0.2)).toBe(30);
  expect(toCents(9999999999.99)).toBe(999999999999);
});
