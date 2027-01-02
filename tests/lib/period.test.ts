import { describe, expect, it } from "vitest";
import { createFormat } from "@/lib/format";
import {
  chosenPeriod,
  isDay,
  periodDays,
  periodQuery,
  periodText,
  readPeriod,
  type PeriodOption,
} from "@/lib/period";
import { periodTexts } from "@/texts/period";

const today = "2026-12-28";

describe("isDay", () => {
  it.each(["2000-01-01", "2099-12-31", "2028-02-29"])("accepts %s", (day) => {
    expect(isDay(day)).toBe(true);
  });

  it.each(["1999-12-31", "2100-01-01", "2026-02-29", "2026-13-01", "0026-12-01", "x", "", null, 1, ["2026-12-01"]])(
    "refuses %j",
    (day) => expect(isDay(day)).toBe(false),
  );
});

describe("periodDays", () => {
  it.each<[PeriodOption, string, string | null, string | null]>([
    ["today", "2027-01-01", "2027-01-01", "2027-01-01"],
    ["yesterday", "2027-01-01", "2026-12-31", "2026-12-31"],
    ["yesterday", "2028-03-01", "2028-02-29", "2028-02-29"],
    ["last-7-days", "2027-01-03", "2026-12-28", "2027-01-03"],
    ["last-30-days", "2028-03-01", "2028-02-01", "2028-03-01"],
    ["last-30-days", "2027-03-01", "2027-01-31", "2027-03-01"],
    ["this-month", "2026-12-31", "2026-12-01", "2026-12-31"],
    ["this-month", "2026-12-01", "2026-12-01", "2026-12-01"],
    ["last-month", "2027-01-31", "2026-12-01", "2026-12-31"],
    ["last-month", "2028-03-31", "2028-02-01", "2028-02-29"],
    ["last-month", "2027-03-31", "2027-02-01", "2027-02-28"],
    ["this-year", "2026-12-31", "2026-01-01", "2026-12-31"],
    ["this-year", "2027-01-01", "2027-01-01", "2027-01-01"],
    ["all", "2026-12-31", null, null],
  ])("%s, on %s", (option, day, from, to) => {
    expect(periodDays(option, day)).toEqual({ from, to });
  });
});

describe("chosenPeriod", () => {
  it.each([
    ["two days", "2026-12-01", "2026-12-05", "2026-12-01", "2026-12-05"],
    ["the wrong order", "2026-12-05", "2026-12-01", "2026-12-01", "2026-12-05"],
    ["only the start", "2026-12-05", "", "2026-12-05", "2026-12-05"],
    ["only the end", undefined, "2026-12-05", "2026-12-05", "2026-12-05"],
    ["an end after today", "2026-12-05", "2027-05-01", "2026-12-05", today],
    ["today", today, today, today, today],
  ])("%s", (_, from, to, first, last) => {
    expect(chosenPeriod(from, to, today)).toEqual({ option: null, from: first, to: last });
  });

  it.each([
    ["nothing", "", ""],
    ["a start after today", "2026-12-29", "2027-01-05"],
    ["a day alone after today", "2026-12-29", ""],
    ["an invalid day", "2026-02-30", "2026-12-01"],
    ["a year before 2000", "0026-12-01", "2026-12-01"],
    ["a repeated value", ["2026-12-01", "2026-12-02"], "2026-12-03"],
  ])("is null with %s", (_, from, to) => {
    expect(chosenPeriod(from, to, today)).toBeNull();
  });
});

describe("readPeriod", () => {
  const default_ = { option: "last-30-days", from: "2026-11-29", to: today };

  it("prefers the two days, then the option, then the old month", () => {
    const query = { from: "2026-12-01", period: "today", month: "all" };
    expect(readPeriod(query, today)).toMatchObject({ option: null, from: "2026-12-01" });
    expect(readPeriod({ ...query, from: "x" }, today)).toMatchObject({ option: "today" });
    expect(readPeriod({ month: "all", period: "week" }, today)).toMatchObject({ option: "all" });
  });

  it.each([
    ["the current month", "2026-12", { option: "this-month", from: "2026-12-01", to: today }],
    ["an earlier month", "2024-02", { option: null, from: "2024-02-01", to: "2024-02-29" }],
    ["every month", "all", { option: "all", from: null, to: null }],
    ["a later month", "2027-01", default_],
  ])("reads an old address with %s", (_, month, period) => {
    expect(readPeriod({ month }, today)).toEqual(period);
  });

  it.each([
    {},
    { period: "week" },
    { period: "toString" },
    { period: ["today", "all"] },
    { from: "2026-12-29" },
    { from: ["2026-12-01"], to: ["2026-12-02"] },
    { month: ["2026-11", "all"] },
    { month: "2026-13" },
  ])("is the last 30 days for %j", (query) => {
    expect(readPeriod(query, today)).toEqual(default_);
  });
});

describe("periodText and periodQuery", () => {
  it.each([
    [{ period: "last-7-days" }, "Last 7 days", "Últimos 7 dias", { period: "last-7-days" }],
    [{ period: "all" }, "All time", "Todo o período", { period: "all" }],
    [
      { from: "2026-12-01" },
      "Dec 1, 2026",
      "1 de dez. de 2026",
      { from: "2026-12-01", to: "2026-12-01" },
    ],
    [
      { from: "2026-12-01", to: "2026-12-05" },
      "Dec 1, 2026 to Dec 5, 2026",
      "1 de dez. de 2026 a 5 de dez. de 2026",
      { from: "2026-12-01", to: "2026-12-05" },
    ],
  ])("%j is %s, and stays as it was asked", (query, english, portuguese, kept) => {
    const period = readPeriod(query, today);
    expect(periodText(period, periodTexts.en, createFormat("en"))).toBe(english);
    expect(periodText(period, periodTexts["pt-BR"], createFormat("pt-BR"))).toBe(portuguese);
    expect(periodQuery(period)).toEqual(kept);
    expect(readPeriod(periodQuery(period), today)).toEqual(period);
  });
});
