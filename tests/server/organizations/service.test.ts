import { describe, expect, it } from "vitest";
import { settingsError } from "@/server/organizations/service";

describe("settingsError", () => {
  it.each([
    ["SG006", "The currency cannot change while there are goals."],
    ["SG007", "Choose a time zone from the list."],
  ])("translates %s", (code, message) => {
    expect(settingsError({ code })).toBe(message);
  });

  it("rethrows errors it does not know", () => {
    expect(() => settingsError({ code: "42501" })).toThrow();
  });
});
