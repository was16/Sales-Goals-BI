import { describe, expect, it } from "vitest";
import { amountSchema, refundSchema } from "@/server/amount";

const FORMAT = "Enter an amount like 50000.00, without commas.";
const MAX = "Enter an amount up to 9999999999.99.";
const POSITIVE = "Enter an amount greater than zero.";

describe("amountSchema", () => {
  it.each([
    ["50000", 50000],
    ["50000.5", 50000.5],
    [" 50000.00 ", 50000],
    ["0.01", 0.01],
    ["9999999999.99", 9999999999.99],
  ])("accepts %j", (text, amount) => {
    expect(amountSchema.parse(text)).toBe(amount);
  });

  it.each([
    ["", FORMAT],
    ["-1", FORMAT],
    ["50,000", FORMAT],
    ["50.000,00", FORMAT],
    ["100,000,000.00", FORMAT],
    ["10.005", FORMAT],
    ["1e5", FORMAT],
    ["NaN", FORMAT],
    ["0", POSITIVE],
    ["10000000000", MAX],
    ["9".repeat(400), MAX],
  ])("rejects %j", (text, message) => {
    // Forms show the first message.
    expect(amountSchema.safeParse(text).error?.issues[0].message).toBe(message);
  });
});

describe("refundSchema", () => {
  it.each([
    ["0", 0],
    ["0.00", 0],
    [" 450.5 ", 450.5],
    ["9999999999.99", 9999999999.99],
  ])("accepts %j", (text, amount) => {
    expect(refundSchema.parse(text)).toBe(amount);
  });

  it.each([
    ["", FORMAT],
    ["-1", FORMAT],
    ["1,5", FORMAT],
    ["10.005", FORMAT],
    ["10000000000", MAX],
  ])("rejects %j", (text, message) => {
    expect(refundSchema.safeParse(text).error?.issues[0].message).toBe(message);
  });
});
