import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service");

import { getAudit } from "@/server/audit/service";
import { listMembers, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const ana = "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const marta = "6b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const before = "7c1d2b3a-1f2e-4d5c-8b9a-0a1b2c3d4e5f";
const readEntries = vi.fn();

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `entry-${index + 1}`,
    action: "tv.link_ended",
    payload: {},
    day: "2026-12-28",
    time: "14:05",
    author_kind: "member",
    author_name: "Ana",
    seller_name: null,
    token_label: null,
  }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listMembers).mockResolvedValue([
    { id: marta, display_name: "Marta", role: "owner" },
    { id: ana, display_name: "Ana", role: "seller" },
  ]);
  readEntries.mockResolvedValue({ data: rows(1), error: null });
  vi.mocked(createClient).mockResolvedValue({
    rpc: (name: string, args: unknown) =>
      name === "current_day"
        ? Promise.resolve({ data: "2026-12-28", error: null })
        : readEntries(name, args),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("getAudit", () => {
  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getAudit(organizationId, {}, "en")).rejects.toThrow("404");
    expect(requireManager).toHaveBeenCalledWith(organizationId);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("starts with the last 30 days, all subjects and everyone", async () => {
    expect(await getAudit(organizationId, {}, "en")).toEqual({
      subject: null,
      period: { option: "last-30-days", from: "2026-11-29", to: "2026-12-28" },
      person: null,
      today: "2026-12-28",
      people: [
        { id: ana, name: "Ana" },
        { id: marta, name: "Marta" },
      ],
      days: [
        {
          title: "Today",
          entries: [
            {
              id: "entry-1",
              subject: "tv",
              isBlocked: false,
              day: "2026-12-28",
              time: "14:05",
              author: "Ana",
              text: "Turned off the TV link.",
              changes: [],
            },
          ],
        },
      ],
      older: null,
      isFirstPage: true,
    });
    expect(readEntries).toHaveBeenCalledWith("audit_entries", {
      organization_id: organizationId,
      max_entries: 51,
      actions: undefined,
      from_day: "2026-11-29",
      to_day: "2026-12-28",
      done_by: undefined,
      before: undefined,
    });
  });

  it("uses every filter", async () => {
    const requested = {
      subject: "integrations",
      from: "2026-11-03",
      to: "2026-11-10",
      person: ana,
      before,
    };
    const audit = await getAudit(organizationId, requested, "en");
    expect(audit).toMatchObject({
      subject: "integrations",
      period: { option: null, from: "2026-11-03", to: "2026-11-10" },
      person: ana,
      isFirstPage: false,
    });
    expect(readEntries).toHaveBeenCalledWith("audit_entries", {
      organization_id: organizationId,
      max_entries: 51,
      actions: ["token.created", "token.revoked"],
      from_day: "2026-11-03",
      to_day: "2026-11-10",
      done_by: ana,
      before,
    });
  });

  it.each(["webhook", "tv", "outsider"])("finds what no member did, by %s, in all time", async (person) => {
    expect(await getAudit(organizationId, { period: "all", person }, "en")).toMatchObject({
      period: { option: "all" },
      person,
    });
    expect(readEntries.mock.calls[0][1]).toMatchObject({
      from_day: undefined,
      to_day: undefined,
      done_by: person,
    });
  });

  it("finds the blocked attempts, as the notice opens it", async () => {
    const source = readFileSync("src/components/attempt-notices-client.tsx", "utf8");
    const query = source.match(/\/org\/\$\{organizationId\}\/audit\?([^`]+)`/)?.[1];
    const requested = Object.fromEntries(new URLSearchParams(query));
    const audit = await getAudit(organizationId, requested, "en");
    expect(audit).toMatchObject({ subject: "attempts", period: { option: "all" }, person: null });
    expect(readEntries.mock.calls[0][1]).toMatchObject({
      actions: ["access.refused", "tv.amounts_refused"],
      from_day: undefined,
      to_day: undefined,
    });
  });

  it.each([
    ["an option", { period: "yesterday" }, "2026-12-27", "2026-12-27"],
    ["two days in the wrong order", { from: "2026-12-10", to: "2026-12-02" }, "2026-12-02", "2026-12-10"],
    ["an old address with a month", { month: "2026-02" }, "2026-02-01", "2026-02-28"],
    ["an old address with the current month", { month: "2026-12" }, "2026-12-01", "2026-12-28"],
    ["an old address with all months", { month: "all" }, undefined, undefined],
  ])("sends the days of %s", async (_, requested, from_day, to_day) => {
    await getAudit(organizationId, requested, "en");
    expect(readEntries.mock.calls[0][1]).toMatchObject({ from_day, to_day });
  });

  it.each([
    { subject: "all", person: "all" },
    { subject: "leads", period: "week", month: "2026-13", person: "someone", before: "1" },
    // After today, and a member of another organization.
    { subject: "", month: "2027-01", from: "2026-12-29", person: organizationId, before: "" },
    // Repeated in the address.
    { subject: ["tv", "tv"], period: ["all", "today"], person: ["tv", ana], before: [before, before] },
  ])("falls back to the defaults for %j", async (requested) => {
    expect(await getAudit(organizationId, requested, "en")).toMatchObject({
      subject: null,
      period: { option: "last-30-days" },
      person: null,
      isFirstPage: true,
    });
    expect(readEntries.mock.calls[0][1]).toMatchObject({
      actions: undefined,
      from_day: "2026-11-29",
      to_day: "2026-12-28",
      done_by: undefined,
      before: undefined,
    });
  });

  it("with 50 entries, has no older ones", async () => {
    readEntries.mockResolvedValue({ data: rows(50), error: null });
    const { days, older } = await getAudit(organizationId, {}, "en");
    expect(days[0].entries).toHaveLength(50);
    expect(older).toBeNull();
  });

  it("with 51, shows 50 and continues after the last one", async () => {
    readEntries.mockResolvedValue({ data: rows(51), error: null });
    const { days, older } = await getAudit(organizationId, {}, "en");
    expect(days[0].entries).toHaveLength(50);
    expect(older).toBe("entry-50");
  });

  it("fails when the database does", async () => {
    readEntries.mockResolvedValue({ data: null, error: new Error("down") });
    await expect(getAudit(organizationId, {}, "en")).rejects.toThrow("down");
  });
});
