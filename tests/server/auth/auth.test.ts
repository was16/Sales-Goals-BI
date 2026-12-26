import { describe, expect, it } from "vitest";
import { emailSchema, signUpSchema } from "@/server/auth/schema";
import { signInError, signUpError } from "@/server/auth/service";

describe("auth schemas", () => {
  it("trims and lowercases emails", () => {
    expect(emailSchema.parse("  Ana@Example.COM ")).toBe("ana@example.com");
  });

  it.each(["", "ana", "ana@", `${"a".repeat(250)}@x.com`])("rejects the email %j", (email) => {
    expect(emailSchema.safeParse(email).success).toBe(false);
  });

  it("limits the password to 8 characters at least and 72 bytes at most", () => {
    const accepts = (password: string) =>
      signUpSchema.safeParse({ email: "ana@example.com", password }).success;
    expect(accepts("a".repeat(7))).toBe(false);
    expect(accepts("a".repeat(8))).toBe(true);
    expect(accepts("a".repeat(72))).toBe(true);
    expect(accepts("a".repeat(73))).toBe(false);
    expect(accepts("é".repeat(37))).toBe(false);
  });

  it("replaces an external redirect with the home page", () => {
    const input = { email: "ana@example.com", password: "long-enough", next: "//evil.example" };
    expect(signUpSchema.parse(input).next).toBe("/");
    expect(signUpSchema.parse({ ...input, next: undefined }).next).toBe("/");
    expect(signUpSchema.parse({ email: input.email, password: input.password }).next).toBe("/");
  });
});

describe("auth error messages", () => {
  it("does not reveal which part of the credentials is wrong", () => {
    expect(signInError("invalid_credentials")).toBe("Wrong email or password.");
  });

  it.each(["user_already_exists", "email_exists"])("does not report %s", (code) => {
    expect(signUpError(code)).toBeUndefined();
  });

  it("has a generic message for unknown codes", () => {
    expect(signInError("other")).toMatch(/something went wrong/i);
    expect(signUpError(undefined)).toMatch(/something went wrong/i);
  });
});
