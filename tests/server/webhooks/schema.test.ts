import { describe, expect, it } from "vitest";
import { payloadErrors, webhookSaleSchema } from "@/server/webhooks/schema";

const EXTERNAL_ID = "Send a text from 1 to 100 characters, without control characters.";
const SELLER_CODE = "Send the code of the seller, from the Integrations tab of Settings.";
const ITEMS = "Send a list from 1 to 50 items.";
const PRODUCT_CODE = "Send the code of the product, from the page of products in Settings.";
const PRICE =
  "Send a number like 1499.90, greater than zero, with up to two decimals, up to 9999999999.99.";
const CURRENCY = "Send USD, BRL or EUR.";

const item = { product_code: "PLAN-6M", price: 1190 };
const sale = {
  external_id: "ORDER-1042",
  seller_code: "sel_4f9a1c07be32",
  currency: "BRL",
  items: [item],
};

function errors(payload: unknown) {
  const { error } = webhookSaleSchema.safeParse(payload);
  return error && payloadErrors(error);
}

describe("webhookSaleSchema", () => {
  it("accepts a valid payload", () => {
    expect(webhookSaleSchema.parse(sale)).toEqual(sale);
  });

  it("ignores white space around the texts, and nothing else", () => {
    const payload = { ...sale, external_id: " \tOrder 1\n", seller_code: ` ${sale.seller_code} ` };
    expect(webhookSaleSchema.parse(payload)).toEqual({ ...sale, external_id: "Order 1" });
  });

  it.each([
    ["external_id", [undefined, null, 1042, "", "  ", "x".repeat(101)], EXTERNAL_ID],
    ["seller_code", [undefined, null, 7, "", "  ", "x".repeat(101)], SELLER_CODE],
    ["currency", [undefined, null, 1, "", "GBP", "brl"], CURRENCY],
    ["items", [undefined, null, {}, "[]", [], Array(51).fill(item)], ITEMS],
  ])("reports %s, whatever the problem", (field, values, message) => {
    for (const value of values) {
      expect(errors({ ...sale, [field]: value }), String(value)).toEqual({ [field]: [message] });
    }
  });

  it.each([
    ["product_code", [undefined, null, 7, "", " PLAN", "A B", "x".repeat(41)], PRODUCT_CODE],
    [
      "price",
      [undefined, null, "10", "", true, 0, -0, -1, 1.999, 1e-7, 10_000_000_000, 1e21, Infinity],
      PRICE,
    ],
  ])("reports %s of an item, whatever the problem", (field, values, message) => {
    for (const value of values) {
      const items = [item, { ...item, [field]: value }];
      expect(errors({ ...sale, items }), String(value)).toEqual({ [`items[1].${field}`]: [message] });
    }
  });

  it("reports every problem of an item, unknown fields too", () => {
    const items = [{ product_code: "PLAN", price: 0, discount: 5, quantity: 2 }, 7];
    expect(errors({ ...sale, items })).toEqual({
      "items[0].price": [PRICE],
      "items[0].discount": ["Unknown field."],
      "items[0].quantity": ["Unknown field."],
      "items[1]": [expect.any(String)],
    });
  });

  it("does not accept the total anymore", () => {
    expect(errors({ ...sale, amount: 1190 })).toEqual({ amount: ["Unknown field."] });
  });

  it.each([0.01, 1, 100.1, 9_999_999_999.99])("accepts the price %d", (price) => {
    const { items } = webhookSaleSchema.parse({ ...sale, items: [{ ...item, price }] });
    expect(items[0].price).toBe(price);
  });

  it("accepts 50 items", () => {
    const items = Array(50).fill(item);
    expect(webhookSaleSchema.parse({ ...sale, items }).items).toHaveLength(50);
  });

  it.each(["A\u0000", "A\u0000B", "A\nB", "A\u007fB", "A\u0085B", "\ud800", "A\udc00B"])(
    "refuses %j, which Postgres may not read, in both texts",
    (text) => {
      expect(errors({ ...sale, external_id: text, seller_code: text })).toEqual({
        external_id: [EXTERNAL_ID],
        seller_code: [SELLER_CODE],
      });
    },
  );

  it("counts characters, as Postgres does", () => {
    expect(errors({ ...sale, external_id: "🛒".repeat(100) })).toBeUndefined();
    expect(errors({ ...sale, external_id: "🛒".repeat(101) })).toEqual({ external_id: [EXTERNAL_ID] });
  });

  it("reports each unknown field under its own name, next to other problems", () => {
    const payload = JSON.parse(
      JSON.stringify({ ...sale, currency: "GBP", date: "2026-12-01", day: 1 }).replace("{", '{"__proto__":1,'),
    );
    const fields = errors(payload);
    expect(Object.entries(fields ?? {}).sort()).toEqual([
      ["__proto__", ["Unknown field."]],
      ["currency", [CURRENCY]],
      ["date", ["Unknown field."]],
      ["day", ["Unknown field."]],
    ]);
  });

  it.each([null, [], [sale], "text", 1])("has no fields for %j", (payload) => {
    expect(webhookSaleSchema.safeParse(payload).success).toBe(false);
    expect(errors(payload)).toBeUndefined();
  });
});
