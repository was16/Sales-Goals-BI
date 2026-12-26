import { describe, expect, it } from "vitest";
import { createOrganizationSchema } from "@/server/organizations/schema";

describe("createOrganizationSchema", () => {
  it("trims names", () => {
    expect(createOrganizationSchema.parse({ name: "  Aurora ", displayName: " Ana " })).toEqual({
      name: "Aurora",
      displayName: "Ana",
    });
  });

  it.each([
    ["a", false],
    [" a ", false],
    ["ab", true],
    ["a".repeat(80), true],
    ["a".repeat(81), false],
  ])("checks the length of %j", (name, valid) => {
    expect(createOrganizationSchema.safeParse({ name, displayName: "Ana" }).success).toBe(valid);
    expect(createOrganizationSchema.safeParse({ name: "Aurora", displayName: name }).success).toBe(valid);
  });
});
