"use client";

import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTexts } from "@/components/language";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { organizationHome } from "@/lib/paths";
import { organizationTexts } from "@/texts/organization";

type Organization = { id: string; name: string };

export function OrganizationSwitcher({
  organization,
  organizations,
  onNavigate,
}: {
  organization: Organization;
  organizations: Organization[];
  onNavigate?: () => void;
}) {
  const t = useTexts(organizationTexts);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t.currentOrganization(organization.name)}
        title={organization.name}
        className="flex h-10 w-full items-center gap-2 rounded-md border border-border-strong bg-background px-2.5 text-left text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:bg-muted"
      >
        <Building2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{organization.name}</span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
        {organizations.map(({ id, name }) => {
          const isCurrent = id === organization.id;
          return (
            <DropdownMenuItem key={id} asChild>
              <Link
                href={organizationHome(id)}
                onNavigate={onNavigate}
                aria-current={isCurrent ? "true" : undefined}
                title={name}
              >
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {isCurrent && <Check aria-hidden className="text-link" />}
              </Link>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding" onNavigate={onNavigate}>
            <Plus aria-hidden />
            {t.newOrganization}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
