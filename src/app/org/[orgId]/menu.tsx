"use client";

import {
  Goal,
  LayoutDashboard,
  Plug,
  Receipt,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeControl } from "@/components/theme";
import { isInSection } from "@/lib/paths";
import { cn } from "@/lib/utils";
import type { MenuLink } from "@/server/organizations/menu";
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
  goals: Goal,
  members: Users,
  integrations: Plug,
  audit: ScrollText,
  settings: Settings,
};

const ROLES = { owner: "Owner", manager: "Manager", seller: "Seller" };

/** The first letters of the first and of the last name. */
function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return [words[0], ...words.slice(1).slice(-1)].map((word) => [...word][0]).join("").toUpperCase();
}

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
  const pathname = usePathname();

  return (
    <div className="flex min-h-full flex-col gap-4 px-3 py-4">
      <Brand className="px-2 py-1" />
      <OrganizationSwitcher
        organization={organization}
        organizations={organizations}
        onNavigate={onNavigate}
      />
      <nav aria-label="Organization" className="grid gap-0.5">
        {links.map(({ section, label, href }) => {
          const Icon = ICONS[section];
          const isCurrent = isInSection(pathname, href);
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
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto grid gap-3">
        <ThemeControl />
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-link ring-1 ring-tint-border ring-inset"
          >
            {initials(person.name)}
          </span>
          <div className="min-w-0 flex-1 text-sm leading-tight">
            <p className="truncate font-medium" title={person.name}>
              {person.name}
            </p>
            <p className="text-xs text-muted-foreground">{ROLES[person.role]}</p>
          </div>
          <SignOutButton iconOnly />
        </div>
      </div>
    </div>
  );
}
