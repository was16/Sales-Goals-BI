import { expect, it, vi } from "vitest";

vi.mock("@/server/auth/service");
vi.mock("@/server/supabase/server");

import { ALL_PERMISSIONS, DASHBOARD_PERMISSIONS, type Permission } from "@/lib/permissions";
import { menuLinks } from "@/server/organizations/menu";

function sections(role: "owner" | "manager" | "seller", permissions: Permission[]) {
  return menuLinks({ id: "1", role, permissions }).map(({ section }) => section);
}

it("gives the owner every link, in order", () => {
  expect(menuLinks({ id: "1", role: "owner", permissions: ALL_PERMISSIONS })).toEqual([
    {
      section: "dashboard",
      href: "/org/1/dashboard",
      base: "/org/1/dashboard",
    },
    { section: "sales", href: "/org/1/sales", base: "/org/1/sales" },
    { section: "audit", href: "/org/1/audit", base: "/org/1/audit" },
    {
      section: "settings",
      href: "/org/1/settings/company",
      base: "/org/1/settings",
    },
  ]);
});

it("gives the manager every link", () => {
  expect(sections("manager", ALL_PERMISSIONS)).toEqual([
    "dashboard",
    "sales",
    "audit",
    "settings",
  ]);
});

it("gives a seller without permissions only Sales", () => {
  expect(sections("seller", [])).toEqual(["sales"]);
});

it.each(ALL_PERMISSIONS)("gives a seller with only %s the matching links", (permission) => {
  const parts: readonly Permission[] = DASHBOARD_PERMISSIONS;
  expect(sections("seller", [permission])).toEqual(
    parts.includes(permission) ? ["dashboard", "sales"] : ["sales"],
  );
});

it("never gives a seller the links of owners and managers", () => {
  expect(sections("seller", ALL_PERMISSIONS)).toEqual(["dashboard", "sales"]);
});
