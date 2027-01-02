import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

import { say } from "@/lib/say";
import { fieldName } from "@/server/field-name";
import { parseForm, tell } from "@/server/form";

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
    expect(parseForm(schema, form({ amount: "10", password: "secret" }), "en")).toEqual({
      data: { amount: 10, password: "secret" },
      values: { amount: "10" },
    });
  });

  it("names simple fields as they are, with every message", () => {
    const schema = z.object({ name: z.string().min(3, "Short.").regex(/^A/, "Start with A."), other: z.string("Missing.") });
    expect(parseForm(schema, form({ name: "x" }), "en")).toEqual({
      state: { errors: { name: ["Short.", "Start with A."], other: ["Missing."] }, values: { name: "x" } },
    });
  });

  it("names the line and the field of a list", () => {
    const schema = z.object({ items: list.pipe(z.array(z.object({ price: z.number("Not a number.") }))) });
    const items = '[{"price":1},{"price":"x"}]';
    expect(parseForm(schema, form({ items }), "en")).toEqual({
      state: { errors: { "items[1].price": ["Not a number."] }, values: { items } },
    });
  });

  it("leaves out problems about no field", () => {
    const schema = z.object({ a: z.string() }).refine(() => false, "Never.");
    expect(parseForm(schema, form({ a: "x" }), "en")).toEqual({
      state: { errors: {}, values: { a: "x" } },
    });
  });

  it("says each message in Portuguese, and a message of Zod itself in a general way", () => {
    const schema = z.object({
      name: z.string().min(3, say("Use at least 2 characters.")).regex(/^A/, say("Enter a name.")),
      items: list.pipe(z.array(z.object({ price: z.number(say("Enter an amount greater than zero.")) }))),
      day: z.iso.date(),
      other: z.literal("x", "constructor"),
    });
    const input = form({ name: "x", items: '[{"price":"x"}]', day: "x", other: "y" });
    expect(parseForm(schema, input, "pt-BR").state?.errors).toEqual({
      name: ["Use pelo menos 2 caracteres.", "Digite um nome."],
      "items[0].price": ["Digite um valor maior que zero."],
      day: ["Confira este valor."],
      other: ["Confira este valor."],
    });
  });
});

describe("tell", () => {
  const notFound = { sentence: "This product was not found." } as const;
  const isOver = { sentence: "Something went wrong. Please try again." } as const;

  it.each([
    ["en", "This product was not found.", "Something went wrong. Please try again."],
    ["pt-BR", "Este produto não foi encontrado.", "Algo deu errado. Tente novamente."],
  ] as const)("says a message, and the ones of a field and of a line, in %s", (language, line, form) => {
    expect(tell({ message: isOver }, language)).toEqual({ message: form });
    expect(tell({ errors: { price: [notFound, isOver] } }, language)).toEqual({
      errors: { price: [line, form] },
    });
    expect(tell({ message: isOver, errors: { "items[1].productId": [notFound] } }, language)).toEqual({
      message: form,
      errors: { "items[1].productId": [line] },
    });
    expect(tell({}, language)).toEqual({});
  });
});
