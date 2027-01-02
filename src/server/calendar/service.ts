import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { Message } from "@/texts/messages";
import { nextOccurrence } from "./rules";
import {
  DAY_MESSAGE,
  REPEATS_MESSAGE,
  WEEKDAYS_MESSAGE,
  type addDateFormSchema,
  type removeDateFormSchema,
  type workWeekFormSchema,
} from "./schema";

/** Translates the error codes about the calendar; rethrows anything else. */
function calendarError(error: { code: string }): Problem {
  const onField = (field: string, sentence: Message): Problem => ({
    errors: { [field]: [{ sentence }] },
  });

  switch (error.code) {
    case "SG020":
      return onField("weekdays", WEEKDAYS_MESSAGE);
    case "SG021":
      return onField("day", DAY_MESSAGE);
    case "SG022":
      return onField("day", "This date is over. Choose today or a later one.");
    case "SG023":
      return onField("name", "Use 1 to 80 characters.");
    case "SG024":
      return onField("repeats", REPEATS_MESSAGE);
    case "SG025":
      return onField("day", "This date is already in the list. Remove it first.");
    default:
      throw error;
  }
}

/** The working days of the week and the list of dates, as they are now. */
export async function getCalendar(organizationId: string) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const [today, week, dates] = await Promise.all([
    supabase.rpc("current_day", { organization_id: organizationId }),
    supabase
      .from("work_weeks")
      .select("weekdays")
      .eq("organization_id", organizationId)
      .order("effective_from", { ascending: false })
      .limit(1)
      .single(),
    supabase
      .from("calendar_dates")
      .select("id, day, name, kind, repeats")
      .eq("organization_id", organizationId)
      .is("effective_until", null),
  ]);
  if (today.error) throw today.error;
  if (week.error) throw week.error;
  if (dates.error) throw dates.error;

  return {
    weekdays: week.data.weekdays,
    dates: dates.data
      .filter(({ day, repeats }) => repeats || day >= today.data)
      .map(({ id, day, name, kind, repeats }) => ({
        id,
        name,
        kind,
        repeats,
        /** The next day on which it happens. */
        next: repeats ? nextOccurrence(day, today.data) : day,
      }))
      .toSorted((a, b) =>
        a.next === b.next ? a.name.localeCompare(b.name, "en") : a.next < b.next ? -1 : 1,
      ),
  };
}

export async function setWorkWeek({
  organizationId,
  weekdays,
}: z.infer<typeof workWeekFormSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_work_week", {
    organization_id: organizationId,
    weekdays,
  });
  return error ? { error: calendarError(error) } : {};
}

export async function addDate({
  organizationId,
  day,
  name,
  kind,
  repeats,
}: z.infer<typeof addDateFormSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_calendar_date", {
    organization_id: organizationId,
    day,
    name,
    kind,
    repeats,
  });
  return error ? { error: calendarError(error) } : {};
}

export async function removeDate({
  organizationId,
  dateId,
}: z.infer<typeof removeDateFormSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_calendar_date", {
    organization_id: organizationId,
    date_id: dateId,
  });
  return error ? { error: calendarError(error) } : {};
}
