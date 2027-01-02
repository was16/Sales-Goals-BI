import { z } from "zod";
import { CURRENCIES } from "@/lib/money";
import { say } from "@/lib/say";
import { hasVisibleText } from "@/lib/visible";
import type { Message } from "@/texts/messages";

export const TIME_ZONE_MESSAGE = say("Choose a time zone from the list.");
export const VISIBLE_MESSAGE = say("Use at least one visible character.");

const nameSchema = z
  .string()
  .trim()
  .min(2, say("Use at least 2 characters."))
  .max(80, say("Use at most 80 characters."))
  .refine(hasVisibleText, VISIBLE_MESSAGE);

export const organizationIdSchema = z.uuid();
export const displayNameSchema = nameSchema;
export const currencySchema = z.enum(CURRENCIES, say("Choose a currency."));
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

const detailSchema = (max: number, message: Message) => z.string().trim().max(max, message);
/** An empty text clears the detail. */
const orNull = (text: string) => text || null;

// The database checks the same limits.
export const companyDetailsSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameSchema,
  legalName: detailSchema(120, say("Use at most 120 characters.")).transform(orNull),
  taxId: detailSchema(40, say("Use at most 40 characters.")).transform(orNull),
  email: detailSchema(254, say("Use at most 254 characters."))
    .refine(
      (text) => text === "" || z.email().safeParse(text).success,
      say("Enter a valid email address."),
    )
    .transform(orNull),
  phone: detailSchema(30, say("Use at most 30 characters."))
    .regex(/^[0-9+(). -]*$/, say("Use only digits, spaces and + ( ) . -"))
    .refine((text) => text === "" || /\d/.test(text), say("Enter at least one digit."))
    .transform(orNull),
  website: detailSchema(200, say("Use at most 200 characters."))
    .refine(
      (text) =>
        text === "" ||
        // z.url also takes an address without the slashes, which the database refuses.
        (/^https?:\/\/\S+$/i.test(text) && z.url({ protocol: /^https?$/ }).safeParse(text).success),
      say("Start with http:// or https://."),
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
