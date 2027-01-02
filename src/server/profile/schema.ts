import { z } from "zod";
import { LANGUAGES } from "@/lib/language";
import { say } from "@/lib/say";
import { displayNameSchema, organizationIdSchema } from "@/server/organizations/schema";

export const saveProfileSchema = z.object({
  organizationId: organizationIdSchema,
  name: displayNameSchema,
  /** The name that the form had before somebody typed: the one of the page, or the last one saved. */
  shownName: z.string(),
  language: z.enum(LANGUAGES, say("Choose a language.")),
});
