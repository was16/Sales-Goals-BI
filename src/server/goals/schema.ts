import { z } from "zod";
import { isMonth } from "@/lib/month";
import { organizationIdSchema } from "@/server/organizations/schema";

export const AMOUNT_MESSAGE = "Enter an amount like 50000.00, without commas.";
const MAX_MESSAGE = "Enter an amount up to 9999999999.99.";

export const amountSchema = z
  .string()
  .trim()
  // The format comes first, so that an amount with commas gets the format message.
  .regex(/^\d+(\.\d{1,2})?$/, AMOUNT_MESSAGE)
  // Longer text cannot be a valid amount, and could overflow to Infinity.
  .max(13, MAX_MESSAGE)
  .transform(Number)
  .pipe(
    z
      .number()
      .positive("Enter an amount greater than zero.")
      .max(9_999_999_999.99, MAX_MESSAGE),
  );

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
