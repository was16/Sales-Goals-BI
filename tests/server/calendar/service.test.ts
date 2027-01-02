import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/auth/service");
vi.mock("@/server/supabase/server");

import { requireUser } from "@/server/auth/service";
import { addDate, getCalendar, removeDate, setWorkWeek } from "@/server/calendar/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const newDate = { day: "2026-12-25", name: "Christmas", kind: "day_off", repeats: true } as const;
const rpc = vi.fn();
let role: "owner" | "manager" | "seller";
let dates: unknown[];
let tablesRead: string[];

/** A query that ignores its filters and resolves to the rows of the table. */
function query(table: string) {
  tablesRead.push(table);
  const organizations = { id: organizationId, name: "Aurora", currency: "BRL" };
  const rows: Record<string, unknown> = {
    memberships: [{ role, organizations, seller_permissions: [] }],
    work_weeks: { weekdays: [1, 2, 3] },
    calendar_dates: dates,
  };
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === "then"
          ? (resolve: (result: unknown) => void) => resolve({ data: rows[table], error: null })
          : () => builder,
    },
  );
  return builder;
}

beforeEach(() => {
  vi.clearAllMocks();
  role = "manager";
  dates = [];
  tablesRead = [];
  rpc.mockResolvedValue({ data: null, error: null });
  vi.mocked(requireUser).mockResolvedValue({ id: "u1" } as Awaited<ReturnType<typeof requireUser>>);
  vi.mocked(createClient).mockResolvedValue({ rpc, from: query } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
});

describe("access", () => {
  async function expectNotFound(organizationId: string) {
    await expect(getCalendar(organizationId)).rejects.toThrow("404");
    await expect(setWorkWeek({ organizationId, weekdays: [1] })).rejects.toThrow("404");
    await expect(addDate({ organizationId, ...newDate })).rejects.toThrow("404");
    await expect(removeDate({ organizationId, dateId: id })).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
    expect(new Set(tablesRead)).toEqual(new Set(["memberships"]));
  }

  it("gives a seller the 404 page", async () => {
    role = "seller";
    await expectNotFound(organizationId);
  });

  it("gives a manager of another organization the 404 page", async () => {
    await expectNotFound(id);
  });
});

describe("getCalendar", () => {
  it("lists the dates by the next day of each one, without single dates that passed", async () => {
    rpc.mockResolvedValue({ data: "2026-12-15", error: null });
    const date = (name: string, day: string, repeats = false, kind = "day_off") => ({
      id: name,
      day,
      name,
      kind,
      repeats,
    });
    dates = [
      date("Passed", "2026-12-14"),
      date("Christmas", "2020-12-25", true),
      date("New year", "2020-01-01", true),
      date("Sunday before Christmas", "2026-12-20", false, "work_day"),
      date("Boxes", "2026-12-25"),
      date("Today", "2026-12-15"),
      date("First in 2028", "2028-05-01", true),
    ];

    const calendar = await getCalendar(organizationId);
    expect(rpc).toHaveBeenCalledWith("current_day", { organization_id: organizationId });
    expect(calendar.weekdays).toEqual([1, 2, 3]);
    expect(calendar.dates.map(({ name, next }) => [name, next])).toEqual([
      ["Today", "2026-12-15"],
      ["Sunday before Christmas", "2026-12-20"],
      ["Boxes", "2026-12-25"],
      ["Christmas", "2026-12-25"],
      ["New year", "2027-01-01"],
      ["First in 2028", "2028-05-01"],
    ]);
    expect(calendar.dates[1]).toEqual({
      id: "Sunday before Christmas",
      name: "Sunday before Christmas",
      kind: "work_day",
      repeats: false,
      next: "2026-12-20",
    });
  });
});

describe("writing", () => {
  it("calls the function of each change", async () => {
    const organization_id = organizationId;
    expect(await setWorkWeek({ organizationId, weekdays: [1, 6] })).toEqual({});
    expect(rpc).toHaveBeenLastCalledWith("set_work_week", { organization_id, weekdays: [1, 6] });
    expect(await addDate({ organizationId, ...newDate })).toEqual({});
    expect(rpc).toHaveBeenLastCalledWith("add_calendar_date", { organization_id, ...newDate });
    expect(await removeDate({ organizationId, dateId: id })).toEqual({});
    expect(rpc).toHaveBeenLastCalledWith("remove_calendar_date", { organization_id, date_id: id });
  });

  it.each([
    ["SG020", "weekdays", "Choose at least one day."],
    ["SG021", "day", "Choose a date from 2000 to 2099."],
    ["SG022", "day", "This date is over. Choose today or a later one."],
    ["SG023", "name", "Use 1 to 80 characters."],
    ["SG024", "repeats", "Only days off can repeat."],
    ["SG025", "day", "This date is already in the list. Remove it first."],
  ])("translates %s", async (code, field, message) => {
    rpc.mockResolvedValue({ data: null, error: { code } });
    const refused = { errors: { [field]: [message] } };
    const { error } = await setWorkWeek({ organizationId, weekdays: [1] });
    expect(inEnglish(error)).toEqual(refused);
    expect(inEnglish((await addDate({ organizationId, ...newDate })).error)).toEqual(refused);
  });

  it("throws other errors", async () => {
    const error = { code: "42501" };
    rpc.mockResolvedValue({ data: null, error });
    await expect(getCalendar(organizationId)).rejects.toBe(error);
    await expect(setWorkWeek({ organizationId, weekdays: [1] })).rejects.toBe(error);
    await expect(addDate({ organizationId, ...newDate })).rejects.toBe(error);
    await expect(removeDate({ organizationId, dateId: id })).rejects.toBe(error);
  });
});
