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
      name === "current_month"
        ? Promise.resolve({ data: "2026-12-01", error: null })
        : readEntries(name, args),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("getAudit", () => {
  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getAudit(organizationId, {})).rejects.toThrow("404");
    expect(requireManager).toHaveBeenCalledWith(organizationId);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("starts with the current month, all subjects and everyone", async () => {
    expect(await getAudit(organizationId, {})).toEqual({
      subject: null,
      month: "2026-12",
      person: null,
      currentMonth: "2026-12",
      people: [
        { id: ana, name: "Ana" },
        { id: marta, name: "Marta" },
      ],
      entries: [
        {
          id: "entry-1",
          day: "2026-12-28",
          time: "14:05",
          author: "Ana",
          text: "Turned off the TV link.",
          changes: [],
        },
      ],
      older: null,
      isFirstPage: true,
    });
    expect(readEntries).toHaveBeenCalledWith("audit_entries", {
      organization_id: organizationId,
      max_entries: 51,
      actions: undefined,
      month: "2026-12-01",
      done_by: undefined,
      before: undefined,
    });
  });

  it("uses every filter", async () => {
    const audit = await getAudit(organizationId, {
      subject: "integrations",
      month: "2026-11",
      person: ana,
      before,
    });
    expect(audit).toMatchObject({
      subject: "integrations",
      month: "2026-11",
      person: ana,
      isFirstPage: false,
    });
    expect(readEntries).toHaveBeenCalledWith("audit_entries", {
      organization_id: organizationId,
      max_entries: 51,
      actions: ["token.created", "token.revoked"],
      month: "2026-11-01",
      done_by: ana,
      before,
    });
  });

  it.each(["webhook", "tv"])("finds what no person did, by %s, in all months", async (person) => {
    expect(await getAudit(organizationId, { month: "all", person })).toMatchObject({
      month: "all",
      person,
    });
    expect(readEntries.mock.calls[0][1]).toMatchObject({ month: undefined, done_by: person });
  });

  it.each([
    { subject: "all", person: "all" },
    { subject: "leads", month: "2026-13", person: "someone", before: "1" },
    // A month after the current one, and a member of another organization.
    { subject: "", month: "2027-01", person: organizationId, before: "" },
    // Repeated in the address.
    { subject: ["tv", "tv"], month: ["2026-11", "all"], person: ["tv", ana], before: [before, before] },
  ])("falls back to the defaults for %j", async (requested) => {
    expect(await getAudit(organizationId, requested)).toMatchObject({
      subject: null,
      month: "2026-12",
      person: null,
      isFirstPage: true,
    });
    expect(readEntries.mock.calls[0][1]).toMatchObject({
      actions: undefined,
      month: "2026-12-01",
      done_by: undefined,
      before: undefined,
    });
  });

  it("with 50 entries, has no older ones", async () => {
    readEntries.mockResolvedValue({ data: rows(50), error: null });
    const { entries, older } = await getAudit(organizationId, {});
    expect(entries).toHaveLength(50);
    expect(older).toBeNull();
  });

  it("with 51, shows 50 and continues after the last one", async () => {
    readEntries.mockResolvedValue({ data: rows(51), error: null });
    const { entries, older } = await getAudit(organizationId, {});
    expect(entries).toHaveLength(50);
    expect(older).toBe("entry-50");
  });

  it("fails when the database does", async () => {
    readEntries.mockResolvedValue({ data: null, error: new Error("down") });
    await expect(getAudit(organizationId, {})).rejects.toThrow("down");
  });
});
