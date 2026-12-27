import "server-only";
import { notFound } from "next/navigation";
import { isMonth } from "@/lib/month";
import { DASHBOARD_PERMISSIONS } from "@/lib/permissions";
import { requireAnyPermission } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { dashboardSchema, directionSchema, orderSchema } from "./schema";
import { buildDashboard } from "./view";

/**
 * The requested month, or the current one if it is missing, invalid or in the future.
 * Only has the parts that the user can see.
 */
export async function getDashboard(
  organizationId: string,
  requested: { month: unknown; order: unknown; direction: unknown },
) {
  await requireAnyPermission(organizationId, DASHBOARD_PERMISSIONS);
  const order = orderSchema.parse(requested.order);
  const direction = directionSchema.parse(requested.direction);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard", {
    organization_id: organizationId,
    // The database replaces a future month, because only it knows the current one.
    month: isMonth(requested.month) ? `${requested.month}-01` : undefined,
  });
  // The permissions were removed after the check above.
  if (error?.code === "42501") notFound();
  if (error) throw error;

  return { ...buildDashboard(dashboardSchema.parse(data), order, direction), order, direction };
}
