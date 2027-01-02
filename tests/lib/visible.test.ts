import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasVisibleText } from "@/lib/visible";
import { displayNameSchema } from "@/server/organizations/schema";
import names from "../visible-names.json";

describe("hasVisibleText", () => {
  it.each(names.visible)("accepts %j", (name) => expect(hasVisibleText(name)).toBe(true));
  it.each(names.invisible)("refuses %j", (name) => expect(hasVisibleText(name)).toBe(false));
  it("refuses an empty text", () => expect(hasVisibleText("")).toBe(false));

  it("has the same examples as the test of the database", () => {
    const sql = readFileSync("supabase/tests/attempts.test.sql", "utf8");
    const examples = sql.split("$names$")[1];
    expect(JSON.parse(examples)).toEqual(names);
  });
});

describe("the name of a person or of a company", () => {
  it("needs a visible character", () => {
    const result = displayNameSchema.safeParse("\u2800\u2800");
    expect(result.error?.issues.map(({ message }) => message)).toEqual([
      "Use at least one visible character.",
    ]);
    expect(displayNameSchema.safeParse("\u2800Ana").success).toBe(true);
  });

  it("says first that an empty one is short", () => {
    expect(displayNameSchema.safeParse(" ").error?.issues[0].message).toBe(
      "Use at least 2 characters.",
    );
  });
});
