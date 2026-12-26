import { describe, expect, it } from "vitest";
import { safeNext, withNext } from "@/lib/safe-next";

describe("safeNext", () => {
  it.each(["/", "/onboarding", "/invite/abc-_123", "/org/1/members?tab=a#b"])("accepts %j", (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "onboarding",
    "",
    null,
    undefined,
    42,
  ])("rejects %j", (value) => {
    expect(safeNext(value)).toBe("/");
  });
});

describe("withNext", () => {
  it("encodes the destination and omits the default one", () => {
    expect(withNext("/sign-in", "/invite/a?b=c&d")).toBe("/sign-in?next=%2Finvite%2Fa%3Fb%3Dc%26d");
    expect(withNext("/sign-in", "/")).toBe("/sign-in");
  });
});
