import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(80, "Use at most 80 characters.");

export const organizationIdSchema = z.uuid();
export const displayNameSchema = nameSchema;

export const createOrganizationSchema = z.object({
  name: nameSchema,
  displayName: displayNameSchema,
});
