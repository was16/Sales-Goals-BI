import { describe, expect, it } from "vitest";
import {
  amountFromPercent,
  compareGoals,
  parseGoal,
  parsePercent,
  percentFromAmount,
} from "@/lib/goal-shares";

const AMOUNT = "Enter an amount like 50000.00, without commas.";
const PERCENT = "Enter a percentage like 25.00, without commas.";
const LARGEST = 999_999_999_999;

describe("parseGoal", () => {
  it.each([
    ["50000.00", 5_000_000],
    [" 0.01 ", 1],
    ["1.5", 150],
    ["1.15", 115],
    ["9999999999.99", LARGEST],
    ["", null],
    ["  ", null],
    ["0", null],
    ["0.00", null],
  ])("%j is %s cents", (text, cents) => {
    expect(parseGoal(text)).toEqual({ cents });
  });

  it.each([
    ["50,000", AMOUNT],
    ["50000,00", AMOUNT],
    ["50.000,00", AMOUNT],
    ["50.000", AMOUNT],
    ["1.005", AMOUNT],
    ["-1", AMOUNT],
    ["abc", AMOUNT],
    ["1e5", AMOUNT],
    [".5", AMOUNT],
    ["10000000000.00", "Enter an amount up to 9999999999.99."],
    ["9".repeat(400), "Enter an amount up to 9999999999.99."],
  ])("%j is refused", (text, error) => {
    expect(parseGoal(text)).toEqual({ error: { sentence: error } });
  });
});

describe("parsePercent", () => {
  it.each([
    ["25", 25],
    ["33.33", 33.33],
    ["250.5", 250.5],
    ["", null],
    ["0", null],
  ])("%j is %s", (text, percent) => {
    expect(parsePercent(text)).toEqual({ percent });
  });

  it.each(["33,33", "33.333", "-1", "abc", "25%", "9".repeat(400)])("%j is refused", (text) => {
    expect(parsePercent(text)).toEqual({ error: { sentence: PERCENT } });
  });
});

describe("amountFromPercent and percentFromAmount", () => {
  const company = 10_000_000;

  it.each([
    [25, 2_500_000],
    [33.33, 3_333_000],
    [150, 15_000_000],
  ])("%s%% of 100000.00 is %s cents, and back", (percent, cents) => {
    expect(amountFromPercent(percent, company)).toBe(cents);
    expect(percentFromAmount(cents, company)).toBe(percent);
  });

  it("round to cents and to two decimals", () => {
    expect(amountFromPercent(33.33, 100)).toBe(33);
    expect(amountFromPercent(50, 1)).toBe(1);
    expect(percentFromAmount(1, 3)).toBe(33.33);
    expect(percentFromAmount(2, 3)).toBe(66.67);
  });

  it("are exact with the largest amount", () => {
    expect(amountFromPercent(100, LARGEST)).toBe(LARGEST);
    expect(amountFromPercent(99.99, LARGEST)).toBe(999_899_999_999);
    expect(percentFromAmount(LARGEST, LARGEST)).toBe(100);
  });
});

describe("compareGoals", () => {
  it.each([
    ["one cent is missing", 10_000_000, [9_999_999], 1, 0],
    ["the same amount", 10_000_000, [4_000_000, 6_000_000], 0, 0],
    ["one cent above", 10_000_000, [10_000_001], 0, 1],
    ["no seller has a goal", 10_000_000, [null, null], 10_000_000, 0],
    ["no company goal", null, [500, null], 0, 0],
    ["no sellers", 10_000_000, [], 0, 0],
  ])("%s", (_, company, sellers, missingCents, aboveCents) => {
    expect(compareGoals(company, sellers)).toMatchObject({ missingCents, aboveCents });
  });

  it("adds the sellers that have a goal", () => {
    expect(compareGoals(null, [1, null, LARGEST]).totalCents).toBe(LARGEST + 1);
  });
});
