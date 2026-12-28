import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/auth/service");
vi.mock("@/server/organizations/service");

import { requireUser } from "@/server/auth/service";
import { dismissAttempts, getAttemptNotices } from "@/server/notices/service";
import { requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const lastAttempt = "7c1d2b3a-1f2e-4d5c-8b9a-0a1b2c3d4e5f";
const rpc = vi.fn();

const row = {
  organization_id: organizationId,
  organization_name: "Aurora",
  channel: "channel-a",
  recorded: 3,
  last_attempt: lastAttempt,
  last_day: "2026-12-28",
  last_time: "14:05",
};
const quietRow = {
  ...row,
  organization_id: "other",
  organization_name: "Harbor",
  channel: "channel-b",
  recorded: 0,
  last_attempt: null,
  last_day: null,
  last_time: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  vi.mocked(createClient).mockResolvedValue({ rpc } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("getAttemptNotices", () => {
  it("gives a notice for each organization with attempts, and the channels of all", async () => {
    rpc.mockResolvedValue({ data: [row, quietRow], error: null });
    expect(await getAttemptNotices()).toEqual({
      channels: ["channel-a", "channel-b"],
      notices: [
        {
          organizationId,
          organizationName: "Aurora",
          recorded: 3,
          lastAttempt,
          lastDay: "2026-12-28",
          lastTime: "14:05",
        },
      ],
    });
    expect(rpc).toHaveBeenCalledWith("tv_attempts");
  });

  it("gives nothing to who manages nothing", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await getAttemptNotices()).toEqual({ channels: [], notices: [] });
  });

  it("needs a user", async () => {
    vi.mocked(requireUser).mockRejectedValue(new Error("sign in"));
    await expect(getAttemptNotices()).rejects.toThrow("sign in");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("fails when the database does", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("down") });
    await expect(getAttemptNotices()).rejects.toThrow("down");
  });
});

describe("dismissAttempts", () => {
  it("dismisses up to the attempt", async () => {
    await dismissAttempts({ organizationId, lastAttempt });
    expect(requireManager).toHaveBeenCalledWith(organizationId);
    expect(rpc).toHaveBeenCalledWith("dismiss_tv_attempts", {
      organization_id: organizationId,
      last_attempt: lastAttempt,
    });
  });

  it("is only for owners and managers", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(dismissAttempts({ organizationId, lastAttempt })).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails when the database does", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("down") });
    await expect(dismissAttempts({ organizationId, lastAttempt })).rejects.toThrow("down");
  });
});
