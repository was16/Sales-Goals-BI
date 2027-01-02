// Every text that people read is in src/texts, in both languages. This looks for the ones that are not.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/lib/language";
import { MESSAGES } from "@/texts/messages";

type Finding = { file: string; text: string };

/** Attributes that people see or hear. */
const TEXT_ATTRIBUTES = [
  "aria-label",
  "title",
  "label",
  "placeholder",
  "hint",
  "description",
  "alt",
];

/** What is not a text for people, and why. Each one has to be found, so nothing stays here for free. */
const ALLOWED: (Finding & { why: string })[] = [
  { file: "src/app/layout.tsx", text: "Sales Goals BI", why: "the name of the app" },
  { file: "src/app/layout.tsx", text: "%s · Sales Goals BI", why: "the name of the app" },
  { file: "src/components/brand.tsx", text: "Sales Goals BI", why: "the name of the app" },
  {
    file: "src/app/org/[orgId]/profile/profile-form.tsx",
    text: "English",
    why: "each language has its own name in both",
  },
  {
    file: "src/app/org/[orgId]/profile/profile-form.tsx",
    text: "Português (Brasil)",
    why: "each language has its own name in both",
  },
  { file: "src/app/(auth)/layout.tsx", text: "xMidYMax slice", why: "a value of SVG" },
  { file: "src/app/(auth)/layout.tsx", text: "M20 190H690", why: "a path of SVG" },
  { file: "src/app/org/[orgId]/menu-bar.tsx", text: "(min-width: 64rem)", why: "a media query" },
  {
    file: "src/app/org/[orgId]/dashboard/charts.tsx",
    text: "relative h-64 xl:h-auto xl:min-h-40 xl:flex-1",
    why: "classes",
  },
  { file: "src/app/org/[orgId]/audit/period-field.tsx", text: "-label", why: "a list of ids" },
  {
    file: "src/app/org/[orgId]/settings/company/calendar/calendar-forms.tsx",
    text: "day",
    why: "the name of a field",
  },
  { file: "src/app/tv/use-tv-data.ts", text: "tv:", why: "a channel of Realtime" },
  {
    file: "src/components/attempt-notices-client.tsx",
    text: "attempts:",
    why: "a channel of Realtime",
  },
  { file: "src/server/token.ts", text: "base64url", why: "an encoding" },
];

const HEADERS = ["Cache-Control", "Referrer-Policy", "Content-Type"];

const hasLetter = (text: string) => /\p{L}/u.test(text);

/** Two words, a word such as "Save", or something such as "1st". */
const looksLikeText = (text: string) =>
  /\p{L}+ \p{L}+/u.test(text) ||
  /(?<![\p{L}\p{N}])\p{Lu}\p{Ll}+(?!\p{L})/u.test(text) ||
  /\p{N}\p{L}+/u.test(text);

/** Every word has a character that only classes have, such as "lg:order-1". */
const isClassList = (text: string) =>
  text.split(/\s+/).every((word) => /^[a-z*&[-]/.test(word) && /[-:[\]]/.test(word));

const isAddress = (text: string) => /^[/?#]\S*$/.test(text);

/** Such as the "-hint" of an id, and the "items[" of a field. */
const isPartOfName = (text: string) => /^[-_.[\]]\S*$|^\S*[-_.[\]]$/.test(text);

const calledName = (node: ts.CallExpression) =>
  ts.isPropertyAccessExpression(node.expression)
    ? node.expression.name.text
    : node.expression.getText();

/** Where no string is for people, whatever it says. */
function isIgnored(node: ts.Node): boolean {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return true;
  if (ts.isTypeNode(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
    return true;
  }
  if (ts.isThrowStatement(node)) return true;
  // "use client" and "use server"
  if (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression)) return true;
  if (ts.isJsxAttribute(node) && node.name.getText() === "className") return true;
  if (ts.isCallExpression(node)) {
    return (
      ["cn", "cva", "select"].includes(calledName(node)) ||
      node.expression.getText().startsWith("console.")
    );
  }
  // The headers of a request or of an answer
  if (ts.isPropertyAssignment(node) && node.name.getText() === "headers") return true;
  if (ts.isStringLiteral(node) && HEADERS.includes(node.text)) return true;
  // The script of the theme, and the example of a call to the webhook
  if (ts.isVariableDeclaration(node) && ["THEME_SCRIPT", "example"].includes(node.name.getText())) {
    return true;
  }
  // The keys of the keyboard
  return ts.isBinaryExpression(node) && /\.key$/.test(node.left.getText());
}

/** The strings that an expression can be, and not the ones that it uses to choose. */
function possibleTexts(node: ts.Expression | undefined): ts.StringLiteralLike[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node];
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) {
    return possibleTexts(node.expression);
  }
  if (ts.isConditionalExpression(node)) {
    return [...possibleTexts(node.whenTrue), ...possibleTexts(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) {
    const isChoice = ["&&", "||", "??"].includes(node.operatorToken.getText());
    return isChoice ? [...possibleTexts(node.left), ...possibleTexts(node.right)] : [];
  }
  return [];
}

function findFixedTexts(file: string, source: string): string[] {
  const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  // A message of the server is the identity of its translation, except where it reaches people.
  const takesMessages =
    file.startsWith("src/lib/") || (file.startsWith("src/server/") && !file.endsWith("actions.ts"));
  const found = new Set<string>();
  /** In a place for texts, where any letter is enough. */
  const shown = new Set<ts.Node>();

  function visit(node: ts.Node) {
    if (isIgnored(node)) return;

    if (ts.isJsxText(node) && hasLetter(node.text)) found.add(node.text.trim());
    if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.includes(node.name.getText())) {
      possibleTexts(node.initializer as ts.Expression | undefined).forEach((text) => shown.add(text));
    }
    if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      possibleTexts(node).forEach((text) => shown.add(text));
    }

    if (ts.isStringLiteralLike(node)) {
      const { text } = node;
      if (takesMessages && Object.hasOwn(MESSAGES, text)) return;
      if (isAddress(text) || isClassList(text)) return;
      if (shown.has(node) ? hasLetter(text) : looksLikeText(text)) found.add(text);
    }
    if (ts.isTemplateExpression(node)) {
      const pieces = [node.head, ...node.templateSpans.map(({ literal }) => literal)];
      for (const { text } of pieces) {
        if (!/\p{L}{2,}/u.test(text) || isAddress(text) || isPartOfName(text)) continue;
        found.add(text.trim());
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(root);
  return [...found];
}

const root = path.resolve(import.meta.dirname, "..");

const files = ["app", "components", "lib", "server", "texts"]
  .flatMap((folder) =>
    readdirSync(path.join(root, "src", folder), { recursive: true, withFileTypes: true }),
  )
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"));

const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("the search for fixed texts", () => {
  const inPage = (source: string) => findFixedTexts("src/app/page.tsx", source);

  it("finds a text between tags", () => {
    expect(inPage("const a = <p>sale</p>;")).toEqual(["sale"]);
    expect(inPage("const a = <p>{isOpen ? 'open' : texts.closed}</p>;")).toEqual(["open"]);
    expect(inPage("const a = <p>{amount} · {time}</p>;")).toEqual([]);
  });

  it.each(TEXT_ATTRIBUTES)("finds a text in %s", (name) => {
    expect(inPage(`const a = <Field ${name}="seller" />;`)).toEqual(["seller"]);
    expect(inPage(`const a = <Field ${name}={isNew ? "new" : texts.old} />;`)).toEqual(["new"]);
    expect(inPage(`const a = <Field ${name}={texts.seller} />;`)).toEqual([]);
  });

  it.each(["two words", "Save", "1st", "#42 was Recorded"])("finds the string %s", (text) => {
    expect(inPage(`const a = "${text}";`)).toEqual([text]);
    expect(inPage(`const a = \`${text}\`;`)).toEqual([text]);
  });

  it("finds a piece of a template", () => {
    expect(inPage("const a = `${count} sales`;")).toEqual(["sales"]);
    expect(inPage("const a = `Sale ${number}`;")).toEqual(["Sale"]);
    expect(inPage("const a = `${a} de ${b}`;")).toEqual(["de"]);
  });

  it("finds a message of the server in an action and in a component", () => {
    const source = 'const a = "Enter your password.";';
    expect(findFixedTexts("src/server/auth/schema.ts", source)).toEqual([]);
    expect(findFixedTexts("src/lib/amount.ts", source)).toEqual([]);
    expect(findFixedTexts("src/server/auth/actions.ts", source)).toEqual(["Enter your password."]);
    expect(findFixedTexts("src/app/page.tsx", source)).toEqual(["Enter your password."]);
    expect(findFixedTexts("src/server/auth/schema.ts", 'const a = "Enter it.";')).toEqual([
      "Enter it.",
    ]);
  });

  it.each([
    '"use client";',
    'import { Save } from "Two words";',
    'type A = "Two words" | "Save";',
    'throw new Error("Only owners can do this.");',
    'console.error("Two words");',
    'const a = <p className="flex flex-col">{cn("flex", isOpen && "grid gap-4")}</p>;',
    'const a = ["lg:order-1 lg:pt-[0.5em]", "organizationId", "sale.recorded", "SG001"];',
    "const a = [`/org/${id}/sales?month=${month}`, `${id}-hint`, `items[${index}].price`];",
    'supabase.from("sales").select("id, two words(Name)");',
    'if (event.key === "Enter") fetch(url, { headers: { "Content-Type": "Save" } });',
  ])("takes %s", (source) => {
    expect(inPage(source)).toEqual([]);
  });
});

describe("the texts of the app", () => {
  it("are all in src/texts", () => {
    const found = files
      .filter((file) => !/^src\/(texts|app\/api|server\/webhooks)\//.test(file))
      .flatMap((file) => findFixedTexts(file, read(file)).map((text) => ({ file, text })));
    const sorted = (findings: Finding[]) =>
      findings.map(({ file, text }) => `${file}: ${text}`).sort();
    expect(sorted(found)).toEqual(sorted(ALLOWED));
  });
});

/** The same in both languages: TV, Webhook, Ranking, Email, Tokens, Link, Menu and "(UTC)". */
const SAME = [
  "auditTexts.subjects.tv",
  "auditTexts.webhook",
  "auditTexts.webhookToken",
  "auditTexts.changes.ranking",
  "authTexts.email",
  "dashboardTexts.title",
  "integrationsTexts.tokens",
  "integrationsTexts.dayInUtc",
  "integrationsTexts.parts.showRanking",
  "integrationsTexts.link",
  "membersTexts.email",
  "organizationTexts.menu",
  "organizationTexts.sections.dashboard",
  "permissionsTexts.groups.dashboard",
  "permissionsTexts.labels.view_ranking",
  "profileTexts.email",
  "salesTexts.sources.webhook",
  "tvTexts.ranking",
];

type Leaf = { place: string; value: unknown };

/** Every text of an area, with its place in it. */
function leaves(value: unknown, place: string): Leaf[] {
  if (typeof value !== "object" || value === null) return [{ place, value }];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, `${place}.${key}`));
}

const areas = await Promise.all(
  files
    .filter((file) => file.startsWith("src/texts/") && !/(amounts|messages)\.ts$/.test(file))
    .map(async (file) => {
      const exported: Record<string, Record<string, unknown>> = await import(path.join(root, file));
      const [name, texts] = Object.entries(exported)[0];
      return { name, texts };
    }),
);

describe("the two languages", () => {
  it("covers every area", () => {
    expect(areas.length).toBeGreaterThan(15);
    for (const { texts } of areas) expect(Object.keys(texts)).toEqual(LANGUAGES);
  });

  it.each(areas)("$name has the same places, with the same types", ({ name, texts }) => {
    const kinds = (language: string) =>
      leaves(texts[language], name).map(({ place, value }) => `${place}: ${typeof value}`);
    expect(kinds("pt-BR").sort()).toEqual(kinds("en").sort());
  });

  it("has no Portuguese text that is empty, or equal to the English one", () => {
    const equal = areas.flatMap(({ name, texts }) => {
      const english = new Map(leaves(texts.en, name).map(({ place, value }) => [place, value]));
      return leaves(texts["pt-BR"], name)
        .filter(({ place, value }) => !value || String(value) === String(english.get(place)))
        .map(({ place }) => place);
    });
    expect(equal).toEqual(SAME);
  });

  it("has no message that is empty, or equal to the English one", () => {
    const equal = Object.entries(MESSAGES).filter(([english, text]) => !text || english === text);
    expect(equal).toEqual([]);
  });
});

/** The files that a file imports by value. Types do not reach the browser. */
function importsByValue(file: string) {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  return source.statements
    .filter((node) => ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
    .filter((node) => {
      if (ts.isExportDeclaration(node)) return !node.isTypeOnly;
      const clause = node.importClause;
      if (!clause) return true;
      const names = clause.namedBindings;
      const onlyTypes =
        !clause.name &&
        names !== undefined &&
        ts.isNamedImports(names) &&
        names.elements.every(({ isTypeOnly }) => isTypeOnly);
      return clause.phaseModifier !== ts.SyntaxKind.TypeKeyword && !onlyTypes;
    })
    .flatMap(({ moduleSpecifier }) => {
      if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) return [];
      const { text } = moduleSpecifier;
      if (!/^(@\/|\.)/.test(text)) return [];
      const base = text.startsWith("@/")
        ? text.replace("@/", "src/")
        : path.posix.join(path.posix.dirname(file), text);
      return files.filter((other) => other.replace(/\.tsx?$/, "") === base);
    });
}

describe("what the browser gets", () => {
  it("never has the messages of the server, nor the texts of the audit", () => {
    const startsWith = (file: string, directive: string) => read(file).startsWith(directive);
    const inBrowser = new Set(files.filter((file) => startsWith(file, '"use client"')));
    for (const file of inBrowser) {
      // An action stays in the server.
      if (startsWith(file, '"use server"')) inBrowser.delete(file);
      else importsByValue(file).forEach((imported) => inBrowser.add(imported));
    }
    expect(inBrowser).toContain("src/texts/common.ts");
    expect(inBrowser).toContain("src/lib/period.ts");
    expect(inBrowser).not.toContain("src/texts/messages.ts");
    expect(inBrowser).not.toContain("src/texts/audit.ts");
  });
});
