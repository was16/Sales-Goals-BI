import { z } from "zod";
import { say } from "@/lib/say";
import { organizationIdSchema } from "@/server/organizations/schema";

export const createTokenSchema = z.object({
  organizationId: organizationIdSchema,
  label: z
    .string()
    .trim()
    .min(2, say("Use at least 2 characters."))
    .max(80, say("Use at most 80 characters.")),
});

export const revokeTokenSchema = z.object({
  organizationId: organizationIdSchema,
  tokenId: z.uuid(),
});
