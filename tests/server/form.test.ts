import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

import { fieldName } from "@/server/field-name";
import { parseForm } from "@/server/form";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("fieldName", () => {
  it.each([
    [[], ""],
    [["amount"], "amount"],
    [["items"], "items"],
    [["items", 1], "items[1]"],
    [["items", 1, "price"], "items[1].price"],
    [["a", "b"], "a.b"],
  ])("%j is %j", (path, name) => {
    expect(fieldName(path)).toBe(name);
  });
});

describe("parseForm", () => {
  const list = z.string().transform((text): unknown => JSON.parse(text));

  it("gives the data and the values as sent, without the password", () => {
    const schema = z.object({ amount: z.string().transform(Number), password: z.string() });
    expect(parseForm(schema, form({ amount: "10", password: "secret" }))).toEqual({
      data: { amount: 10, password: "secret" },
      values: { amount: "10" },
    });
  });

  it("names simple fields as they are, with every message", () => {
    const schema = z.object({ name: z.string().min(3, "Short.").regex(/^A/, "Start with A."), other: z.string("Missing.") });
    expect(parseForm(schema, form({ name: "x" }))).toEqual({
      state: { errors: { name: ["Short.", "Start with A."], other: ["Missing."] }, values: { name: "x" } },
    });
  });

  it("names the line and the field of a list", () => {
    const schema = z.object({ items: list.pipe(z.array(z.object({ price: z.number("Not a number.") }))) });
    const items = '[{"price":1},{"price":"x"}]';
    expect(parseForm(schema, form({ items }))).toEqual({
      state: { errors: { "items[1].price": ["Not a number."] }, values: { items } },
    });
  });

  it("leaves out problems about no field", () => {
    const schema = z.object({ a: z.string() }).refine(() => false, "Never.");
    expect(parseForm(schema, form({ a: "x" }))).toEqual({ state: { errors: {}, values: { a: "x" } } });
  });
});
