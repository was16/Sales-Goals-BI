import Link from "next/link";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { DASHBOARD_PERMISSIONS } from "@/lib/permissions";
import { canManage, listMyOrganizations, requireOrganization } from "@/server/organizations/service";
import { OrganizationNav } from "./organization-nav";
import { OrganizationSwitcher } from "./organization-switcher";

export default async function OrganizationLayout({ children, params }: LayoutProps<"/org/[orgId]">) {
  const { orgId } = await params;
  const organization = await requireOrganization(orgId);
  const organizations = await listMyOrganizations();

  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 p-4">
          {organizations.length > 1 ? (
            <OrganizationSwitcher organizations={organizations} currentId={organization.id} />
          ) : (
            <span className="min-w-0 truncate font-medium">{organization.name}</span>
          )}
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/onboarding">New organization</Link>
            </Button>
            <SignOutButton />
          </div>
        </div>
        <OrganizationNav
          organizationId={organization.id}
          showDashboard={DASHBOARD_PERMISSIONS.some((permission) =>
            organization.permissions.includes(permission),
          )}
          showGoals={organization.permissions.includes("view_goals")}
          showMembers={organization.permissions.includes("view_members")}
          showSettings={canManage(organization.role)}
          showAudit={canManage(organization.role)}
          showIntegrations={organization.role === "owner"}
        />
      </header>
      <main className="mx-auto grid w-full max-w-4xl gap-6 p-4">{children}</main>
      <Suspense>
        <AttemptNotices />
      </Suspense>
    </>
  );
}
