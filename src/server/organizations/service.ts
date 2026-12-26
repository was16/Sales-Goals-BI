import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { z } from "zod";
import { requireUser } from "@/server/auth/service";
import { createClient } from "@/server/supabase/server";
import { organizationIdSchema, type createOrganizationSchema } from "./schema";

/** The user's organizations with their role in each, oldest membership first. */
export const listMyOrganizations = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("role, organizations(id, name)")
    .eq("user_id", user.id)
    .order("created_at");
  if (error) throw error;
  return data.map(({ role, organizations }) => ({ ...organizations, role }));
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

export async function createOrganization(input: z.infer<typeof createOrganizationSchema>) {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", {
    name: input.name,
    display_name: input.displayName,
  });
  if (error) throw error;
  return data;
}

export async function listMembers(organizationId: string) {
  await requireOrganization(organizationId);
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
