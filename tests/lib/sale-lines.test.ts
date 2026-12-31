import { describe, expect, it } from "vitest";
import { lineErrors, typedCents } from "@/lib/sale-lines";

describe("what was typed", () => {
  it.each([
    ["10.5", 1050],
    [" 0.29 ", 29],
    ["0", 0],
    ["1,5", null],
    ["1.005", null],
    ["", null],
  ])("the amount %j is %j cents", (text, cents) => {
    expect(typedCents(text)).toBe(cents);
  });
});

describe("lineErrors", () => {
  const first = { id: 0, price: "10" };
  const second = { id: 1, price: "1,5" };
  const state = {
    errors: { "items[1].price": ["No commas."] },
    values: { items: JSON.stringify([first, second]) },
  };

  it("belong to the line that was sent in that position", () => {
    expect(lineErrors(state, second)("price")).toEqual(["No commas."]);
    expect(lineErrors(state, second)("productId")).toBeUndefined();
    expect(lineErrors(state, first)("price")).toBeUndefined();
  });

  it("disappear when the line changes", () => {
    expect(lineErrors(state, { ...second, price: "1.5" })("price")).toBeUndefined();
  });

  it("are none for a line that was not sent, and before sending", () => {
    expect(lineErrors(state, { id: 2, price: "1,5" })("price")).toBeUndefined();
    expect(lineErrors({}, second)("price")).toBeUndefined();
  });
});
