import "server-only";
import type { z } from "zod";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { currentPermissions, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { permissionsFormSchema } from "./schema";

/** Everyone, with a summary of what each person can do. */
export async function getMembers(organizationId: string) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, display_name, role, seller_permissions(permission)")
    .eq("organization_id", organizationId)
    .order("role", { ascending: false })
    .order("display_name");
  if (error) throw error;

  return data.map(({ id, display_name, role, seller_permissions }) => {
    const permissions = currentPermissions(seller_permissions);
    return {
      id,
      name: display_name,
      role,
      /** Only sellers have them. */
      permissions,
      access: {
        owner: "Everything",
        manager: "Everything, except invitations and the webhook",
        seller: `${permissions.length} of ${ALL_PERMISSIONS.length} permissions`,
      }[role],
    };
  });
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
