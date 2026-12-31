import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { THEME_CHOICES, THEME_KEY, THEME_SCRIPT, themeChoice, themeOf } from "@/lib/theme";

describe("themeChoice", () => {
  it.each(THEME_CHOICES)("keeps %s", (choice) => {
    expect(themeChoice(choice)).toBe(choice);
  });

  it.each([null, "", "blue", "Dark"])("takes %j as system", (saved) => {
    expect(themeChoice(saved)).toBe("system");
  });
});

it.each([
  ["light", false, "light"],
  ["light", true, "light"],
  ["dark", false, "dark"],
  ["dark", true, "dark"],
  ["system", false, "light"],
  ["system", true, "dark"],
] as const)("themeOf(%s, prefersDark: %s) is %s", (choice, prefersDark, theme) => {
  expect(themeOf(choice, prefersDark)).toBe(theme);
});

describe("THEME_SCRIPT", () => {
  /** Runs the script in a false browser. Returns the attributes that it set on <html>. */
  function run(getItem: (key: string) => string | null, prefersDark: boolean) {
    const attributes: Record<string, string> = {};
    runInNewContext(THEME_SCRIPT, {
      document: {
        documentElement: {
          setAttribute: (name: string, value: string) => {
            attributes[name] = value;
          },
        },
      },
      localStorage: { getItem },
      matchMedia: (query: string) => ({
        matches: query === "(prefers-color-scheme: dark)" && prefersDark,
      }),
    });
    return attributes;
  }

  const cases = [...THEME_CHOICES, null, "", "blue"].flatMap((saved) =>
    [true, false].map((prefersDark) => ({ saved, prefersDark })),
  );

  it.each(cases)("follows the same rules with $saved, prefersDark: $prefersDark", ({ saved, prefersDark }) => {
    expect(run((key) => (key === THEME_KEY ? saved : null), prefersDark)).toEqual({
      "data-theme": themeOf(themeChoice(saved), prefersDark),
    });
  });

  it.each([
    [true, "dark"],
    [false, "light"],
  ])("follows the system without localStorage, prefersDark: %s", (prefersDark, theme) => {
    const refuse = () => {
      throw new Error("SecurityError");
    };
    expect(run(refuse, prefersDark)).toEqual({ "data-theme": theme });
  });
});
