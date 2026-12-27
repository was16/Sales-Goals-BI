import { z } from "zod";
import { amountSchema } from "@/server/amount";
import { organizationIdSchema } from "@/server/organizations/schema";

const NUMBER_MESSAGE = "Enter a sale number like 1042.";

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

export const recordSaleSchema = z.object({
  organizationId: organizationIdSchema,
  amount: amountSchema,
  // Sellers do not send it, because they always record for themselves.
  sellerId: z.uuid("Choose a seller.").optional(),
});

export const cancelSaleSchema = z.object({
  organizationId: organizationIdSchema,
  saleId: z.uuid(),
});

export const returnSaleSchema = cancelSaleSchema.extend({ amount: amountSchema });

export const cancelReturnSchema = z.object({
  organizationId: organizationIdSchema,
  returnId: z.uuid(),
});

export const findSaleSchema = z.object({
  organizationId: organizationIdSchema,
  number: saleNumberSchema,
});
