"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function OrganizationNav({
  organizationId,
  showDashboard,
  showGoals,
  showMembers,
  showSettings,
  showAudit,
  showIntegrations,
}: {
  organizationId: string;
  showDashboard: boolean;
  showGoals: boolean;
  showMembers: boolean;
  showSettings: boolean;
  showAudit: boolean;
  showIntegrations: boolean;
}) {
  const pathname = usePathname();
  const links = [
    ...(showDashboard ? [{ label: "Dashboard", href: `/org/${organizationId}/dashboard` }] : []),
    { label: "Sales", href: `/org/${organizationId}/sales` },
    ...(showGoals ? [{ label: "Goals", href: `/org/${organizationId}/goals` }] : []),
    ...(showMembers ? [{ label: "Members", href: `/org/${organizationId}/members` }] : []),
    ...(showSettings ? [{ label: "Settings", href: `/org/${organizationId}/settings` }] : []),
    ...(showAudit ? [{ label: "Audit", href: `/org/${organizationId}/audit` }] : []),
    ...(showIntegrations
      ? [{ label: "Integrations", href: `/org/${organizationId}/integrations` }]
      : []),
  ];

  return (
    <nav aria-label="Organization" className="mx-auto flex w-full max-w-4xl flex-wrap gap-x-4 gap-y-1 px-4">
      {links.map(({ label, href }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="border-b-2 border-transparent pb-2 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
