import { describe, expect, it } from "vitest";
import { amountSchema, goalFormSchema } from "@/server/goals/schema";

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

describe("goalFormSchema", () => {
  const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
  const sellerId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
  const save = { intent: "save", organizationId, month: "2026-12", sellerId, amount: "50000.00" };

  it("accepts a seller goal", () => {
    expect(goalFormSchema.parse(save)).toEqual({ ...save, amount: 50000 });
  });

  it("turns an empty seller into the company goal", () => {
    expect(goalFormSchema.parse({ ...save, sellerId: "" }).sellerId).toBeNull();
  });

  it.each([{ sellerId: "1" }, { month: "2026-13" }, { intent: "other" }, { amount: "50,000" }])(
    "rejects %j",
    (change) => {
      expect(goalFormSchema.safeParse({ ...save, ...change }).success).toBe(false);
    },
  );

  it("ignores the amount when removing", () => {
    expect(goalFormSchema.parse({ ...save, intent: "remove", amount: "50,000" })).toEqual({
      intent: "remove",
      organizationId,
      month: "2026-12",
      sellerId,
    });
  });
});
