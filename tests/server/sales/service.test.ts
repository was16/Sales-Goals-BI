import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/organizations/service")>()),
  requireOrganization: vi.fn(),
  listSellers: vi.fn(),
}));
vi.mock("@/server/products/service");

import { ALL_PERMISSIONS } from "@/lib/permissions";
import { listSellers, requireOrganization } from "@/server/organizations/service";
import { getProductChoices } from "@/server/products/service";
import {
  cancelReturn,
  cancelSale,
  findSale,
  getSale,
  getSales,
  recordSale,
  returnSale,
  salesError,
} from "@/server/sales/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const otherId = "9d1c2b3a-4e5f-4a6b-8c7d-0e1f2a3b4c5d";
/** The default list. */
const firstPage = {};
const returnsTab = { tab: "returns" };

const items = [{ productId: id, price: 10.5 }];

const saleRow = (number: number) => ({
  id,
  number,
  sold_on: "2026-12-25",
  amount: 100,
  canceled_at: null,
  memberships: { display_name: "Ana" },
  sale_items: [] as object[],
  sale_returns: [] as object[],
});
const returnRow = (number: number) => ({
  id: `r${number}`,
  returned_on: "2026-12-26",
  amount: 30,
  canceled_at: null,
  sales: { number, memberships: { display_name: "Ana" } },
  sale_return_items: [] as object[],
});

let tables: Record<string, unknown>;
let counts: Record<string, number>;
/** Rows from which PostgREST refuses a page, as it does past the end. */
let ends: Record<string, number>;
let filters: [table: string, method: string, ...args: unknown[]][];
const rpc = vi.fn();

/** A query that records its filters and resolves to the rows of the table. */
function query(table: string) {
  let isPastEnd = false;
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (result: unknown) => void) =>
              resolve(
                isPastEnd
                  ? { data: null, count: null, error: { code: "PGRST103" } }
                  : { data: tables[table], count: counts[table] ?? null, error: null },
              )
          : (...args: unknown[]) => {
              if (method === "range") isPastEnd = (args[0] as number) >= (ends[table] ?? Infinity);
              filters.push([table, method, ...args]);
              return builder;
            },
    },
  );
  return builder;
}

function signInAs(role: "owner" | "manager" | "seller", permissions = ALL_PERMISSIONS) {
  vi.mocked(requireOrganization).mockResolvedValue({
    id: organizationId,
    name: "Aurora",
    currency: "BRL",
    displayName: "Ana Souza",
    role,
    permissions,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  signInAs("manager");
  vi.mocked(listSellers).mockResolvedValue([{ id, display_name: "Ana" }]);
  vi.mocked(getProductChoices).mockResolvedValue([
    { id, name: "Installation", price: 420, archived: false },
    { id: otherId, name: "Old plan", price: 90, archived: true },
  ]);
  tables = { sales: [], sale_returns: [] };
  counts = {};
  ends = {};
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

    await getSales(organizationId, { ...returnsTab, month: "2026-11" });
    expect(filters).toContainEqual(["sale_returns", "gte", "returned_on", "2026-11-01"]);
    expect(filters).toContainEqual(["sale_returns", "lt", "returned_on", "2026-12-01"]);
  });

  it("reads only the list of the open tab", async () => {
    tables = { sales: [saleRow(7)], sale_returns: [returnRow(8)] };
    counts = { sales: 398, sale_returns: 21 };

    const open = await getSales(organizationId, firstPage);
    expect(open.sales).toMatchObject({ items: [{ number: 7 }], page: 1, count: 398, pageSize: 20 });
    expect(open.returns).toBeNull();
    expect(new Set(filters.map(([table]) => table))).toEqual(new Set(["sales"]));

    filters = [];
    const other = await getSales(organizationId, returnsTab);
    expect(other.returns).toMatchObject({ items: [{ saleNumber: 8 }], page: 1, count: 21 });
    expect(other.sales).toBeNull();
    expect(new Set(filters.map(([table]) => table))).toEqual(new Set(["sale_returns"]));
  });

  it.each([
    [firstPage, "sales"],
    [returnsTab, "sale_returns"],
  ])("asks for 20 rows of the page, with their number, with %j", async (query, table) => {
    await getSales(organizationId, { ...query, page: "3" });
    expect(filters).toContainEqual([table, "range", 40, 59]);
    expect(filters).toContainEqual([table, "eq", "organization_id", organizationId]);
    expect(filters).toContainEqual([table, "select", expect.any(String), { count: "exact" }]);
  });

  it.each([
    [firstPage, "sales"],
    [returnsTab, "sale_returns"],
  ] as const)("reads the first page instead of one past the end, with %j", async (query, table) => {
    tables = { sales: [saleRow(7)], sale_returns: [returnRow(8)] };
    counts[table] = 1;
    ends[table] = 1;
    const answer = await getSales(organizationId, { ...query, page: "2" });
    expect(answer.sales ?? answer.returns).toMatchObject({ page: 1, count: 1 });
    expect((answer.sales ?? answer.returns)?.items).toHaveLength(1);
    expect(filters.filter(([, method]) => method === "range")).toEqual([
      [table, "range", 20, 39],
      [table, "range", 0, 19],
    ]);
  });

  it("throws other errors of a list", async () => {
    ends.sales = 0;
    await expect(getSales(organizationId, firstPage)).rejects.toMatchObject({ code: "PGRST103" });
  });

  it("filters the sales by seller, product and status together", async () => {
    const query = { seller: id, product: otherId, status: "canceled" };
    expect((await getSales(organizationId, query)).filters).toEqual(query);
    expect(filters).toContainEqual(["sales", "eq", "seller_id", id]);
    expect(filters).toContainEqual(["sales", "eq", "filter.product_id", otherId]);
    expect(filters).toContainEqual(["sales", "not", "canceled_at", "is", null]);
    expect(filters).toContainEqual([
      "sales",
      "select",
      expect.stringContaining("filter:sale_items!inner(product_id)"),
      expect.anything(),
    ]);
  });

  it("filters the returns by the seller of the sale, by what came back and by status", async () => {
    await getSales(organizationId, { ...returnsTab, seller: id, product: otherId, status: "active" });
    expect(filters).toContainEqual(["sale_returns", "eq", "sales.seller_id", id]);
    expect(filters).toContainEqual(["sale_returns", "eq", "filter.sale_items.product_id", otherId]);
    expect(filters).toContainEqual(["sale_returns", "is", "canceled_at", null]);
    expect(filters).toContainEqual([
      "sale_returns",
      "select",
      expect.stringContaining("filter:sale_return_items!inner(sale_items!inner(product_id))"),
      expect.anything(),
    ]);
  });

  it("asks for no filter without one", async () => {
    await getSales(organizationId, { seller: "all", product: "all", status: "all" });
    const fields = filters.filter(([, method]) => method === "eq").map(([, , field]) => field);
    expect(fields).toEqual(["organization_id"]);
    expect(filters.filter(([, method]) => method === "is" || method === "not")).toEqual([]);
  });

  it("ignores the filters that the person does not have", async () => {
    signInAs("seller", ["return_sales"]);
    const query = { seller: id, product: otherId, status: "active" };
    expect((await getSales(organizationId, query)).filters).toEqual({
      seller: undefined,
      product: undefined,
      status: "active",
    });
    expect(filters.map(([, , field]) => field)).not.toContain("seller_id");
    expect(filters.map(([, , field]) => field)).not.toContain("filter.product_id");

    signInAs("seller", ["record_sales"]);
    expect((await getSales(organizationId, query)).filters).toEqual({
      seller: undefined,
      product: otherId,
      status: "active",
    });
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

  it("offers the active products, and filters by all of them", async () => {
    expect(await getSales(organizationId, firstPage)).toMatchObject({
      products: [{ id, name: "Installation", price: 420 }],
      filterProducts: [
        { id, name: "Installation" },
        { id: otherId, name: "Old plan" },
      ],
    });
  });

  it("has nothing to offer with only archived products", async () => {
    vi.mocked(getProductChoices).mockResolvedValue([
      { id: otherId, name: "Old plan", price: 90, archived: true },
    ]);
    expect(await getSales(organizationId, firstPage)).toMatchObject({
      products: [],
      filterProducts: [{ id: otherId, name: "Old plan" }],
    });
  });

  it("has the products only for people who can record sales", async () => {
    signInAs("seller", ["return_sales"]);
    expect(await getSales(organizationId, firstPage)).toMatchObject({
      products: null,
      filterProducts: null,
    });
    expect(getProductChoices).not.toHaveBeenCalled();
  });
});

describe("getSale", () => {
  it("returns the sale with its products and returns", async () => {
    const row = saleRow(1042);
    row.sale_items = [
      { id: "i1", name: "Installation", code: "INSTALL", list_price: 40, price: 30 },
      { id: "i2", name: "Delivery", code: "DELIVERY", list_price: 70, price: 70 },
    ];
    row.sale_returns = [
      {
        ...returnRow(1042),
        fee: 5,
        sale_return_items: [
          { sale_item_id: "i1", sale_items: { name: "Installation", position: 1 } },
        ],
      },
    ];
    tables.sales = row;
    expect(await getSale(organizationId, "1042")).toMatchObject({
      id,
      number: 1042,
      returned: 30,
      left: 70,
      canReturn: true,
      lines: [
        { id: "i1", name: "Installation", price: 30, returned: true },
        { id: "i2", name: "Delivery", price: 70, returned: false },
      ],
      returns: [
        {
          id: "r1042",
          saleNumber: 1042,
          sellerName: "Ana",
          canCancel: true,
          fee: 5,
          refunded: 25,
          items: ["Installation"],
        },
      ],
    });
    expect(filters).toContainEqual(["sales", "order", "position", { referencedTable: "sale_items" }]);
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
    expect(await recordSale({ organizationId, items, sellerId: id })).toEqual({ number: 1042 });
    expect(rpc).toHaveBeenCalledWith("record_sale", {
      organization_id: organizationId,
      items: [{ product_id: id, price: 10.5 }],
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

  it("returns products, with the money given back", async () => {
    const lines = [{ saleItemId: id }];
    expect(await returnSale({ organizationId, saleId: id, amount: 0, items: lines })).toEqual({});
    expect(rpc).toHaveBeenCalledWith("return_sale", {
      organization_id: organizationId,
      sale_id: id,
      amount: 0,
      items: [{ sale_item_id: id }],
    });
  });

  it("asks to choose products, and not to add them, in a return", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "SG027" } });
    const returned = await returnSale({ organizationId, saleId: id, amount: 0, items: [] });
    expect(inEnglish(returned.error)).toEqual({
      errors: { items: ["Choose at least one product."] },
    });
    const recorded = await recordSale({ organizationId, items: [] });
    expect(inEnglish(recorded.error)).toEqual({
      errors: { items: ["Add from 1 to 50 products."] },
    });
  });

  it("translates the errors of the database", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const refused = {
      error: { message: { sentence: "You no longer have permission to do this." } },
    };
    expect(await recordSale({ organizationId, items })).toEqual(refused);
    expect(await cancelSale({ organizationId, saleId: id })).toEqual(refused);
    expect(await returnSale({ organizationId, saleId: id, amount: 5 })).toEqual(refused);
    expect(await cancelReturn({ organizationId, returnId: id })).toEqual(refused);
  });

  it.each([
    ["recordSale", "record_sales", () => recordSale({ organizationId, items })],
    ["cancelSale", "cancel_sales", () => cancelSale({ organizationId, saleId: id })],
    ["returnSale", "return_sales", () => returnSale({ organizationId, saleId: id, amount: 5 })],
    ["cancelReturn", "return_sales", () => cancelReturn({ organizationId, returnId: id })],
  ] as const)("%s without %s does not call the database", async (_, permission, call) => {
    signInAs("seller", ALL_PERMISSIONS.filter((other) => other !== permission));
    const refused = await call();
    expect(inEnglish(refused.error)).toEqual({
      message: "You no longer have permission to do this.",
    });
    expect(createClient).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();

    signInAs("seller", [permission]);
    expect((await call()).error).toBeUndefined();
    expect(rpc).toHaveBeenCalledOnce();
  });
});

it.each([
  ["getSales", () => getSales(organizationId, firstPage)],
  ["getSale", () => getSale(organizationId, 1)],
  ["findSale", () => findSale({ organizationId, number: 1 })],
  ["recordSale", () => recordSale({ organizationId, items })],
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
    ["SG031", "The total goes up to 9999999999.99."],
    ["SG032", "This page is out of date. Reload it and try again."],
  ])("translates %s", (code, message) => {
    expect(inEnglish(salesError({ code }))).toEqual({ message });
  });

  it.each([
    [{ code: "SG027" }, { items: ["Add from 1 to 50 products."] }],
    [
      { code: "SG028", details: "1", hint: "product_id" },
      { "items[1].productId": ["Check this value."] },
    ],
    [
      { code: "SG028", details: "0", hint: "sale_item_id" },
      { "items[0].saleItemId": ["Check this value."] },
    ],
    [{ code: "SG028", details: "0", hint: "price" }, { "items[0].price": ["Check this value."] }],
    [
      { code: "SG029", details: "0,2" },
      {
        "items[0].productId": ["This product was not found."],
        "items[2].productId": ["This product was not found."],
      },
    ],
    [{ code: "SG030", details: "1" }, { "items[1].productId": ["This product was archived."] }],
    [{ code: "SG033", details: "1" }, { "items[1].saleItemId": ["This was already returned."] }],
    [{ code: "SG034" }, { amount: ["The refund is higher than the value of these products."] }],
    [
      { code: "SG041", details: "1,2" },
      {
        "items[1].productId": ["This product is already in the sale."],
        "items[2].productId": ["This product is already in the sale."],
      },
    ],
  ])("puts %j on its field", (error, errors) => {
    expect(inEnglish(salesError(error))).toEqual({ errors });
  });

  it("rethrows errors it does not know", () => {
    expect(() => salesError({ code: "XX000" })).toThrow();
  });
});
