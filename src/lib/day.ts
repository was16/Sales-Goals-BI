// A day is a "YYYY-MM-DD" string, so days sort and compare as text.

const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** For example, "Dec 26, 2026". */
export function formatDay(day: string) {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}
