import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/env", () => ({ env: () => ({ SITE_URL: "https://sales.example" }) }));

import { emailSchema, signUpSchema } from "@/server/auth/schema";
import { getUser, signInError, signUp, signUpError } from "@/server/auth/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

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
    expect(inEnglish(signInError("invalid_credentials"))).toEqual({
      message: "Wrong email or password.",
    });
  });

  it.each(["user_already_exists", "email_exists"])("does not report %s", (code) => {
    expect(signUpError(code)).toBeUndefined();
  });

  it("has a generic message for unknown codes", () => {
    expect(inEnglish(signInError("other"))?.message).toMatch(/something went wrong/i);
    expect(inEnglish(signUpError(undefined))?.message).toMatch(/something went wrong/i);
  });
});

describe("with Supabase", () => {
  const authClient = { getClaims: vi.fn(), signUp: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(createClient).mockResolvedValue({ auth: authClient } as unknown as Awaited<
      ReturnType<typeof createClient>
    >);
  });

  it.each(["en", "pt-BR"] as const)(
    "signUp keeps the language %s for the email, and not as a choice",
    async (language) => {
      authClient.signUp.mockResolvedValue({ error: null });
      const input = { email: "ana@example.com", password: "long-enough", next: "/" };
      expect(await signUp(input, language)).toEqual({});
      expect(authClient.signUp).toHaveBeenCalledWith({
        email: input.email,
        password: input.password,
        options: {
          emailRedirectTo: "https://sales.example/auth/confirm?next=%2F",
          data: { email_language: language },
        },
      });
    },
  );

  it.each([
    [{ language: "pt-BR" }, "pt-BR"],
    [{ language: "en" }, "en"],
    [{ language: "fr" }, null],
    [{ language: 1 }, null],
    [{ email_language: "pt-BR" }, null],
    [{}, null],
    [undefined, null],
  ])("getUser reads the choice from %j", async (user_metadata, language) => {
    const claims = { sub: "u1", email: "ana@example.com", user_metadata };
    authClient.getClaims.mockResolvedValue({ data: { claims } });
    expect(await getUser()).toEqual({ id: "u1", email: "ana@example.com", language });
  });
});
