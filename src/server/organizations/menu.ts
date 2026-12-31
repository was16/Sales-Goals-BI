import "server-only";
import { organizationHome } from "@/lib/paths";
import { DASHBOARD_PERMISSIONS } from "@/lib/permissions";
import { canManage, type listMyOrganizations } from "./service";

type Organization = Pick<
  Awaited<ReturnType<typeof listMyOrganizations>>[number],
  "id" | "role" | "permissions"
>;

const SECTIONS = [
  {
    section: "dashboard",
    label: "Dashboard",
    isVisible: ({ permissions }) =>
      DASHBOARD_PERMISSIONS.some((permission) => permissions.includes(permission)),
  },
  { section: "sales", label: "Sales", isVisible: () => true },
  {
    section: "goals",
    label: "Goals",
    isVisible: ({ permissions }) => permissions.includes("view_goals"),
  },
  {
    section: "members",
    label: "Members",
    isVisible: ({ permissions }) => permissions.includes("view_members"),
  },
  { section: "integrations", label: "Integrations", isVisible: ({ role }) => role === "owner" },
  { section: "audit", label: "Audit", isVisible: ({ role }) => canManage(role) },
  { section: "settings", label: "Settings", isVisible: ({ role }) => canManage(role) },
] as const satisfies {
  section: string;
  label: string;
  isVisible: (organization: Organization) => boolean;
}[];

export type MenuLink = {
  section: (typeof SECTIONS)[number]["section"];
  label: string;
  href: string;
};

/** The links that the user sees. They only present: each page checks the access again. */
export function menuLinks(organization: Organization): MenuLink[] {
  return SECTIONS.filter(({ isVisible }) => isVisible(organization)).map(({ section, label }) => ({
    section,
    label,
    href: `${organizationHome(organization.id)}/${section}`,
  }));
}
