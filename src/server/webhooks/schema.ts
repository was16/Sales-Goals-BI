import { z } from "zod";
import { CURRENCIES } from "@/lib/money";
import { amountSchema } from "@/server/amount";

export const EXTERNAL_ID_MESSAGE =
  "Send a text from 1 to 100 characters, without control characters.";
export const AMOUNT_MESSAGE =
  "Send a number like 1499.90, greater than zero, with up to two decimals, up to 9999999999.99.";
const SELLER_CODE_MESSAGE = "Send the code of the seller, from the Integrations page.";
const CURRENCY_MESSAGE = "Send USD, BRL or EUR.";

/**
 * Text that Postgres can always read. It refuses some control characters and lone surrogates
 * before record_webhook_sale can check the token, and writes the arguments to its log.
 */
function identifierSchema(message: string) {
  return z
    .string(message)
    .trim()
    .refine((value) => {
      // Characters, as Postgres counts them. The length of a string counts UTF-16 units.
      const { length } = [...value];
      return length >= 1 && length <= 100 && !/[\p{Cc}\p{Cs}]/u.test(value);
    }, message);
}

/** The payload of the webhook. Its fields have the names of the arguments of record_webhook_sale. */
export const webhookSaleSchema = z.strictObject({
  external_id: identifierSchema(EXTERNAL_ID_MESSAGE),
  seller_code: identifierSchema(SELLER_CODE_MESSAGE),
  amount: z
    .number(AMOUNT_MESSAGE)
    .refine((amount) => amountSchema.safeParse(String(amount)).success, AMOUNT_MESSAGE),
  currency: z.enum(CURRENCIES, CURRENCY_MESSAGE),
});

/** Messages by field name. */
export type FieldErrors = Record<string, string[]>;

/** The problems of a payload by field, or undefined if it is not an object. */
export function payloadErrors(error: z.ZodError): FieldErrors | undefined {
  const problems = error.issues.flatMap((issue): [string, string[]][] => {
    // Zod reports unknown fields without a path.
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) => [key, ["Unknown field."]]);
    }
    return issue.path.length > 0 ? [[String(issue.path[0]), [issue.message]]] : [];
  });
  return problems.length > 0 ? Object.fromEntries(problems) : undefined;
}
