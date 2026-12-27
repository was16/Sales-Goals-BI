import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  addDateFormSchema,
  removeDateFormSchema,
  workWeekFormSchema,
} from "@/server/calendar/schema";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const dateId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";

/** The messages by field, or undefined for a valid form. */
function errorsOf(schema: z.ZodType, input: unknown) {
  const { error } = schema.safeParse(input);
  return error && z.flattenError(error).fieldErrors;
}

describe("workWeekFormSchema", () => {
  it("turns the marked checkboxes into weekdays", () => {
    expect(workWeekFormSchema.parse({ organizationId, day7: "on", day1: "on" })).toEqual({
      organizationId,
      weekdays: [1, 7],
    });
  });

  it("needs at least one day", () => {
    expect(errorsOf(workWeekFormSchema, { organizationId })).toEqual({
      weekdays: ["Choose at least one day."],
    });
  });

  it("ignores unknown days, and rejects other values", () => {
    expect(errorsOf(workWeekFormSchema, { organizationId, day8: "on" })).toHaveProperty("weekdays");
    expect(errorsOf(workWeekFormSchema, { organizationId, day1: "yes" })).toHaveProperty("day1");
    expect(errorsOf(workWeekFormSchema, { organizationId: "1", day1: "on" })).toHaveProperty(
      "organizationId",
    );
  });
});

describe("addDateFormSchema", () => {
  const input = { organizationId, day: "2026-12-25", name: " Christmas ", kind: "day_off" };

  it("trims the name and turns the checkbox into a boolean", () => {
    const parsed = { ...input, name: "Christmas" };
    expect(addDateFormSchema.parse(input)).toEqual({ ...parsed, repeats: false });
    expect(addDateFormSchema.parse({ ...input, repeats: "on" })).toEqual({
      ...parsed,
      repeats: true,
    });
  });

  it.each([
    { day: "2000-01-01" },
    { day: "2099-12-31" },
    { day: "2028-02-29" },
    { name: "x" },
    { name: "x".repeat(80) },
    { kind: "work_day" },
  ])("accepts %j", (change) => {
    expect(errorsOf(addDateFormSchema, { ...input, ...change })).toBeUndefined();
  });

  it.each([
    [{ day: "" }, "day", "Choose a date from 2000 to 2099."],
    [{ day: "1999-12-31" }, "day", "Choose a date from 2000 to 2099."],
    [{ day: "2100-01-01" }, "day", "Choose a date from 2000 to 2099."],
    [{ day: "2027-02-29" }, "day", "Choose a date from 2000 to 2099."],
    [{ day: "25/12/2026" }, "day", "Choose a date from 2000 to 2099."],
    [{ name: "  " }, "name", "Enter a name."],
    [{ name: "x".repeat(81) }, "name", "Use at most 80 characters."],
    [{ kind: "" }, "kind", "Choose a type."],
    [{ kind: "holiday" }, "kind", "Choose a type."],
    [{ kind: "work_day", repeats: "on" }, "repeats", "Only days off can repeat."],
  ])("rejects %j", (change, field, message) => {
    expect(errorsOf(addDateFormSchema, { ...input, ...change })).toEqual({ [field]: [message] });
  });
});

describe("removeDateFormSchema", () => {
  it("needs both ids", () => {
    expect(errorsOf(removeDateFormSchema, { organizationId, dateId })).toBeUndefined();
    expect(Object.keys(errorsOf(removeDateFormSchema, { organizationId: "1" }) ?? {})).toEqual([
      "organizationId",
      "dateId",
    ]);
  });
});
