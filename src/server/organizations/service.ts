import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { z } from "zod";
import { ALL_PERMISSIONS, type Permission } from "@/lib/permissions";
import { requireUser } from "@/server/auth/service";
import { createClient } from "@/server/supabase/server";
import type { Database } from "@/types/database";
import {
  organizationIdSchema,
  TIME_ZONE_MESSAGE,
  type createOrganizationSchema,
  type setCurrencySchema,
  type setTimeZoneSchema,
} from "./schema";

type Role = Database["public"]["Enums"]["member_role"];

/** The user's organizations with their name, role and permissions in each, oldest membership first. */
export const listMyOrganizations = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("role, display_name, organizations(id, name, currency), seller_permissions(permission)")
    .eq("user_id", user.id)
    .order("created_at");
  if (error) throw error;
  return data.map(({ role, display_name, organizations, seller_permissions }) => ({
    ...organizations,
    role,
    displayName: display_name,
    permissions: canManage(role)
      ? ALL_PERMISSIONS
      : seller_permissions.map(({ permission }) => permission),
  }));
});

/**
 * The organization, with the user's role in it. Renders the 404 page for non-members too,
 * so that nobody can find out which organizations exist.
 */
export async function requireOrganization(organizationId: string) {
  if (!organizationIdSchema.safeParse(organizationId).success) notFound();
  const organizations = await listMyOrganizations();
  return organizations.find(({ id }) => id === organizationId) ?? notFound();
}

/** Whether the role can change goals and settings. */
export function canManage(role: Role) {
  return role === "owner" || role === "manager";
}

/** Like requireOrganization, but sellers get the 404 page as well. */
export async function requireManager(organizationId: string) {
  const organization = await requireOrganization(organizationId);
  return canManage(organization.role) ? organization : notFound();
}

/** Like requireOrganization, but managers and sellers get the 404 page as well. */
export async function requireOwner(organizationId: string) {
  const organization = await requireOrganization(organizationId);
  return organization.role === "owner" ? organization : notFound();
}

/** Like requireOrganization, but sellers without the permission get the 404 page as well. */
export async function requirePermission(organizationId: string, permission: Permission) {
  const organization = await requireOrganization(organizationId);
  return organization.permissions.includes(permission) ? organization : notFound();
}

/** Like requirePermission, but one of the permissions is enough. */
export async function requireAnyPermission(
  organizationId: string,
  permissions: readonly Permission[],
) {
  const organization = await requireOrganization(organizationId);
  return permissions.some((permission) => organization.permissions.includes(permission))
    ? organization
    : notFound();
}

/** Translates the error codes about settings; rethrows anything else. */
export function settingsError(error: { code: string }) {
  switch (error.code) {
    case "SG006":
      return "The currency cannot change once there are goals or sales.";
    case "SG007":
      return TIME_ZONE_MESSAGE;
    default:
      throw error;
  }
}

export async function createOrganization(
  input: z.infer<typeof createOrganizationSchema>,
): Promise<{ organizationId: string; error?: never } | { error: string }> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", {
    name: input.name,
    display_name: input.displayName,
    currency: input.currency,
    time_zone: input.timeZone,
  });
  return error ? { error: settingsError(error) } : { organizationId: data };
}

export async function getSettings(organizationId: string) {
  const { currency } = await requireManager(organizationId);
  const supabase = await createClient();
  const [timeZone, goals, sales, products] = await Promise.all([
    supabase.rpc("get_time_zone", { organization_id: organizationId }),
    supabase.from("goals").select("id").eq("organization_id", organizationId).limit(1),
    supabase.from("sales").select("id").eq("organization_id", organizationId).limit(1),
    supabase.from("products").select("id").eq("organization_id", organizationId).limit(1),
  ]);
  if (timeZone.error) throw timeZone.error;
  if (goals.error) throw goals.error;
  if (sales.error) throw sales.error;
  if (products.error) throw products.error;

  return {
    currency,
    timeZone: timeZone.data,
    // Only for display: set_currency enforces the rule.
    currencyLocked: goals.data.length > 0 || sales.data.length > 0,
    hasProducts: products.data.length > 0,
  };
}

export async function setCurrency({
  organizationId,
  currency,
}: z.infer<typeof setCurrencySchema>): Promise<{ error?: string }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_currency", {
    organization_id: organizationId,
    currency,
  });
  return error ? { error: settingsError(error) } : {};
}

export async function setTimeZone({
  organizationId,
  timeZone,
}: z.infer<typeof setTimeZoneSchema>): Promise<{ error?: string }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_time_zone", {
    organization_id: organizationId,
    time_zone: timeZone,
  });
  return error ? { error: settingsError(error) } : {};
}

export async function listMembers(organizationId: string) {
  await requirePermission(organizationId, "view_members");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, display_name, role")
    .eq("organization_id", organizationId)
    .order("role", { ascending: false })
    .order("display_name");
  if (error) throw error;
  return data;
}

/** The sellers that the user can see. */
export async function listSellers(organizationId: string) {
  await requireOrganization(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, display_name")
    .eq("organization_id", organizationId)
    .eq("role", "seller")
    .order("display_name");
  if (error) throw error;
  return data;
}
