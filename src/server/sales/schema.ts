import { z } from "zod";
import { isMonth } from "@/lib/month";
import { say } from "@/lib/say";
import { amountSchema, POSITIVE_MESSAGE, refundSchema } from "@/server/amount";
import { organizationIdSchema } from "@/server/organizations/schema";
import type { Message } from "@/texts/messages";

const NUMBER_MESSAGE = say("Enter a sale number like 1042.");
export const LINES_MESSAGE = say("Add from 1 to 50 products.");
export const REPEATED_MESSAGE = say("This product is already in the sale.");
export const RETURN_LINES_MESSAGE = say("Choose at least one product.");

export const saleNumberSchema = z
  .string(NUMBER_MESSAGE)
  .trim()
  .regex(/^#?\d{1,9}$/, NUMBER_MESSAGE)
  .transform((text) => Number(text.replace("#", "")));

/** The page of a list, from an address that anyone can edit. */
export const pageSchema = z
  .string()
  .regex(/^\d{1,5}$/)
  .transform(Number)
  .pipe(z.number().min(1))
  .catch(1);

const filterIdSchema = z.uuid().optional().catch(undefined);

/** What the list shows, from an address that anyone can edit. Anything invalid is ignored. */
export const listSchema = z.object({
  tab: z.enum(["sales", "returns"]).catch("sales"),
  month: z.string().refine(isMonth).optional().catch(undefined),
  seller: filterIdSchema,
  product: filterIdSchema,
  status: z.enum(["active", "canceled"]).optional().catch(undefined),
  page: pageSchema,
});

/** From 1 to 50 lines, which a form sends as JSON in one field, with the values as typed. */
function linesSchema<Line extends z.ZodType>(line: Line, message: Message) {
  return z
    .string(message)
    .transform((text, context): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        context.addIssue({ code: "custom", message });
        return z.NEVER;
      }
    })
    .pipe(z.array(line, message).min(1, message).max(50, message));
}

export const recordSaleSchema = z.object({
  organizationId: organizationIdSchema,
  items: linesSchema(
    z.object({ productId: z.uuid(say("Choose a product.")), price: amountSchema }),
    LINES_MESSAGE,
  ).superRefine((lines, context) => {
    const ids = lines.map(({ productId }) => productId.toLowerCase());
    ids.forEach((id, index) => {
      // An empty choice already has its own message.
      if (id !== "" && ids.indexOf(id) < index) {
        context.addIssue({ code: "custom", path: [index, "productId"], message: REPEATED_MESSAGE });
      }
    });
  }),
  // Sellers do not send it, because they always record for themselves.
  sellerId: z.uuid(say("Choose a seller.")).optional(),
});

export const cancelSaleSchema = z.object({
  organizationId: organizationIdSchema,
  saleId: z.uuid(),
});

export const returnSaleSchema = cancelSaleSchema
  .extend({
    /** The money given back. */
    amount: refundSchema,
    /** Only for sales with products. The others are returned by amount. */
    items: linesSchema(z.object({ saleItemId: z.uuid() }), RETURN_LINES_MESSAGE).optional(),
  })
  .refine(({ amount, items }) => items !== undefined || amount !== 0, {
    path: ["amount"],
    error: POSITIVE_MESSAGE,
  });

export const cancelReturnSchema = z.object({
  organizationId: organizationIdSchema,
  returnId: z.uuid(),
});

export const findSaleSchema = z.object({
  organizationId: organizationIdSchema,
  number: saleNumberSchema,
});
