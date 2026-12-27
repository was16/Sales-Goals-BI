import { expect, it } from "vitest";
import { landingPage, organizationHome } from "@/lib/paths";
import { DASHBOARD_PERMISSIONS } from "@/lib/permissions";

it("opens an organization on its own page, which chooses the landing page", () => {
  expect(organizationHome("1")).toBe("/org/1");
});

it.each(DASHBOARD_PERMISSIONS)("lands on the dashboard with %s", (permission) => {
  expect(landingPage("1", ["record_sales", permission])).toBe("/org/1/dashboard");
});

it("lands on Sales without any part of the dashboard", () => {
  expect(landingPage("1", ["record_sales", "view_goals", "view_members"])).toBe("/org/1/sales");
});
