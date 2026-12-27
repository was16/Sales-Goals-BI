import { describe, expect, it } from "vitest";
import { nextOccurrence, versionOn, workingDays, type Calendar } from "@/server/calendar/rules";

type CalendarDate = Calendar["dates"][number];

const TODAY = "2026-12-15";
const mondayToFriday = { from: "2000-01-01", weekdays: [1, 2, 3, 4, 5] };

function date(day: string, values: Partial<CalendarDate> = {}): CalendarDate {
  return { day, kind: "day_off", repeats: false, from: "2000-01-01", until: null, ...values };
}

/** Whether `day` is a working day, as known now. */
function works(day: string, dates: CalendarDate[] = [], weeks = [mondayToFriday]) {
  return workingDays({ weeks, dates }, TODAY, TODAY)(day);
}

describe("workingDays", () => {
  it.each([
    ["Monday", "2026-12-21", 1],
    ["Tuesday", "2026-12-22", 2],
    ["Wednesday", "2026-12-23", 3],
    ["Thursday", "2026-12-24", 4],
    ["Friday", "2026-12-25", 5],
    ["Saturday", "2026-12-26", 6],
    ["Sunday", "2026-12-27", 7],
  ])("knows %s", (_, day, weekday) => {
    const others = [1, 2, 3, 4, 5, 6, 7].filter((other) => other !== weekday);
    expect(works(day, [], [{ from: "2000-01-01", weekdays: [weekday] }])).toBe(true);
    expect(works(day, [], [{ from: "2000-01-01", weekdays: others }])).toBe(false);
  });

  it("a yearly date wins over the weekday", () => {
    expect(works("2026-12-25", [date("2020-12-25", { repeats: true })])).toBe(false);
  });

  it("a single date wins over a yearly one, in any order", () => {
    const yearly = date("2020-12-25", { repeats: true });
    const single = date("2026-12-25", { kind: "work_day" });
    expect(works("2026-12-25", [yearly, single])).toBe(true);
    expect(works("2026-12-25", [single, yearly])).toBe(true);
    // Only in that year.
    expect(works("2028-12-25", [yearly, single])).toBe(false);
  });

  it("a single date wins over the weekday", () => {
    expect(works("2026-12-20", [date("2026-12-20", { kind: "work_day" })])).toBe(true);
    expect(works("2026-12-21", [date("2026-12-21")])).toBe(false);
    expect(works("2026-12-22", [date("2026-12-21")])).toBe(true);
  });

  it("a yearly date applies from its first year on", () => {
    const yearly = [date("2027-12-24", { repeats: true })];
    expect(works("2026-12-24", yearly)).toBe(true);
    expect(works("2027-12-24", yearly)).toBe(false);
    expect(works("2029-12-24", yearly)).toBe(false);
  });

  it("February 29 only applies in leap years", () => {
    const leapDay = [date("2024-02-29", { repeats: true })];
    expect(works("2028-02-29", leapDay)).toBe(false);
    expect(works("2028-02-28", leapDay)).toBe(true);
    // A Sunday and a Monday, so that only the weekday counts.
    expect(works("2027-02-28", leapDay)).toBe(false);
    expect(works("2027-03-01", leapDay)).toBe(true);
  });

  describe("on past days", () => {
    const everyDay = { from: "2026-12-10", weekdays: [1, 2, 3, 4, 5, 6, 7] };

    it("uses the week known on that day", () => {
      const calendar = { weeks: [mondayToFriday, everyDay], dates: [] };
      // December 12 is a Saturday.
      expect(workingDays(calendar, "2026-12-09", TODAY)("2026-12-12")).toBe(false);
      expect(workingDays(calendar, "2026-12-10", TODAY)("2026-12-12")).toBe(true);
      expect(workingDays(calendar, "2026-12-11", TODAY)("2026-12-12")).toBe(true);
    });

    it("uses the dates known on that day", () => {
      const removed = date("2026-12-11", { from: "2026-12-08", until: "2026-12-10" });
      const calendar = { weeks: [mondayToFriday], dates: [removed] };
      const worksOnFriday = (knownOn: string) =>
        workingDays(calendar, knownOn, TODAY)("2026-12-11");
      expect(worksOnFriday("2026-12-07")).toBe(true);
      expect(worksOnFriday("2026-12-08")).toBe(false);
      expect(worksOnFriday("2026-12-09")).toBe(false);
      expect(worksOnFriday("2026-12-10")).toBe(true);
      expect(worksOnFriday(TODAY)).toBe(true);
    });

    it("the last of two dates wins, when the time zone moved today back", () => {
      const first = date("2026-12-14", { from: "2026-12-14", until: "2026-12-15" });
      const second = date("2026-12-14", { from: "2026-12-14", kind: "work_day" });
      const known = (dates: CalendarDate[]) =>
        workingDays({ weeks: [mondayToFriday], dates }, "2026-12-14", TODAY)("2026-12-14");
      expect(known([first, second])).toBe(true);
      expect(known([{ ...first, kind: "work_day" }, { ...second, kind: "day_off" }])).toBe(false);
    });
  });

  it("from today on, uses the newest version, even one dated tomorrow", () => {
    const calendar = {
      weeks: [mondayToFriday, { from: "2026-12-16", weekdays: [6] }],
      dates: [date("2026-12-15", { from: "2026-12-16", kind: "work_day" })],
    };
    const now = workingDays(calendar, TODAY, TODAY);
    expect(now("2026-12-15")).toBe(true);
    expect(now("2026-12-16")).toBe(false);
    expect(now("2026-12-19")).toBe(true);
  });
});

describe("versionOn", () => {
  const versions = [{ from: "2026-12-01" }, { from: "2026-12-10" }, { from: "2026-12-16" }];

  it.each([
    ["before the first one", "2026-11-30", undefined],
    ["on its first day", "2026-12-01", "2026-12-01"],
    ["the day before the next one", "2026-12-09", "2026-12-01"],
    ["the next one", "2026-12-10", "2026-12-10"],
    ["yesterday, without the one dated tomorrow", "2026-12-14", "2026-12-10"],
    ["today, with the one dated tomorrow", "2026-12-15", "2026-12-16"],
    ["later", "2026-12-31", "2026-12-16"],
  ])("%s", (_, day, from) => {
    expect(versionOn(versions, day, TODAY)?.from).toBe(from);
  });
});

describe("nextOccurrence", () => {
  it.each([
    ["today", "2020-12-15", "2026-12-15"],
    ["later this year", "2020-12-25", "2026-12-25"],
    ["next year", "2020-12-14", "2027-12-14"],
    ["a first date in the future", "2028-03-01", "2028-03-01"],
    ["February 29", "2024-02-29", "2028-02-29"],
  ])("%s", (_, day, next) => {
    expect(nextOccurrence(day, TODAY)).toBe(next);
  });

  it("gives February 29 of the same year", () => {
    expect(nextOccurrence("2024-02-29", "2028-02-01")).toBe("2028-02-29");
    expect(nextOccurrence("2024-02-29", "2028-02-29")).toBe("2028-02-29");
    expect(nextOccurrence("2024-02-29", "2028-03-01")).toBe("2032-02-29");
  });
});
