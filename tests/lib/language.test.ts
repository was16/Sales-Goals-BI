import { describe, expect, it } from "vitest";
import { isLanguage, preferredLanguage } from "@/lib/language";

describe("preferredLanguage", () => {
  it.each([
    "pt-BR,pt;q=0.9,en;q=0.8",
    "pt-PT",
    "PT",
    "fr,pt;q=0.8,en;q=0.5",
    "en;q=0.5,pt;q=0.9",
    " pt-BR ; q=1.0 , en ; q=0.999",
    "pt;Q=0.5",
  ])("is Portuguese for %j", (header) => {
    expect(preferredLanguage(header)).toBe("pt-BR");
  });

  it.each([
    "en-US,pt;q=0.9",
    "en,pt",
    "es",
    "*",
    "pt;q=0",
    "pt;q=0.000",
    "pt;q=x",
    "pt;q=2",
    "pt;q=",
    "pt;q=-1",
    null,
    "",
    ",,;;q=,",
    "portuguese",
    "es,".repeat(50_000),
  ])("is English for %j", (header) => {
    expect(preferredLanguage(header)).toBe("en");
  });
});

it("isLanguage only knows the two languages, as they are written", () => {
  expect(["en", "pt-BR"].every(isLanguage)).toBe(true);
  for (const value of ["pt", "PT-BR", "fr", "", null, undefined, 1, {}, ["en"]]) {
    expect(isLanguage(value)).toBe(false);
  }
});
