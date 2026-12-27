import type { z } from "zod";
import type { calendarSchema } from "./schema";

export type Calendar = z.infer<typeof calendarSchema>;

/** From 1 (Monday) to 7 (Sunday). */
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/** The version in force at the end of `day` or, from today on, the newest one. Oldest first. */
export function versionOn<Version extends { from: string }>(
  versions: Version[],
  day: string,
  today: string,
) {
  return versions.findLast(({ from }) => day >= today || from <= day);
}

/** Tells the working days, as known at the end of `knownOn` or, from today on, as known now. */
export function workingDays(calendar: Calendar, knownOn: string, today: string) {
  const weekdays = versionOn(calendar.weeks, knownOn, today)?.weekdays ?? [];
  const dates = calendar.dates.filter(({ from, until }) =>
    knownOn >= today ? until === null : from <= knownOn && (until === null || knownOn < until),
  );

  return (day: string) => {
    // The last one, because two can cover the same past day if the time zone moved today back.
    const date =
      dates.findLast((date) => !date.repeats && date.day === day) ??
      dates.findLast(
        (date) => date.repeats && date.day <= day && date.day.slice(5) === day.slice(5),
      );
    return date ? date.kind === "work_day" : weekdays.includes(weekdayOf(day));
  };
}

/** The next time a yearly date happens, today included. */
export function nextOccurrence(day: string, today: string) {
  if (day >= today) return day;
  const [, month, date] = day.split("-").map(Number);
  for (let year = Number(today.slice(0, "YYYY".length)); ; year++) {
    // February 29 becomes March 1 in the years without it.
    const next = new Date(Date.UTC(year, month - 1, date)).toISOString().slice(0, "YYYY-MM-DD".length);
    if (next >= today && next.endsWith(day.slice(4))) return next;
  }
}
