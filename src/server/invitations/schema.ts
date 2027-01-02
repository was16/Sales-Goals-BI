import { z } from "zod";
import { say } from "@/lib/say";
import { emailSchema } from "@/server/auth/schema";
import { displayNameSchema, organizationIdSchema } from "@/server/organizations/schema";

export const createInvitationSchema = z.object({
  organizationId: organizationIdSchema,
  email: emailSchema,
  // Owners cannot be invited: S1 has no way to demote or remove one.
  role: z.enum(["seller", "manager"], say("Choose a role.")),
});

export const revokeInvitationSchema = z.object({
  organizationId: organizationIdSchema,
  invitationId: z.uuid(),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(1),
  displayName: displayNameSchema,
});
