import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { permissionsFormSchema } from "./schema";

/** The seller's name and permissions. Renders the 404 page if there is no such seller. */
export async function getSellerPermissions(organizationId: string, sellerId: string) {
  await requireManager(organizationId);
  if (!z.uuid().safeParse(sellerId).success) notFound();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("display_name, seller_permissions(permission)")
    .eq("organization_id", organizationId)
    .eq("id", sellerId)
    .eq("role", "seller")
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();

  return {
    name: data.display_name,
    permissions: data.seller_permissions.map(({ permission }) => permission),
  };
}

export async function setSellerPermissions({
  organizationId,
  sellerId,
  permissions,
}: z.infer<typeof permissionsFormSchema>): Promise<{ error?: string }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_seller_permissions", {
    organization_id: organizationId,
    seller_id: sellerId,
    permissions,
  });
  if (error?.code === "SG004") return { error: "This person is not a seller in this organization." };
  if (error) throw error;
  return {};
}
