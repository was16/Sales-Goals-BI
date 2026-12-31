import { describe, expect, it } from "vitest";
import {
  archiveProductSchema,
  createProductSchema,
  updateProductSchema,
} from "@/server/products/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const productId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const product = { organizationId, name: "Installation", price: "420.50", code: "INSTALL" };

const NAME = "Use 1 to 80 characters.";
const CODE = "Use 1 to 40 letters, digits, dots, hyphens or underscores.";

/** Messages by field. */
function errors(result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return Object.fromEntries(
    result.error?.issues.map(({ path, message }) => [path.join("."), message]) ?? [],
  );
}

describe("createProductSchema", () => {
  it("accepts a product, without the spaces around the texts", () => {
    const input = { ...product, name: " Installation ", code: " INSTALL " };
    expect(createProductSchema.parse(input)).toEqual({ ...product, price: 420.5 });
  });

  it.each(["", "  ", undefined])("leaves the code %j to the database", (code) => {
    expect(createProductSchema.parse({ ...product, code }).code).toBeUndefined();
  });
});

describe("updateProductSchema", () => {
  it("accepts a product", () => {
    expect(updateProductSchema.parse({ ...product, productId })).toEqual({
      ...product,
      productId,
      price: 420.5,
    });
  });

  it.each(["", "  ", undefined])("needs a code, not %j", (code) => {
    expect(errors(updateProductSchema.safeParse({ ...product, productId, code }))).toEqual({ code: CODE });
  });
});

describe.each([
  ["create", createProductSchema],
  ["update", updateProductSchema],
])("the limits, to %s", (_, schema) => {
  const check = (change: object) => errors(schema.safeParse({ ...product, productId, ...change }));

  it.each(["", "  ", "x".repeat(81), "A\nB", "A\u0000"])("refuses the name %j", (name) => {
    expect(check({ name })).toEqual({ name: NAME });
  });

  it.each(["x".repeat(41), "A B", "É", "A/B", "A\nB"])("refuses the code %j", (code) => {
    expect(check({ code })).toEqual({ code: CODE });
  });

  it.each(["", "0", "1,5", "-1", "1.005", "10000000000"])("refuses the price %j", (price) => {
    expect(Object.keys(check({ price }))).toEqual(["price"]);
  });

  it("accepts the longest values, counted as Postgres does", () => {
    expect(check({ name: "🛒".repeat(80), code: "a.B-_".repeat(8), price: "9999999999.99" })).toEqual({});
  });
});

describe("archiveProductSchema", () => {
  it.each([
    ["true", true],
    ["false", false],
  ])("reads %j", (archived, expected) => {
    expect(archiveProductSchema.parse({ organizationId, productId, archived }).archived).toBe(expected);
  });

  it.each(["", "yes", undefined])("refuses %j", (archived) => {
    expect(archiveProductSchema.safeParse({ organizationId, productId, archived }).success).toBe(false);
  });
});
