import { z } from "zod";
import { isMonth } from "@/lib/month";
import { amountSchema } from "@/server/amount";
import { organizationIdSchema } from "@/server/organizations/schema";

const goalTargetSchema = z.object({
  organizationId: organizationIdSchema,
  month: z.string().refine(isMonth, "Choose a valid month."),
  // The form sends an empty value for the company goal.
  sellerId: z.literal("").transform(() => null).or(z.uuid()),
});

// Each button of the form sends its own intent.
export const goalFormSchema = z.discriminatedUnion("intent", [
  goalTargetSchema.extend({ intent: z.literal("save"), amount: amountSchema }),
  goalTargetSchema.extend({ intent: z.literal("remove") }),
]);
