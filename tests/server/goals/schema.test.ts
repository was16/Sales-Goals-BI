import { describe, expect, it } from "vitest";
import { saveGoalsFormSchema } from "@/server/goals/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const sellerId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const line = { sellerId, before: "", after: "50000.00" };

const read = (goals: unknown, change = {}) =>
  saveGoalsFormSchema.safeParse({
    organizationId,
    month: "2026-12",
    goals: typeof goals === "string" ? goals : JSON.stringify(goals),
    ...change,
  });

describe("saveGoalsFormSchema", () => {
  it("reads every line in cents, with null for no goal", () => {
    const company = { sellerId: null, before: "100.10", after: "0" };
    expect(read([company, line]).data).toEqual({
      organizationId,
      month: "2026-12",
      goals: [
        { sellerId: null, before: 10010, after: null },
        { sellerId, before: null, after: 5000000 },
      ],
    });
  });

  it.each([{ month: "2026-13" }, { organizationId: "1" }])("rejects %j", (change) => {
    expect(read([line], change).success).toBe(false);
  });

  it.each([
    ["text that is not JSON", "x"],
    ["null", "null"],
    ["an object", {}],
    ["a line that is not an object", [1]],
    ["a line without its seller", [{ before: "", after: "" }]],
    ["a seller that is not an id", [{ ...line, sellerId: "1" }]],
    ["a number instead of a text", [{ ...line, after: 5 }]],
    ["an amount with a comma", [{ ...line, after: "50,000" }]],
    ["the same seller twice", [line, line]],
    ["the same seller in capital letters", [line, { ...line, sellerId: sellerId.toUpperCase() }]],
    ["the company twice", [1, 2].map(() => ({ ...line, sellerId: null }))],
  ])("rejects %s", (_, goals) => {
    expect(read(goals).success).toBe(false);
  });

  it("accepts up to 1,000 lines", () => {
    const lines = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        ...line,
        sellerId: `${sellerId.slice(0, -4)}${index.toString(16).padStart(4, "0")}`,
      }));
    expect(read(lines(1000)).success).toBe(true);
    expect(read(lines(1001)).success).toBe(false);
  });
});
