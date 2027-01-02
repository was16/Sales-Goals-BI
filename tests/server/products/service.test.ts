import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service");

import { requireManager, requirePermission } from "@/server/organizations/service";
import {
  archiveProduct,
  createProduct,
  getProductChoices,
  getProducts,
  productError,
  updateProduct,
} from "@/server/products/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const productId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const values = { organizationId, name: "Installation", price: 420, code: "INSTALL" };

let rows: unknown[];
let filters: [method: string, ...args: unknown[]][];
const rpc = vi.fn();

/** A query that records its filters and resolves to the rows. */
function query() {
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (result: unknown) => void) => resolve({ data: rows, error: null })
          : (...args: unknown[]) => {
              filters.push([method, ...args]);
              return builder;
            },
    },
  );
  return builder;
}

beforeEach(() => {
  vi.clearAllMocks();
  rows = [];
  filters = [];
  vi.mocked(requireManager).mockResolvedValue({ currency: "BRL" } as Awaited<
    ReturnType<typeof requireManager>
  >);
  rpc.mockResolvedValue({ data: null, error: null });
  vi.mocked(createClient).mockResolvedValue({ rpc, from: query } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
});

describe("getProducts", () => {
  it("has the active products first, each part by name", async () => {
    const row = (name: string, archived_at: string | null) => ({ id: name, name, code: name, price: 1, archived_at });
    rows = [row("A", "2026-12-01"), row("B", null), row("C", "2026-12-02"), row("D", null)];
    const { currency, products } = await getProducts(organizationId);
    expect(currency).toBe("BRL");
    expect(products.map(({ name, archived }) => [name, archived])).toEqual([
      ["B", false],
      ["D", false],
      ["A", true],
      ["C", true],
    ]);
    expect(products[0]).toEqual({ id: "B", name: "B", code: "B", price: 1, archived: false });
    expect(filters).toContainEqual(["eq", "organization_id", organizationId]);
    expect(filters).toContainEqual(["order", "name"]);
  });
});

describe("getProductChoices", () => {
  it("has every product by name, and tells which ones are archived", async () => {
    rows = [
      { id: "1", name: "Delivery", price: 45, archived_at: "2026-12-01" },
      { id: "2", name: "Installation", price: 420, archived_at: null },
    ];
    expect(await getProductChoices(organizationId)).toEqual([
      { id: "1", name: "Delivery", price: 45, archived: true },
      { id: "2", name: "Installation", price: 420, archived: false },
    ]);
    expect(requirePermission).toHaveBeenCalledWith(organizationId, "record_sales");
    expect(filters).toContainEqual(["eq", "organization_id", organizationId]);
    expect(filters).toContainEqual(["order", "name"]);
  });
});

describe("writes", () => {
  it("call the function of each action", async () => {
    expect(await createProduct({ ...values, code: undefined })).toEqual({});
    expect(await updateProduct({ ...values, productId })).toEqual({});
    expect(await archiveProduct({ organizationId, productId, archived: true })).toEqual({});
    const organization = { organization_id: organizationId };
    const product = { name: "Installation", price: 420 };
    expect(rpc.mock.calls).toEqual([
      ["create_product", { ...organization, ...product, code: undefined }],
      ["update_product", { ...organization, product_id: productId, ...product, code: "INSTALL" }],
      ["set_product_archived", { ...organization, product_id: productId, archived: true }],
    ]);
  });

  it("translate the errors of the database", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const refused = { message: "You no longer have permission to do this." };
    expect(inEnglish((await createProduct(values)).error)).toEqual(refused);
    expect(inEnglish((await updateProduct({ ...values, productId })).error)).toEqual(refused);
    const { error } = await archiveProduct({ organizationId, productId, archived: true });
    expect(inEnglish(error)).toEqual(refused);
  });
});

it.each([
  ["getProducts", requireManager, () => getProducts(organizationId)],
  ["getProductChoices", requirePermission, () => getProductChoices(organizationId)],
  ["createProduct", requireManager, () => createProduct(values)],
  ["updateProduct", requireManager, () => updateProduct({ ...values, productId })],
  ["archiveProduct", requireManager, () => archiveProduct({ organizationId, productId, archived: true })],
])("%s checks the access before anything else", async (_, check, call) => {
  vi.mocked(check).mockRejectedValue(new Error("404"));
  await expect(call()).rejects.toThrow("404");
  expect(createClient).not.toHaveBeenCalled();
});

describe("productError", () => {
  it.each([
    ["SG005", { price: ["Enter an amount like 50000.00, without commas."] }],
    ["SG035", { name: ["Another product has this name."] }],
    ["SG036", { code: ["Another product has this code."] }],
    ["SG039", { name: ["Use 1 to 80 characters."] }],
    ["SG040", { code: ["Use 1 to 40 letters, digits, dots, hyphens or underscores."] }],
  ])("puts %s on its field", (code, errors) => {
    expect(inEnglish(productError({ code }))).toEqual({ errors });
  });

  it.each([
    ["SG037", "An organization can have up to 1,000 products, archived ones included."],
    ["SG038", "This product was not found."],
  ])("translates %s", (code, message) => {
    expect(inEnglish(productError({ code }))).toEqual({ message });
  });

  it("rethrows errors it does not know", () => {
    expect(() => productError({ code: "XX000" })).toThrow();
  });
});
