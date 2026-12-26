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

export const setCurrencySchema = z.object({
  organizationId: organizationIdSchema,
  currency: currencySchema,
});

export const setTimeZoneSchema = z.object({
  organizationId: organizationIdSchema,
  timeZone: timeZoneSchema,
});
