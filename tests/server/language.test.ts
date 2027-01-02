import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ accept: "" }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "Accept-Language": request.accept }),
}));
vi.mock("@/server/auth/service");

import { createFormat } from "@/lib/format";
import { getUser } from "@/server/auth/service";
import {
  getBrowserLanguage,
  getFormat,
  getLanguage,
  getPageLanguage,
  getTexts,
} from "@/server/language";
import { commonTexts } from "@/texts/common";

const signInWith = (language: "en" | "pt-BR" | null) =>
  vi.mocked(getUser).mockResolvedValue({ id: "u1", email: "ana@example.com", language });

beforeEach(() => {
  vi.resetAllMocks();
  request.accept = "pt-BR,pt;q=0.9";
});

describe("the language of a request", () => {
  it.each([
    ["the choice", "en", "pt-BR", "en"],
    ["the choice", "pt-BR", "en-US", "pt-BR"],
    // Also when the choice is a value that the app does not know: getUser gives null.
    ["the browser without a choice", null, "pt-BR", "pt-BR"],
    ["the browser without a choice", null, "en-US", "en"],
  ] as const)("is %s, for %j with %s", async (_, choice, accept, language) => {
    signInWith(choice);
    request.accept = accept;
    expect(await getLanguage()).toBe(language);
    expect(await getPageLanguage()).toBe(language);
    expect(await getTexts(commonTexts)).toBe(commonTexts[language]);
    expect(await getFormat()).toBe(createFormat(language));
  });

  it("is the one of the browser when nobody is signed in", async () => {
    vi.mocked(getUser).mockResolvedValue(null);
    expect(await getLanguage()).toBe("pt-BR");
  });
});

it("getBrowserLanguage ignores the choice", async () => {
  signInWith("en");
  expect(await getBrowserLanguage()).toBe("pt-BR");
  expect(getUser).not.toHaveBeenCalled();
});

it("only the root layout goes on with the browser when the session fails", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = new Error("down");
  vi.mocked(getUser).mockRejectedValue(error);
  await expect(getLanguage()).rejects.toBe(error);
  expect(await getPageLanguage()).toBe("pt-BR");
  expect(logged).toHaveBeenCalledWith(error);
  logged.mockRestore();
});
