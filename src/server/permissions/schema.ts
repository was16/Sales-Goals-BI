import { z } from "zod";
import { ALL_PERMISSIONS, type Permission } from "@/lib/permissions";
import { organizationIdSchema } from "@/server/organizations/schema";

// Browsers only send the checkboxes that are marked.
const checkbox = z.literal("on").optional();
const checkboxes = Object.fromEntries(
  ALL_PERMISSIONS.map((permission) => [permission, checkbox]),
) as Record<Permission, typeof checkbox>;

export const permissionsFormSchema = z
  .object({ organizationId: organizationIdSchema, sellerId: z.uuid(), ...checkboxes })
  .transform(({ organizationId, sellerId, ...marked }) => ({
    organizationId,
    sellerId,
    permissions: ALL_PERMISSIONS.filter((permission) => marked[permission]),
  }));
