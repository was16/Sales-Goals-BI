import { describe, expect, it } from "vitest";
import { saveProfileSchema } from "@/server/profile/schema";

const input = {
  organizationId: "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11",
  name: " Ana Souza ",
  shownName: "Ana",
  language: "pt-BR",
};

describe("saveProfileSchema", () => {
  it("removes the spaces around the name", () => {
    expect(saveProfileSchema.parse(input)).toEqual({ ...input, name: "Ana Souza" });
  });

  it.each([
    ["name", "A", "Use at least 2 characters."],
    ["name", " A ", "Use at least 2 characters."],
    ["name", "a".repeat(81), "Use at most 80 characters."],
    ["language", "fr", "Choose a language."],
    ["language", "pt", "Choose a language."],
    ["language", undefined, "Choose a language."],
  ])("refuses %s %j", (field, value, message) => {
    const result = saveProfileSchema.safeParse({ ...input, [field]: value });
    expect(result.error?.issues).toMatchObject([{ path: [field], message }]);
  });

  it.each(["Jô", "a".repeat(80)])("accepts the name %j", (name) => {
    expect(saveProfileSchema.safeParse({ ...input, name }).success).toBe(true);
  });
});
