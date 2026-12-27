import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { toReturn, toSale } from "@/server/sales/view";

const TODAY = "2026-12-26";
const YESTERDAY = "2026-12-25";
const CANCELED = "2026-12-26T15:00:00Z";

const sale = {
  number: 1042,
  sold_on: YESTERDAY,
  amount: 100,
  canceled_at: null as string | null,
  source: "manual" as const,
  external_id: null,
  memberships: { display_name: "Ana" },
  sale_returns: [] as { amount: number; canceled_at: string | null }[],
};
const saleReturn = {
  id: "r1",
  returned_on: TODAY,
  amount: 30,
  canceled_at: null as string | null,
  sales: { number: 1042, memberships: { display_name: "Ana" } },
};

describe("toSale", () => {
  it("has the fields that the pages show", () => {
    expect(toSale(sale, TODAY, ALL_PERMISSIONS)).toEqual({
      number: 1042,
      day: YESTERDAY,
      sellerName: "Ana",
      amount: 100,
      returned: 0,
      left: 100,
      canceled: false,
      source: "manual",
      externalId: null,
      canCancel: false,
      canReturn: true,
    });
  });

  it("tells where a webhook sale came from", () => {
    const row = { ...sale, source: "webhook" as const, external_id: "ORDER-1042" };
    expect(toSale(row, TODAY, ALL_PERMISSIONS)).toMatchObject({
      source: "webhook",
      externalId: "ORDER-1042",
      canReturn: true,
    });
  });

  it("adds returns in exact cents", () => {
    const sale_returns = [0.1, 0.2].map((amount) => ({ amount, canceled_at: null }));
    expect(toSale({ ...sale, amount: 0.4, sale_returns }, TODAY, [])).toMatchObject({
      returned: 0.3,
      left: 0.1,
    });
  });

  it("ignores canceled returns", () => {
    const sale_returns = [
      { amount: 60, canceled_at: CANCELED },
      { amount: 40, canceled_at: null },
    ];
    expect(toSale({ ...sale, sale_returns }, TODAY, [])).toMatchObject({ returned: 40, left: 60 });
  });

  it.each([
    ["today", { sold_on: TODAY }, true, false],
    ["on an earlier day", {}, false, true],
    // Possible for a few hours after a time zone change.
    ["tomorrow", { sold_on: "2026-12-27" }, true, false],
    ["today, canceled", { sold_on: TODAY, canceled_at: CANCELED }, false, false],
    ["on an earlier day, canceled", { canceled_at: CANCELED }, false, false],
    [
      "today, with a return",
      { sold_on: TODAY, sale_returns: [{ amount: 1, canceled_at: null }] },
      false,
      false,
    ],
    [
      "today, with a canceled return",
      { sold_on: TODAY, sale_returns: [{ amount: 1, canceled_at: CANCELED }] },
      true,
      false,
    ],
    ["earlier, partly returned", { sale_returns: [{ amount: 1, canceled_at: null }] }, false, true],
    ["earlier, all returned", { sale_returns: [{ amount: 100, canceled_at: null }] }, false, false],
  ])("sold %s: canCancel %3$s, canReturn %4$s", (_, change, canCancel, canReturn) => {
    const row = { ...sale, ...change };
    expect(toSale(row, TODAY, ALL_PERMISSIONS)).toMatchObject({ canCancel, canReturn });
  });

  it("offers only what the permissions allow", () => {
    const today = { ...sale, sold_on: TODAY };
    expect(toSale(today, TODAY, ["cancel_sales"]).canCancel).toBe(true);
    expect(toSale(today, TODAY, ["record_sales", "return_sales"]).canCancel).toBe(false);
    expect(toSale(sale, TODAY, ["return_sales"]).canReturn).toBe(true);
    expect(toSale(sale, TODAY, ["record_sales", "cancel_sales"]).canReturn).toBe(false);
  });
});

describe("toReturn", () => {
  it("has the fields that the pages show", () => {
    expect(toReturn(saleReturn, TODAY, ALL_PERMISSIONS)).toEqual({
      id: "r1",
      saleNumber: 1042,
      day: TODAY,
      sellerName: "Ana",
      amount: 30,
      canceled: false,
      canCancel: true,
    });
  });

  it("can only be canceled on its day, once, and with the permission", () => {
    expect(toReturn({ ...saleReturn, returned_on: YESTERDAY }, TODAY, ALL_PERMISSIONS).canCancel).toBe(false);
    expect(toReturn({ ...saleReturn, canceled_at: CANCELED }, TODAY, ALL_PERMISSIONS)).toMatchObject({
      canceled: true,
      canCancel: false,
    });
    expect(toReturn(saleReturn, TODAY, ["cancel_sales"]).canCancel).toBe(false);
  });
});
