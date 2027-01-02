import { z } from "zod";
import { parseGoal } from "@/lib/goal-shares";
import { isMonth } from "@/lib/month";
import { say } from "@/lib/say";
import { organizationIdSchema } from "@/server/organizations/schema";

const LIST_MESSAGE = say(
  "Something is wrong with the list of goals. Reload the page and try again.",
);

/** An amount as typed, in cents. Null for no goal. */
const goalSchema = z.string(LIST_MESSAGE).transform((text, context) => {
  const { cents, error } = parseGoal(text);
  if (error === undefined) return cents;
  context.addIssue({ code: "custom", message: error.sentence });
  return z.NEVER;
});

const lineSchema = z.object(
  {
    /** Null for the company goal. */
    sellerId: z.uuid(LIST_MESSAGE).toLowerCase().nullable(),
    /** What was saved when the editing started. */
    before: goalSchema,
    after: goalSchema,
  },
  LIST_MESSAGE,
);

export const saveGoalsFormSchema = z.object({
  organizationId: organizationIdSchema,
  month: z.string().refine(isMonth, say("Choose a valid month.")),
  // The form sends every line of the month in one field, as JSON.
  goals: z
    .string(LIST_MESSAGE)
    .transform((text, context): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        context.addIssue({ code: "custom", message: LIST_MESSAGE });
        return z.NEVER;
      }
    })
    .pipe(z.array(lineSchema, LIST_MESSAGE).max(1000, LIST_MESSAGE))
    .refine(
      (lines) => new Set(lines.map(({ sellerId }) => sellerId)).size === lines.length,
      LIST_MESSAGE,
    ),
});
