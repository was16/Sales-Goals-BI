import { expect, it } from "vitest";
import { isInSection, landingPage, organizationHome } from "@/lib/paths";
import { DASHBOARD_PERMISSIONS } from "@/lib/permissions";

it("opens an organization on its own page, which chooses the landing page", () => {
  expect(organizationHome("1")).toBe("/org/1");
});

it.each(DASHBOARD_PERMISSIONS)("lands on the dashboard with %s", (permission) => {
  expect(landingPage("1", ["record_sales", permission])).toBe("/org/1/dashboard");
});

it("lands on Sales without any part of the dashboard", () => {
  expect(landingPage("1", ["record_sales", "cancel_sales", "return_sales"])).toBe("/org/1/sales");
});

it.each([
  ["the page itself", "/org/1/sales", true],
  ["a page inside it", "/org/1/sales/312", true],
  ["another section", "/org/1/audit", false],
  ["a name that only starts the same", "/org/1/sales-old", false],
])("isInSection of %s", (_, pathname, isInside) => {
  expect(isInSection(pathname, "/org/1/sales")).toBe(isInside);
});
