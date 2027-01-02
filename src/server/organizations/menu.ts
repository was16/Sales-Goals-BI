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
    isVisible: ({ permissions }) =>
      DASHBOARD_PERMISSIONS.some((permission) => permissions.includes(permission)),
  },
  { section: "sales", isVisible: () => true },
  { section: "audit", isVisible: ({ role }) => canManage(role) },
  {
    section: "settings",
    // Where the redirect of /settings leads, without the extra trip.
    page: "/company",
    isVisible: ({ role }) => canManage(role),
  },
] as const satisfies {
  section: string;
  /** The page that the link opens, when it is not the address of the section. */
  page?: string;
  isVisible: (organization: Organization) => boolean;
}[];

export type MenuLink = {
  section: (typeof SECTIONS)[number]["section"];
  href: string;
  /** Every page under this address marks the link. */
  base: string;
};

/** The links that the user sees. They only present: each page checks the access again. */
export function menuLinks(organization: Organization): MenuLink[] {
  return SECTIONS.filter(({ isVisible }) => isVisible(organization)).map((link) => {
    const { section } = link;
    const base = `${organizationHome(organization.id)}/${section}`;
    return { section, href: "page" in link ? base + link.page : base, base };
  });
}
