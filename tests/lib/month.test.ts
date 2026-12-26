import { describe, expect, it } from "vitest";
import { formatMonth, isMonth, shiftMonth } from "@/lib/month";

describe("isMonth", () => {
  it.each(["2000-01", "2026-12", "2099-12"])("accepts %j", (value) => {
    expect(isMonth(value)).toBe(true);
  });

  it.each([
    "1999-12",
    "2100-01",
    "2026-00",
    "2026-13",
    "2026-1",
    "2026-12-01",
    " 2026-12",
    "2026-12\n",
    "",
    undefined,
    ["2026-12"],
  ])("rejects %j", (value) => {
    expect(isMonth(value)).toBe(false);
  });
});

describe("shiftMonth", () => {
  it.each([
    ["2026-06", 1, "2026-07"],
    ["2026-12", 1, "2027-01"],
    ["2027-01", -1, "2026-12"],
    ["2000-01", -1, null],
    ["2099-12", 1, null],
  ])("moves %s by %i to %s", (month, by, expected) => {
    expect(shiftMonth(month, by)).toBe(expected);
  });
});

it("formats a month", () => {
  expect(formatMonth("2026-12")).toBe("December 2026");
  expect(formatMonth("2027-01")).toBe("January 2027");
});
