"use client";

import { Building2, Goal, Package, Plug, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isInSection } from "@/lib/paths";
import { cn } from "@/lib/utils";

const TABS = [
  { page: "company", label: "Company", icon: Building2 },
  { page: "goals", label: "Goals", icon: Goal },
  { page: "products", label: "Products", icon: Package },
  { page: "members", label: "Members", icon: Users },
  { page: "integrations", label: "Integrations", icon: Plug },
];

const PARTS = [
  { page: "", label: "Company details" },
  { page: "/region", label: "Region" },
  { page: "/calendar", label: "Working calendar" },
];

/** Links, because each tab is a page. */
export function SettingsTabs({ organizationId }: { organizationId: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="flex flex-wrap gap-x-1 border-b">
      {TABS.map(({ page, label, icon: Icon }) => {
        const href = `/org/${organizationId}/settings/${page}`;
        const isCurrent = isInSection(pathname, href);
        return (
          <Link
            key={page}
            href={href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "-mb-px flex h-10 items-center gap-2 rounded-t-md border-b-2 px-3 text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2",
              isCurrent
                ? "border-primary text-link"
                : "border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The parts of the tab Company. */
export function CompanyMenu({ organizationId }: { organizationId: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Company" className="flex flex-wrap gap-1 self-start md:grid">
      {PARTS.map(({ page, label }) => {
        const href = `/org/${organizationId}/settings/company${page}`;
        const isCurrent = pathname === href;
        return (
          <Link
            key={page}
            href={href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "flex h-9 items-center rounded-md px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2",
              isCurrent
                ? "bg-tint text-link ring-1 ring-tint-border ring-inset"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
