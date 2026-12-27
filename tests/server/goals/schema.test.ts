import { describe, expect, it } from "vitest";
import { goalFormSchema } from "@/server/goals/schema";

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
