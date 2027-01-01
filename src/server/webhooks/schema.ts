import { z } from "zod";
import { CURRENCIES } from "@/lib/money";
import { amountSchema } from "@/server/amount";
import { fieldName } from "@/server/field-name";

export const EXTERNAL_ID_MESSAGE =
  "Send a text from 1 to 100 characters, without control characters.";
export const ITEMS_MESSAGE = "Send a list from 1 to 50 items.";
export const PRODUCT_CODE_MESSAGE =
  "Send the code of the product, from the page of products in Settings.";
export const PRICE_MESSAGE =
  "Send a number like 1499.90, greater than zero, with up to two decimals, up to 9999999999.99.";
const SELLER_CODE_MESSAGE = "Send the code of the seller, from the Integrations tab of Settings.";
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

/**
 * The payload of the webhook. Its fields have the names of the arguments of record_webhook_sale and,
 * in each item, of the JSON that it reads.
 */
export const webhookSaleSchema = z.strictObject({
  external_id: identifierSchema(EXTERNAL_ID_MESSAGE),
  seller_code: identifierSchema(SELLER_CODE_MESSAGE),
  currency: z.enum(CURRENCIES, CURRENCY_MESSAGE),
  items: z
    .array(
      z.strictObject({
        product_code: z
          .string(PRODUCT_CODE_MESSAGE)
          .regex(/^[A-Za-z0-9._-]{1,40}$/, PRODUCT_CODE_MESSAGE),
        price: z
          .number(PRICE_MESSAGE)
          .refine((price) => amountSchema.safeParse(String(price)).success, PRICE_MESSAGE),
      }),
      ITEMS_MESSAGE,
    )
    .min(1, ITEMS_MESSAGE)
    .max(50, ITEMS_MESSAGE),
});

/** Messages by field name. For example, "currency" or "items[1].price", from 0. */
export type FieldErrors = Record<string, string[]>;

/** The problems of a payload by field, or undefined if it is not an object. */
export function payloadErrors(error: z.ZodError): FieldErrors | undefined {
  const problems = error.issues.flatMap((issue): [string, string[]][] => {
    // Zod reports unknown fields with the path of the object that has them.
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) => [fieldName([...issue.path, key]), ["Unknown field."]]);
    }
    return issue.path.length > 0 ? [[fieldName(issue.path), [issue.message]]] : [];
  });
  return problems.length > 0 ? Object.fromEntries(problems) : undefined;
}
