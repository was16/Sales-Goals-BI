import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/organizations/service")>()),
  requireOrganization: vi.fn(),
  listSellers: vi.fn(),
}));

import { ALL_PERMISSIONS } from "@/lib/permissions";
import { listSellers, requireOrganization } from "@/server/organizations/service";
import {
  cancelReturn,
  cancelSale,
  getSale,
  getSales,
  recordSale,
  returnSale,
  salesError,
} from "@/server/sales/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const firstPage = { month: undefined, page: undefined, returnsPage: undefined };

const saleRow = (number: number) => ({
  id,
  number,
  sold_on: "2026-12-25",
  amount: 100,
  canceled_at: null,
  memberships: { display_name: "Ana" },
  sale_returns: [] as { id: string; returned_on: string; amount: number; canceled_at: null }[],
});
const returnRow = (number: number) => ({
  id: `r${number}`,
  returned_on: "2026-12-26",
  amount: 30,
  canceled_at: null,
  sales: { number, memberships: { display_name: "Ana" } },
});

let tables: Record<string, unknown>;
let filters: [table: string, method: string, ...args: unknown[]][];
const rpc = vi.fn();

/** A query that records its filters and resolves to the rows of the table. */
function query(table: string) {
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (result: unknown) => void) => resolve({ data: tables[table], error: null })
          : (...args: unknown[]) => {
              filters.push([table, method, ...args]);
              return builder;
            },
    },
  );
  return builder;
}

function signInAs(role: "owner" | "manager" | "seller") {
  vi.mocked(requireOrganization).mockResolvedValue({
    id: organizationId,
    name: "Aurora",
    currency: "BRL",
    displayName: "Ana Souza",
    role,
    permissions: ALL_PERMISSIONS,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  signInAs("manager");
  vi.mocked(listSellers).mockResolvedValue([{ id, display_name: "Ana" }]);
  tables = { sales: [], sale_returns: [] };
  filters = [];
  rpc.mockImplementation(async (name: string) => ({
    data: { current_day: "2026-12-26", sales_total: 70.5, record_sale: 1042 }[name] ?? null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({ rpc, from: query } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
});

describe("getSales", () => {
  it.each([undefined, "", "2026-13", "1999-12", "2027-01", ["2026-11", "2026-10"]])(
    "opens the current month for %j",
    async (month) => {
      const sales = await getSales(organizationId, { ...firstPage, month });
      expect(sales).toMatchObject({ month: "2026-12", currentMonth: "2026-12", total: 70.5 });
    },
  );

  it("keeps a past month", async () => {
    const sales = await getSales(organizationId, { ...firstPage, month: "2026-11" });
    expect(sales).toMatchObject({ month: "2026-11", currentMonth: "2026-12" });
    expect(rpc).toHaveBeenCalledWith("sales_total", {
      organization_id: organizationId,
      month: "2026-11-01",
    });
    expect(filters).toContainEqual(["sales", "gte", "sold_on", "2026-11-01"]);
    expect(filters).toContainEqual(["sales", "lt", "sold_on", "2026-12-01"]);
    expect(filters).toContainEqual(["sale_returns", "gte", "returned_on", "2026-11-01"]);
    expect(filters).toContainEqual(["sale_returns", "lt", "returned_on", "2026-12-01"]);
  });

  it("shows 50 rows of 51, and that there is another page", async () => {
    tables.sales = Array.from({ length: 51 }, (_, i) => saleRow(100 - i));
    tables.sale_returns = Array.from({ length: 50 }, (_, i) => returnRow(100 - i));
    const { sales, returns } = await getSales(organizationId, firstPage);
    expect(sales.items).toHaveLength(50);
    expect(sales.items[49].number).toBe(51);
    expect(sales).toMatchObject({ page: 1, hasNext: true });
    expect(returns.items).toHaveLength(50);
    expect(returns).toMatchObject({ page: 1, hasNext: false });
  });

  it("asks for each page on its own", async () => {
    const { sales, returns } = await getSales(organizationId, {
      month: undefined,
      page: "3",
      returnsPage: "2",
    });
    expect([sales.page, returns.page]).toEqual([3, 2]);
    expect(filters).toContainEqual(["sales", "range", 100, 150]);
    expect(filters).toContainEqual(["sale_returns", "range", 50, 100]);
  });

  it.each(["owner", "manager"] as const)("lists the sellers for the %s", async (role) => {
    signInAs(role);
    expect((await getSales(organizationId, firstPage)).sellers).toEqual([{ id, display_name: "Ana" }]);
  });

  it("does not list the sellers for a seller", async () => {
    signInAs("seller");
    expect((await getSales(organizationId, firstPage)).sellers).toBeNull();
    expect(listSellers).not.toHaveBeenCalled();
  });
});

describe("getSale", () => {
  it("returns the sale with its returns", async () => {
    const { id: returnId, returned_on, amount, canceled_at } = returnRow(1042);
    const row = saleRow(1042);
    row.sale_returns = [{ id: returnId, returned_on, amount, canceled_at }];
    tables.sales = row;
    expect(await getSale(organizationId, "1042")).toMatchObject({
      id,
      number: 1042,
      returned: 30,
      left: 70,
      canReturn: true,
      returns: [{ id: "r1042", saleNumber: 1042, sellerName: "Ana", canCancel: true }],
    });
    expect(filters).toContainEqual(["sales", "eq", "number", 1042]);
  });

  it("is null for an unknown number", async () => {
    tables.sales = null;
    expect(await getSale(organizationId, 7)).toBeNull();
  });

  it("is null for an invalid number, without a query", async () => {
    expect(await getSale(organizationId, "abc")).toBeNull();
    expect(filters).toEqual([]);
  });
});

describe("writes", () => {
  it("returns the number of the recorded sale", async () => {
    expect(await recordSale({ organizationId, amount: 10, sellerId: id })).toEqual({ number: 1042 });
    expect(rpc).toHaveBeenCalledWith("record_sale", {
      organization_id: organizationId,
      amount: 10,
      seller_id: id,
    });
  });

  it("calls the function of each action", async () => {
    expect(await cancelSale({ organizationId, saleId: id })).toEqual({});
    expect(await returnSale({ organizationId, saleId: id, amount: 5 })).toEqual({});
    expect(await cancelReturn({ organizationId, returnId: id })).toEqual({});
    const organization = { organization_id: organizationId };
    expect(rpc.mock.calls).toEqual([
      ["cancel_sale", { ...organization, sale_id: id }],
      ["return_sale", { ...organization, sale_id: id, amount: 5 }],
      ["cancel_return", { ...organization, return_id: id }],
    ]);
  });

  it("translates the errors of the database", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const refused = { error: "You no longer have permission to do this." };
    expect(await recordSale({ organizationId, amount: 10 })).toEqual(refused);
    expect(await cancelSale({ organizationId, saleId: id })).toEqual(refused);
    expect(await returnSale({ organizationId, saleId: id, amount: 5 })).toEqual(refused);
    expect(await cancelReturn({ organizationId, returnId: id })).toEqual(refused);
  });
});

it.each([
  ["getSales", () => getSales(organizationId, firstPage)],
  ["getSale", () => getSale(organizationId, 1)],
  ["recordSale", () => recordSale({ organizationId, amount: 10 })],
  ["cancelSale", () => cancelSale({ organizationId, saleId: id })],
  ["returnSale", () => returnSale({ organizationId, saleId: id, amount: 5 })],
  ["cancelReturn", () => cancelReturn({ organizationId, returnId: id })],
])("%s gives a non-member the 404 page", async (_, call) => {
  vi.mocked(requireOrganization).mockRejectedValue(new Error("404"));
  await expect(call()).rejects.toThrow("404");
  expect(createClient).not.toHaveBeenCalled();
});

describe("salesError", () => {
  it.each([
    ["42501", "You no longer have permission to do this."],
    ["SG004", "This person is not a seller in this organization."],
    ["SG005", "Enter an amount like 50000.00, without commas."],
    ["SG008", "This sale was not found."],
    ["SG009", "This was already canceled."],
    ["SG010", "The day is over, so this can no longer be canceled."],
    ["SG011", "This sale has a return, so it cannot be canceled."],
    ["SG012", "Returns start on the day after the sale. Until then, cancel the sale instead."],
    ["SG013", "The return is higher than the amount left."],
  ])("translates %s", (code, message) => {
    expect(salesError({ code })).toBe(message);
  });

  it("rethrows errors it does not know", () => {
    expect(() => salesError({ code: "XX000" })).toThrow();
  });
});
