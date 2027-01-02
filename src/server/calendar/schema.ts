import { z } from "zod";
import { say } from "@/lib/say";
import { organizationIdSchema } from "@/server/organizations/schema";

export const WEEKDAYS_MESSAGE = say("Choose at least one day.");
export const DAY_MESSAGE = say("Choose a date from 2000 to 2099.");
export const REPEATS_MESSAGE = say("Only days off can repeat.");

const kindSchema = z.enum(["day_off", "work_day"], say("Choose a type."));

/** What the dashboard function returns: every version that matters for the month, oldest first. */
export const calendarSchema = z.object({
  weeks: z.array(
    z.object({
      from: z.iso.date(),
      /** From 1 (Monday) to 7 (Sunday). */
      weekdays: z.array(z.number()),
    }),
  ),
  dates: z.array(
    z.object({
      /** For a yearly date, the first one. */
      day: z.iso.date(),
      kind: kindSchema,
      repeats: z.boolean(),
      from: z.iso.date(),
      /** The first day without it. Null while it is in the list. */
      until: z.iso.date().nullable(),
    }),
  ),
});

// Browsers only send the checkboxes that are marked.
const checkbox = z.literal("on").optional();

export const workWeekFormSchema = z
  .object({
    organizationId: organizationIdSchema,
    day1: checkbox,
    day2: checkbox,
    day3: checkbox,
    day4: checkbox,
    day5: checkbox,
    day6: checkbox,
    day7: checkbox,
  })
  .transform(({ organizationId, ...marked }) => ({
    organizationId,
    weekdays: [
      marked.day1,
      marked.day2,
      marked.day3,
      marked.day4,
      marked.day5,
      marked.day6,
      marked.day7,
    ].flatMap((mark, index) => (mark ? [index + 1] : [])),
  }))
  .refine(({ weekdays }) => weekdays.length > 0, { path: ["weekdays"], error: WEEKDAYS_MESSAGE });

export const addDateFormSchema = z
  .object({
    organizationId: organizationIdSchema,
    day: z.iso
      // Aborts, so that an invalid date gets the message only once.
      .date({ error: DAY_MESSAGE, abort: true })
      .refine((day) => day >= "2000-01-01" && day <= "2099-12-31", DAY_MESSAGE),
    name: z
      .string()
      .trim()
      .min(1, say("Enter a name."))
      .max(80, say("Use at most 80 characters.")),
    kind: kindSchema,
    repeats: checkbox.transform((mark) => mark === "on"),
  })
  .refine(({ kind, repeats }) => !repeats || kind === "day_off", {
    path: ["repeats"],
    error: REPEATS_MESSAGE,
  });

export const removeDateFormSchema = z.object({
  organizationId: organizationIdSchema,
  dateId: z.uuid(),
});
