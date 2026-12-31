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
  getSettings,
  listMembers,
  listMyOrganizations,
  listSellers,
  requireAnyPermission,
  requirePermission,
  settingsError,
} from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const memberships = vi.fn();
const goals = vi.fn();
const sales = vi.fn();
const products = vi.fn();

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
  const tables: Record<string, () => unknown> = { memberships, goals, sales, products };
  vi.mocked(createClient).mockResolvedValue({
    rpc: vi.fn().mockResolvedValue({ data: "UTC", error: null }),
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

  it("gives a seller only the granted ones", async () => {
    signInAs("seller", ["view_goals"]);
    expect((await listMyOrganizations())[0].permissions).toEqual(["view_goals"]);
  });
});

describe("requirePermission", () => {
  it("returns the organization with the permission", async () => {
    signInAs("seller", ["view_goals"]);
    expect(await requirePermission(organizationId, "view_goals")).toMatchObject({ id: organizationId });
  });

  it("gives the 404 page without it, and to non-members", async () => {
    signInAs("seller", ["view_goals"]);
    await expect(requirePermission(organizationId, "view_members")).rejects.toThrow("404");
    const other = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
    await expect(requirePermission(other, "view_goals")).rejects.toThrow("404");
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
    signInAs("seller", ["view_goals"]);
    await expect(requireAnyPermission(organizationId, needed)).rejects.toThrow("404");
    memberships.mockReturnValue([]);
    await expect(requireAnyPermission(organizationId, needed)).rejects.toThrow("404");
  });
});

describe("lists of people", () => {
  it("listMembers needs the permission to view members", async () => {
    signInAs("seller", ["view_goals"]);
    await expect(listMembers(organizationId)).rejects.toThrow("404");
    signInAs("seller", ["view_members"]);
    await expect(listMembers(organizationId)).resolves.toBeDefined();
  });

  it("listSellers only needs a membership", async () => {
    signInAs("seller");
    await expect(listSellers(organizationId)).resolves.toBeDefined();
    memberships.mockReturnValue([]);
    await expect(listSellers(organizationId)).rejects.toThrow("404");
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
    ["SG006", "The currency cannot change once there are goals or sales."],
    ["SG007", "Choose a time zone from the list."],
  ])("translates %s", (code, message) => {
    expect(settingsError({ code })).toBe(message);
  });

  it("rethrows errors it does not know", () => {
    expect(() => settingsError({ code: "42501" })).toThrow();
  });
});
