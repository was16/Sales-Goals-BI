import { DASHBOARD_PERMISSIONS, type Permission } from "@/lib/permissions";

/** Opens the landing page of the user in that organization. */
export function organizationHome(organizationId: string) {
  return `/org/${organizationId}`;
}

/** The dashboard, or Sales, which every member can see, without permission for any part of it. */
export function landingPage(organizationId: string, permissions: readonly Permission[]) {
  const seesDashboard = DASHBOARD_PERMISSIONS.some((permission) => permissions.includes(permission));
  return `${organizationHome(organizationId)}/${seesDashboard ? "dashboard" : "sales"}`;
}

/** Whether the page is the one of the link, or one inside it, such as one sale in Sales. */
export function isInSection(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
