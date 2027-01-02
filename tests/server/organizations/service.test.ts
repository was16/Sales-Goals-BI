import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/auth/service");
vi.mock("@/server/supabase/server");

import { ALL_PERMISSIONS } from "@/lib/permissions";
import { requireUser } from "@/server/auth/service";
import {
  getCompanyDetails,
  getSettings,
  listMembers,
  listMyOrganizations,
  listSellers,
  requireAnyPermission,
  requirePermission,
  setCompanyDetails,
  settingsError,
} from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const memberships = vi.fn();
const goals = vi.fn();
const sales = vi.fn();
const products = vi.fn();
const rpc = vi.fn();

function signInAs(role: "owner" | "manager" | "seller", permissions: string[] = []) {
  memberships.mockReturnValue([
    {
      role,
      display_name: "Ana Souza",
      organizations: { id: organizationId, name: "Aurora", currency: "BRL" },
      seller_permissions: permissions.map((permission) => ({ permission })),
    },
  ]);
}

/** A query that ignores its filters and resolves to the rows of the table. */
function query(rows: () => unknown) {
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (result: unknown) => void) => resolve({ data: rows(), error: null })
          : () => builder,
    },
  );
  return builder;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "u1" } as Awaited<ReturnType<typeof requireUser>>);
  goals.mockReturnValue([]);
  sales.mockReturnValue([]);
  products.mockReturnValue([]);
  rpc.mockResolvedValue({ data: "UTC", error: null });
  const tables: Record<string, () => unknown> = { memberships, goals, sales, products };
  vi.mocked(createClient).mockResolvedValue({
    rpc,
    from: (table: string) => query(tables[table]),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("listMyOrganizations", () => {
  it.each(["owner", "manager"] as const)("gives the %s every permission", async (role) => {
    signInAs(role);
    expect(await listMyOrganizations()).toEqual([
      {
        id: organizationId,
        name: "Aurora",
        currency: "BRL",
        role,
        displayName: "Ana Souza",
        permissions: ALL_PERMISSIONS,
      },
    ]);
  });

  it("gives the name of the person in each organization", async () => {
    memberships.mockReturnValue(
      ["Ana Souza", "Ana (Harbor)"].map((name, index) => ({
        role: "seller",
        display_name: name,
        organizations: { id: String(index), name: `Organization ${index}`, currency: "BRL" },
        seller_permissions: [],
      })),
    );
    expect(
      (await listMyOrganizations()).map(({ id, displayName }) => ({ id, displayName })),
    ).toEqual([
      { id: "0", displayName: "Ana Souza" },
      { id: "1", displayName: "Ana (Harbor)" },
    ]);
  });

  it("gives a seller only the granted ones, without the ones that ended", async () => {
    signInAs("seller", ["view_ranking", "view_goals", "view_members", "record_sales"]);
    expect((await listMyOrganizations())[0].permissions).toEqual(["record_sales", "view_ranking"]);
  });
});

describe("requirePermission", () => {
  it("returns the organization with the permission", async () => {
    signInAs("seller", ["record_sales"]);
    expect(await requirePermission(organizationId, "record_sales")).toMatchObject({ id: organizationId });
  });

  it("gives the 404 page without it, and to non-members", async () => {
    signInAs("seller", ["record_sales"]);
    await expect(requirePermission(organizationId, "cancel_sales")).rejects.toThrow("404");
    const other = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
    await expect(requirePermission(other, "record_sales")).rejects.toThrow("404");
  });
});

describe("requireAnyPermission", () => {
  const needed = ["view_ranking", "view_charts"] as const;

  it("returns the organization with one of them, and to a manager", async () => {
    signInAs("seller", ["view_charts"]);
    expect(await requireAnyPermission(organizationId, needed)).toMatchObject({ id: organizationId });
    signInAs("manager");
    expect(await requireAnyPermission(organizationId, needed)).toMatchObject({ id: organizationId });
  });

  it("gives the 404 page without any of them, and to non-members", async () => {
    signInAs("seller", ["record_sales"]);
    await expect(requireAnyPermission(organizationId, needed)).rejects.toThrow("404");
    memberships.mockReturnValue([]);
    await expect(requireAnyPermission(organizationId, needed)).rejects.toThrow("404");
  });
});

describe("lists of people", () => {
  it("listMembers is only for owners and managers", async () => {
    signInAs("seller", ALL_PERMISSIONS);
    await expect(listMembers(organizationId)).rejects.toThrow("404");
    signInAs("manager");
    await expect(listMembers(organizationId)).resolves.toBeDefined();
  });

  it("listSellers only needs a membership", async () => {
    signInAs("seller");
    await expect(listSellers(organizationId)).resolves.toBeDefined();
    memberships.mockReturnValue([]);
    await expect(listSellers(organizationId)).rejects.toThrow("404");
  });
});

describe("the details of the company", () => {
  const details = {
    name: "Aurora",
    legalName: null,
    taxId: "12.345",
    email: null,
    phone: null,
    website: null,
  };
  const row = {
    name: "Aurora",
    legal_name: null,
    tax_id: "12.345",
    email: null,
    phone: null,
    website: null,
  };

  it("are read by a manager, with null for the empty ones", async () => {
    signInAs("manager");
    const single = vi.fn().mockResolvedValue({ data: row, error: null });
    rpc.mockReturnValue({ single });
    expect(await getCompanyDetails(organizationId)).toEqual(details);
    expect(rpc).toHaveBeenCalledWith("get_company_details", { organization_id: organizationId });
  });

  it("are sent with an empty text for the ones to clear", async () => {
    signInAs("owner");
    expect(await setCompanyDetails({ organizationId, ...details })).toEqual({});
    expect(rpc).toHaveBeenCalledWith("set_company_details", {
      organization_id: organizationId,
      name: "Aurora",
      legal_name: "",
      tax_id: "12.345",
      email: "",
      phone: "",
      website: "",
    });
  });

  it("say when the database refuses them", async () => {
    signInAs("owner");
    rpc.mockResolvedValue({ data: null, error: { code: "SG043" } });
    const { error } = await setCompanyDetails({ organizationId, ...details });
    expect(inEnglish(error)).toEqual({ message: "Check the details and try again." });
  });

  it("are a 404 for a seller with every permission, without a request", async () => {
    signInAs("seller", ALL_PERMISSIONS);
    await expect(getCompanyDetails(organizationId)).rejects.toThrow("404");
    await expect(setCompanyDetails({ organizationId, ...details })).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("getSettings", () => {
  it.each([
    ["without goals and sales", [], [], false],
    ["with a goal", [{ id: "g" }], [], true],
    ["with a sale", [], [{ id: "s" }], true],
  ])("%s, currencyLocked is %4$s", async (_, goalRows, saleRows, currencyLocked) => {
    signInAs("manager");
    goals.mockReturnValue(goalRows);
    sales.mockReturnValue(saleRows);
    expect(await getSettings(organizationId)).toEqual({
      currency: "BRL",
      timeZone: "UTC",
      currencyLocked,
      hasProducts: false,
    });
  });

  it("tells when there are products, which do not lock the currency", async () => {
    signInAs("manager");
    products.mockReturnValue([{ id: "p" }]);
    expect(await getSettings(organizationId)).toMatchObject({
      currencyLocked: false,
      hasProducts: true,
    });
  });
});

describe("settingsError", () => {
  it.each([
    ["SG006", "currency", "The currency cannot change once there are goals or sales."],
    ["SG007", "timeZone", "Choose a time zone from the list."],
  ])("puts %s on its field", (code, field, message) => {
    expect(inEnglish(settingsError({ code }))).toEqual({ errors: { [field]: [message] } });
  });

  it.each([
    ["display_name", "displayName"],
    ["name", "name"],
  ])("puts SG045 on the field of %s", (details, field) => {
    expect(inEnglish(settingsError({ code: "SG045", details }))).toEqual({
      errors: { [field]: ["Use at least one visible character."] },
    });
  });

  it("translates SG043, which is about no field", () => {
    expect(inEnglish(settingsError({ code: "SG043" }))).toEqual({
      message: "Check the details and try again.",
    });
  });

  it("rethrows errors it does not know", () => {
    expect(() => settingsError({ code: "42501" })).toThrow();
  });
});
