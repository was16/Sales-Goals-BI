import { z } from "zod";
import { say } from "@/lib/say";
import { amountSchema } from "@/server/amount";
import { organizationIdSchema } from "@/server/organizations/schema";

export const NAME_MESSAGE = say("Use 1 to 80 characters.");
export const CODE_MESSAGE = say("Use 1 to 40 letters, digits, dots, hyphens or underscores.");

const nameSchema = z
  .string()
  .trim()
  .refine((name) => {
    // Characters, as Postgres counts them. The length of a string counts UTF-16 units.
    const { length } = [...name];
    return length >= 1 && length <= 80 && !/\p{Cc}/u.test(name);
  }, NAME_MESSAGE);

const codeSchema = z
  .string(CODE_MESSAGE)
  .trim()
  .regex(/^[A-Za-z0-9._-]{1,40}$/, CODE_MESSAGE);

export const createProductSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameSchema,
  price: amountSchema,
  // The database creates one when it is empty.
  code: z.preprocess(
    (code) => (typeof code === "string" && code.trim() === "" ? undefined : code),
    codeSchema.optional(),
  ),
});

export const updateProductSchema = z.object({
  organizationId: organizationIdSchema,
  productId: z.uuid(),
  name: nameSchema,
  price: amountSchema,
  code: codeSchema,
});

export const archiveProductSchema = z.object({
  organizationId: organizationIdSchema,
  productId: z.uuid(),
  archived: z.enum(["true", "false"]).transform((archived) => archived === "true"),
});
