import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { menuLinks } from "@/server/organizations/menu";
import { listMyOrganizations, requireOrganization } from "@/server/organizations/service";
import { Menu, type MenuProps } from "./menu";
import { MenuBar } from "./menu-bar";

export default async function OrganizationLayout({ children, params }: LayoutProps<"/org/[orgId]">) {
  const { orgId } = await params;
  const organization = await requireOrganization(orgId);
  const organizations = await listMyOrganizations();
  const menu: MenuProps = {
    organization: { id: organization.id, name: organization.name },
    organizations: organizations.map(({ id, name }) => ({ id, name })),
    links: menuLinks(organization),
    person: { name: organization.displayName, role: organization.role },
  };

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-58 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
        <Menu {...menu} />
      </aside>
      <MenuBar {...menu} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto grid w-full max-w-4xl gap-6 p-4 lg:p-8">{children}</main>
        <Suspense>
          <AttemptNotices />
        </Suspense>
      </div>
    </div>
  );
}
