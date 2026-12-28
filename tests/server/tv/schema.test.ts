import { describe, expect, it } from "vitest";
import { createToken } from "@/server/token";
import {
  PARTS_MESSAGE,
  tokenSchema,
  tvByLinkSchema,
  tvSettingsFormSchema,
  viewSchema,
} from "@/server/tv/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";

describe("tvSettingsFormSchema", () => {
  it("reads the checkboxes that are marked", () => {
    expect(tvSettingsFormSchema.parse({ organizationId, showRanking: "on", order: "net" })).toEqual({
      organizationId,
      showRanking: true,
      showCompany: false,
      showAmounts: false,
      order: "net",
    });
  });

  it("refuses both parts off", () => {
    const result = tvSettingsFormSchema.safeParse({ organizationId, showAmounts: "on", order: "goal" });
    expect(result.error?.issues).toMatchObject([{ path: ["parts"], message: PARTS_MESSAGE }]);
  });

  it.each([undefined, "", "name"])("refuses the order %j", (order) => {
    const result = tvSettingsFormSchema.safeParse({ organizationId, showRanking: "on", order });
    expect(result.error?.issues).toMatchObject([{ path: ["order"], message: "Choose an order." }]);
  });
});

describe("tokenSchema", () => {
  it("accepts what createToken makes", () => {
    expect(tokenSchema.safeParse(createToken()).success).toBe(true);
  });

  it.each([undefined, "", "x".repeat(42), "x".repeat(44), `${"x".repeat(42)}.`, `${"x".repeat(43)}\n`])(
    "refuses %j",
    (token) => {
      expect(tokenSchema.safeParse(token).success).toBe(false);
    },
  );
});

describe("viewSchema", () => {
  it.each([
    [{}, "goal", false],
    [{ order: "sales", amounts: "1" }, "sales", true],
    [{ order: "net", amounts: "0" }, "net", false],
    [{ order: "name", amounts: "true" }, "goal", false],
    [{ order: ["net", "sales"], amounts: ["1", "1"] }, "goal", false],
  ])("%j", (query, order, amounts) => {
    expect(viewSchema.parse(query)).toEqual({ order, amounts });
  });
});

describe("tvByLinkSchema", () => {
  it("refuses an answer that is ok but has no numbers", () => {
    expect(tvByLinkSchema.safeParse({ status: "ok" }).success).toBe(false);
    expect(tvByLinkSchema.safeParse({ status: "other" }).success).toBe(false);
    expect(tvByLinkSchema.parse({ status: "unknown" })).toEqual({ status: "unknown" });
    expect(tvByLinkSchema.parse({ status: "refused" })).toEqual({ status: "refused" });
  });
});
