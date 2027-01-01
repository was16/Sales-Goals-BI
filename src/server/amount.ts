import { z } from "zod";
import { AMOUNT_MESSAGE, MAX_MESSAGE, POSITIVE_MESSAGE } from "@/lib/amount";

export { AMOUNT_MESSAGE, MAX_MESSAGE, POSITIVE_MESSAGE };

/** An amount that can be zero, such as the money given back in a return. */
export const refundSchema = z
  .string()
  .trim()
  // The format comes first, so that an amount with commas gets the format message.
  .regex(/^\d+(\.\d{1,2})?$/, AMOUNT_MESSAGE)
  // Longer text cannot be a valid amount, and could overflow to Infinity.
  .max(13, MAX_MESSAGE)
  .transform(Number)
  .pipe(z.number().max(9_999_999_999.99, MAX_MESSAGE));

export const amountSchema = refundSchema.pipe(z.number().positive(POSITIVE_MESSAGE));
