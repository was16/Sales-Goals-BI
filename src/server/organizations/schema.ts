import { z } from "zod";
import { CURRENCIES } from "@/lib/money";

export const TIME_ZONE_MESSAGE = "Choose a time zone from the list.";

const nameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(80, "Use at most 80 characters.");

export const organizationIdSchema = z.uuid();
export const displayNameSchema = nameSchema;
export const currencySchema = z.enum(CURRENCIES, "Choose a currency.");
// Only the database knows which time zones are valid.
export const timeZoneSchema = z
  .string(TIME_ZONE_MESSAGE)
  .min(1, TIME_ZONE_MESSAGE)
  .max(64, TIME_ZONE_MESSAGE);

export const createOrganizationSchema = z.object({
  name: nameSchema,
  displayName: displayNameSchema,
  currency: currencySchema,
  timeZone: timeZoneSchema,
});

const detailSchema = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters.`);
/** An empty text clears the detail. */
const orNull = (text: string) => text || null;

// The database checks the same limits.
export const companyDetailsSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameSchema,
  legalName: detailSchema(120).transform(orNull),
  taxId: detailSchema(40).transform(orNull),
  email: detailSchema(254)
    .refine((text) => text === "" || z.email().safeParse(text).success, "Enter a valid email address.")
    .transform(orNull),
  phone: detailSchema(30)
    .regex(/^[0-9+(). -]*$/, "Use only digits, spaces and + ( ) . -")
    .refine((text) => text === "" || /\d/.test(text), "Enter at least one digit.")
    .transform(orNull),
  website: detailSchema(200)
    .refine(
      (text) =>
        text === "" ||
        // z.url also takes an address without the slashes, which the database refuses.
        (/^https?:\/\/\S+$/i.test(text) && z.url({ protocol: /^https?$/ }).safeParse(text).success),
      "Start with http:// or https://.",
    )
    .transform(orNull),
});

export const setCurrencySchema = z.object({
  organizationId: organizationIdSchema,
  currency: currencySchema,
});

export const setTimeZoneSchema = z.object({
  organizationId: organizationIdSchema,
  timeZone: timeZoneSchema,
});
