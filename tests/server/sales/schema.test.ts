import { describe, expect, it } from "vitest";
import {
  cancelReturnSchema,
  findSaleSchema,
  listSchema,
  pageSchema,
  recordSaleSchema,
  returnSaleSchema,
} from "@/server/sales/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const firstMessage = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0].message;

const line = { productId: id, price: "10.50" };
/** Lines with different products. */
const linesOf = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...line,
    productId: `7b0e4c52-51b5-4f0a-8f3c-${String(index).padStart(12, "0")}`,
  }));
const saleOf = (...lines: object[]) => ({ organizationId, items: JSON.stringify(lines) });
/** The path and the message of each problem. */
const problems = (result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.error?.issues.map(({ path, message }) => [path.join("."), message]);

describe("recordSaleSchema", () => {
  it("accepts a sale with or without a seller", () => {
    const items = [{ productId: id, price: 10.5 }];
    expect(recordSaleSchema.parse(saleOf(line))).toEqual({ organizationId, items });
    expect(recordSaleSchema.parse({ ...saleOf(line), sellerId: id })).toEqual({
      organizationId,
      items,
      sellerId: id,
    });
  });

  it("asks for a seller when the choice is empty", () => {
    const result = recordSaleSchema.safeParse({ ...saleOf(line), sellerId: "" });
    expect(firstMessage(result)).toBe("Choose a seller.");
  });

  it("leaves out what the form keeps in each line for itself", () => {
    const { items } = recordSaleSchema.parse(saleOf({ ...line, id: 3 }));
    expect(items).toEqual([{ productId: id, price: 10.5 }]);
  });

  it.each([
    ["nothing", undefined],
    ["text that is not JSON", "[{"],
    ["JSON that is not a list", "{}"],
    ["no lines", "[]"],
    ["51 lines", saleOf(...linesOf(51)).items],
  ])("asks for 1 to 50 products with %s", (_, items) => {
    expect(problems(recordSaleSchema.safeParse({ organizationId, items }))).toEqual([
      ["items", "Add from 1 to 50 products."],
    ]);
  });

  it("accepts 50 lines", () => {
    expect(recordSaleSchema.parse(saleOf(...linesOf(50))).items).toHaveLength(50);
  });

  it("names the line and the field of each problem", () => {
    const sale = saleOf(line, { productId: "", price: "1,5" });
    expect(problems(recordSaleSchema.safeParse(sale))).toEqual([
      ["items.1.productId", "Choose a product."],
      ["items.1.price", "Enter an amount like 50000.00, without commas."],
    ]);
  });

  it("refuses each line that repeats a product, also in capital letters", () => {
    const [first, second] = linesOf(2);
    const again = { ...first, productId: first.productId.toUpperCase(), price: "3" };
    expect(problems(recordSaleSchema.safeParse(saleOf(first, second, again, first)))).toEqual([
      ["items.2.productId", "This product is already in the sale."],
      ["items.3.productId", "This product is already in the sale."],
    ]);
  });

  it("does not call lines without a product repeated", () => {
    const empty = { ...line, productId: "" };
    expect(problems(recordSaleSchema.safeParse(saleOf(empty, empty)))).toEqual([
      ["items.0.productId", "Choose a product."],
      ["items.1.productId", "Choose a product."],
    ]);
  });

  it.each(["0", "-1", "abc", "1,000", "10.005", "10000000000", ""])(
    "rejects the price %j",
    (price) => {
      expect(recordSaleSchema.safeParse(saleOf({ ...line, price })).success).toBe(false);
    },
  );
});

describe("returnSaleSchema", () => {
  const sale = { organizationId, saleId: id };
  const items = JSON.stringify([{ saleItemId: id }]);

  it.each(["0", "-1", "abc", "1,000", "10.005", "10000000000", ""])(
    "rejects %j without products",
    (amount) => {
      const result = returnSaleSchema.safeParse({ ...sale, amount });
      expect(problems(result)?.map(([path]) => path)).toEqual(["amount"]);
    },
  );

  it("needs an amount above zero only without products", () => {
    expect(firstMessage(returnSaleSchema.safeParse({ ...sale, amount: "0" }))).toBe(
      "Enter an amount greater than zero.",
    );
    expect(returnSaleSchema.parse({ ...sale, amount: "0", items })).toEqual({
      ...sale,
      amount: 0,
      items: [{ saleItemId: id }],
    });
  });

  it("asks for at least one product", () => {
    expect(problems(returnSaleSchema.safeParse({ ...sale, amount: "0", items: "[]" }))).toEqual([
      ["items", "Choose at least one product."],
    ]);
  });
});

it("rejects an invalid return id", () => {
  expect(cancelReturnSchema.safeParse({ organizationId, returnId: "1" }).success).toBe(false);
});

describe("findSaleSchema", () => {
  it.each([
    ["1042", 1042],
    ["#1042", 1042],
    [" #7 ", 7],
    ["999999999", 999999999],
  ])("accepts %j", (number, expected) => {
    expect(findSaleSchema.parse({ organizationId, number }).number).toBe(expected);
  });

  it.each(["", "#", "abc", "10.5", "-1", "##1", "# 1", "1234567890", undefined])(
    "rejects %j",
    (number) => {
      const result = findSaleSchema.safeParse({ organizationId, number });
      expect(firstMessage(result)).toBe("Enter a sale number like 1042.");
    },
  );
});

describe("listSchema", () => {
  const defaults = {
    tab: "sales",
    month: undefined,
    seller: undefined,
    product: undefined,
    status: undefined,
    page: 1,
  };

  it("has a default for everything", () => {
    expect(listSchema.parse({})).toEqual(defaults);
  });

  it("accepts every parameter together", () => {
    const query = { tab: "returns", month: "2026-12", seller: id, product: id, status: "canceled" };
    expect(listSchema.parse({ ...query, page: "2" })).toEqual({ ...query, page: 2 });
    expect(listSchema.parse({ status: "active" }).status).toBe("active");
  });

  it("ignores what is invalid, and keeps the rest", () => {
    const invalid = { tab: "goals", month: "2026-13", seller: "all", product: "1", status: "all" };
    expect(listSchema.parse({ ...invalid, page: "0" })).toEqual(defaults);
    expect(listSchema.parse({ ...invalid, product: id })).toEqual({ ...defaults, product: id });
  });

  it("ignores repeated parameters", () => {
    const repeated = {
      tab: ["returns", "returns"],
      month: ["2026-11", "2026-12"],
      seller: [id, id],
      product: [id, id],
      status: ["canceled", "active"],
      page: ["2", "3"],
    };
    expect(listSchema.parse(repeated)).toEqual(defaults);
  });
});

describe("pageSchema", () => {
  it.each([
    ["1", 1],
    ["2", 2],
    ["99999", 99999],
  ])("accepts %j", (page, expected) => {
    expect(pageSchema.parse(page)).toBe(expected);
  });

  it.each([undefined, "", "0", "-1", "1.5", "abc", "100000", ["2", "3"]])(
    "turns %j into the first page",
    (page) => {
      expect(pageSchema.parse(page)).toBe(1);
    },
  );
});
