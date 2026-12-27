import { describe, expect, it } from "vitest";
import {
  cancelReturnSchema,
  findSaleSchema,
  pageSchema,
  recordSaleSchema,
  returnSaleSchema,
} from "@/server/sales/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const firstMessage = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0].message;

describe("recordSaleSchema", () => {
  it("accepts a sale with or without a seller", () => {
    const sale = { organizationId, amount: "10.50" };
    expect(recordSaleSchema.parse(sale)).toEqual({ organizationId, amount: 10.5 });
    expect(recordSaleSchema.parse({ ...sale, sellerId: id })).toEqual({
      organizationId,
      amount: 10.5,
      sellerId: id,
    });
  });

  it("asks for a seller when the choice is empty", () => {
    const result = recordSaleSchema.safeParse({ organizationId, amount: "10", sellerId: "" });
    expect(firstMessage(result)).toBe("Choose a seller.");
  });
});

describe("amounts", () => {
  it.each(["0", "-1", "abc", "1,000", "10.005", "10000000000", ""])(
    "rejects %j in sales and returns",
    (amount) => {
      expect(recordSaleSchema.safeParse({ organizationId, amount }).success).toBe(false);
      expect(returnSaleSchema.safeParse({ organizationId, saleId: id, amount }).success).toBe(false);
    },
  );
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
