import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

/** The variables of the first rule with that selector. */
function variables(selector: string) {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
  );
}

const themes = { light: variables(":root"), dark: variables('[data-theme="dark"]') };

/** Relative luminance, from WCAG 2. */
function luminance(hex: string) {
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`Not a color: ${hex}`);
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string) {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

const TEXT = {
  foreground: ["background", "card", "sidebar", "muted", "tint"],
  "muted-foreground": ["background", "card", "sidebar", "muted"],
  heading: ["background", "card"],
  "primary-foreground": ["primary", "primary-hover"],
  link: ["background", "card", "tint"],
  destructive: ["background", "card", "destructive-muted"],
  "panel-foreground": ["panel"],
};

const MARKS = {
  input: ["background", "card", "muted"],
  ring: ["background", "card", "sidebar", "muted", "tint"],
  "chart-1": ["card", "track"],
};

const pairs = (list: Record<string, string[]>) =>
  Object.entries(list).flatMap(([color, backgrounds]) =>
    backgrounds.map((background): [string, string] => [color, background]),
  );

it("calculates the contrast", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
});

it("defines the same variables in both themes", () => {
  expect(Object.keys(themes.light)).not.toHaveLength(0);
  expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort());
});

describe.each(["light", "dark"] as const)("contrast of the %s theme", (theme) => {
  it.each(pairs(TEXT))("of %s on %s is enough for text", (color, background) => {
    expect(contrast(themes[theme][color], themes[theme][background])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(pairs(MARKS))("of %s on %s is enough for marks", (color, background) => {
    expect(contrast(themes[theme][color], themes[theme][background])).toBeGreaterThanOrEqual(3);
  });
});

describe("colors outside globals.css", () => {
  const SCALE =
    "slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
  const COLOR = new RegExp(
    [
      String.raw`#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b`,
      String.raw`\b(?:rgba?|oklch)\(`,
      String.raw`-(?:black|white)\b`,
      String.raw`-(?:${SCALE})-\d{2,3}\b`,
    ].join("|"),
    "gi",
  );

  it.each(["#fff", "#1c9a68", "rgb(0 0 0)", "oklch(1 0 0)", "bg-black/10", "text-white", "bg-red-500"])(
    "recognizes %s",
    (text) => {
      expect(text.match(COLOR)).not.toBeNull();
    },
  );

  it("has none in the components", () => {
    const files = globSync("src/**/*.tsx");
    expect(files).not.toHaveLength(0);
    const found = files.flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(COLOR)].map(([color]) => `${file}: ${color}`),
    );
    expect(found).toEqual([]);
  });
});
