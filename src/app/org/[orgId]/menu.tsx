"use client";

import { LayoutDashboard, Receipt, ScrollText, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { useTexts } from "@/components/language";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeControl } from "@/components/theme";
import { initials } from "@/lib/initials";
import { isInSection } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { MenuLink } from "@/server/organizations/menu";
import { organizationTexts } from "@/texts/organization";
import { OrganizationSwitcher } from "./organization-switcher";

export type MenuProps = {
  organization: { id: string; name: string };
  /** All the organizations of the person, with the current one. */
  organizations: { id: string; name: string }[];
  links: MenuLink[];
  /** The person, as this organization knows them. */
  person: { name: string; role: "owner" | "manager" | "seller" };
};

const ICONS: Record<MenuLink["section"], LucideIcon> = {
  dashboard: LayoutDashboard,
  sales: Receipt,
  audit: ScrollText,
  settings: Settings,
};

export function Menu({
  organization,
  organizations,
  links,
  person,
  onNavigate,
}: MenuProps & {
  /** Called when a link opens another page. */
  onNavigate?: () => void;
}) {
  const t = useTexts(organizationTexts);
  const pathname = usePathname();
  const profileUrl = `/org/${organization.id}/profile`;

  return (
    <div className="flex min-h-full flex-col gap-4 px-3 py-4">
      <Brand className="px-2 py-1" />
      <OrganizationSwitcher
        organization={organization}
        organizations={organizations}
        onNavigate={onNavigate}
      />
      <nav aria-label={t.organization} className="grid gap-0.5">
        {links.map(({ section, href, base }) => {
          const Icon = ICONS[section];
          const isCurrent = isInSection(pathname, base);
          return (
            <Link
              key={section}
              href={href}
              onNavigate={onNavigate}
              aria-current={pathname === href ? "page" : isCurrent ? "true" : undefined}
              className={cn(
                "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2",
                isCurrent
                  ? "bg-tint text-link ring-1 ring-tint-border ring-inset"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              {t.sections[section]}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto grid gap-3">
        <ThemeControl />
        <div className="flex items-center gap-2.5">
          <Link
            href={profileUrl}
            onNavigate={onNavigate}
            aria-current={pathname === profileUrl ? "page" : undefined}
            aria-label={t.profileOf(person.name, t.roles[person.role])}
            title={person.name}
            className={cn(
              "-m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1 focus-visible:outline-2 focus-visible:outline-offset-2",
              pathname === profileUrl
                ? "bg-tint ring-1 ring-tint-border ring-inset"
                : "hover:bg-muted",
            )}
          >
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-link ring-1 ring-tint-border ring-inset"
            >
              {initials(person.name)}
            </span>
            <span className="min-w-0 flex-1 text-sm leading-tight">
              <span className="block truncate font-medium">{person.name}</span>
              <span className="block text-xs text-muted-foreground">{t.roles[person.role]}</span>
            </span>
          </Link>
          <SignOutButton iconOnly />
        </div>
      </div>
    </div>
  );
}
