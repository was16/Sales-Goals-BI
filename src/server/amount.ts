import { z } from "zod";

export const AMOUNT_MESSAGE = "Enter an amount like 50000.00, without commas.";
export const POSITIVE_MESSAGE = "Enter an amount greater than zero.";
const MAX_MESSAGE = "Enter an amount up to 9999999999.99.";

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
