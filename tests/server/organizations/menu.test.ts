import { expect, it, vi } from "vitest";

vi.mock("@/server/auth/service");
vi.mock("@/server/supabase/server");

import { ALL_PERMISSIONS, DASHBOARD_PERMISSIONS, type Permission } from "@/lib/permissions";
import { menuLinks } from "@/server/organizations/menu";

function labels(role: "owner" | "manager" | "seller", permissions: Permission[]) {
  return menuLinks({ id: "1", role, permissions }).map(({ label }) => label);
}

it("gives the owner every link, in order", () => {
  expect(menuLinks({ id: "1", role: "owner", permissions: ALL_PERMISSIONS })).toEqual([
    {
      section: "dashboard",
      label: "Dashboard",
      href: "/org/1/dashboard",
      base: "/org/1/dashboard",
    },
    { section: "sales", label: "Sales", href: "/org/1/sales", base: "/org/1/sales" },
    { section: "audit", label: "Audit", href: "/org/1/audit", base: "/org/1/audit" },
    {
      section: "settings",
      label: "Settings",
      href: "/org/1/settings/company",
      base: "/org/1/settings",
    },
  ]);
});

it("gives the manager every link", () => {
  expect(labels("manager", ALL_PERMISSIONS)).toEqual([
    "Dashboard",
    "Sales",
    "Audit",
    "Settings",
  ]);
});

it("gives a seller without permissions only Sales", () => {
  expect(labels("seller", [])).toEqual(["Sales"]);
});

it.each(ALL_PERMISSIONS)("gives a seller with only %s the matching links", (permission) => {
  const parts: readonly Permission[] = DASHBOARD_PERMISSIONS;
  expect(labels("seller", [permission])).toEqual(
    parts.includes(permission) ? ["Dashboard", "Sales"] : ["Sales"],
  );
});

it("never gives a seller the links of owners and managers", () => {
  expect(labels("seller", ALL_PERMISSIONS)).toEqual(["Dashboard", "Sales"]);
});
