import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { LanguageProvider } from "@/components/language";
import { getLanguage } from "@/server/language";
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
    <LanguageProvider language={await getLanguage()} setsPage>
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="sticky top-0 hidden h-dvh w-58 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
          <Menu {...menu} />
        </aside>
        <MenuBar {...menu} />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* A page asks for more room with the attribute data-medium or data-wide. */}
          <main
            // Where the focus goes after the last notice is dismissed.
            tabIndex={-1}
            className="mx-auto grid w-full max-w-4xl gap-6 p-4 outline-none has-data-medium:max-w-[64rem] has-data-wide:max-w-[90rem] lg:p-8 xl:has-data-wide:gap-4 xl:has-data-wide:p-5"
          >
            {children}
          </main>
          <Suspense>
            <AttemptNotices />
          </Suspense>
        </div>
      </div>
    </LanguageProvider>
  );
}
