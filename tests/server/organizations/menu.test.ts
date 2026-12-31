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
    { section: "dashboard", label: "Dashboard", href: "/org/1/dashboard" },
    { section: "sales", label: "Sales", href: "/org/1/sales" },
    { section: "goals", label: "Goals", href: "/org/1/goals" },
    { section: "members", label: "Members", href: "/org/1/members" },
    { section: "integrations", label: "Integrations", href: "/org/1/integrations" },
    { section: "audit", label: "Audit", href: "/org/1/audit" },
    { section: "settings", label: "Settings", href: "/org/1/settings" },
  ]);
});

it("gives the manager every link but Integrations", () => {
  expect(labels("manager", ALL_PERMISSIONS)).toEqual([
    "Dashboard",
    "Sales",
    "Goals",
    "Members",
    "Audit",
    "Settings",
  ]);
});

it("gives a seller without permissions only Sales", () => {
  expect(labels("seller", [])).toEqual(["Sales"]);
});

it.each<[Permission, string[]]>([
  ["view_goals", ["Sales", "Goals"]],
  ["view_members", ["Sales", "Members"]],
  ...DASHBOARD_PERMISSIONS.map((permission): [Permission, string[]] => [
    permission,
    ["Dashboard", "Sales"],
  ]),
])("gives a seller with %s the matching link", (permission, links) => {
  expect(labels("seller", [permission])).toEqual(links);
});

it("never gives a seller the links of owners and managers", () => {
  expect(labels("seller", ALL_PERMISSIONS)).toEqual(["Dashboard", "Sales", "Goals", "Members"]);
});
