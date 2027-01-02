import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/auth/service");
vi.mock("@/server/language");
vi.mock("@/server/organizations/service");

import { requireUser } from "@/server/auth/service";
import { getLanguage } from "@/server/language";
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
  action: "access.refused",
  payload: { target: "create_product", by: "seller" },
  author_kind: "member",
  author_name: "Carlos Lima" as string | null,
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
  action: null,
  payload: null,
  author_kind: null,
  author_name: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  vi.mocked(getLanguage).mockResolvedValue("en");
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
          author: "Carlos Lima",
          text: "Tried to create a product. It was blocked.",
        },
      ],
    });
    expect(rpc).toHaveBeenCalledWith("attempts");
  });

  const outsider = { ...row, author_kind: "outsider", author_name: null };
  const direct = { ...outsider, payload: { target: "goals", operation: "update", by: "outsider" } };
  const link = { ...row, action: "tv.amounts_refused", payload: {}, author_kind: "tv", author_name: null };
  it.each([
    ["en", direct, "Someone outside the organization", "Tried to change goals directly in the database. It was blocked."],
    ["pt-BR", row, "Carlos Lima", "Tentou criar um produto. A tentativa foi bloqueada."],
    ["pt-BR", direct, "Alguém de fora da empresa", "Tentou alterar metas direto no banco de dados. A tentativa foi bloqueada."],
    ["en", link, "TV link", "Tried to see the hidden amounts with the TV link. It was blocked."],
    ["pt-BR", link, "Link da TV", "Tentou ver os valores ocultos com o link da TV. A tentativa foi bloqueada."],
  ] as const)("says in %s who tried and what", async (language, last, author, text) => {
    vi.mocked(getLanguage).mockResolvedValue(language);
    rpc.mockResolvedValue({ data: [last], error: null });
    const [notice] = (await getAttemptNotices()).notices;
    expect(notice).toMatchObject({ author, text });
    expect(notice).not.toHaveProperty("payload");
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
    expect(rpc).toHaveBeenCalledWith("dismiss_attempts", {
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
