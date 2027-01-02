import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/supabase/server");
vi.mock("@/server/supabase/public");
vi.mock("@/server/organizations/service");
vi.mock("@/server/env", () => ({ env: () => ({ SITE_URL: "https://sales.example" }) }));

import { requireAnyPermission, requireManager } from "@/server/organizations/service";
import { createPublicClient } from "@/server/supabase/public";
import { createClient } from "@/server/supabase/server";
import { hashToken } from "@/server/token";
import {
  createTvLink,
  endTvLink,
  getTv,
  getTvByLink,
  getTvSettings,
  reportAmountsRequest,
  saveTvSettings,
} from "@/server/tv/service";
import { inEnglish } from "../problems";
import { tv } from "./numbers";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const token = "x".repeat(43);
const settings = { organizationId, showRanking: true, showCompany: false, showAmounts: true, order: "net" } as const;
const rpc = vi.fn();
const publicRpc = vi.fn();
const single = vi.fn();
const eq = vi.fn(() => ({ single }));
const select = vi.fn(() => ({ eq }));

beforeEach(() => {
  vi.resetAllMocks();
  eq.mockReturnValue({ single });
  select.mockReturnValue({ eq });
  rpc.mockResolvedValue({ data: null, error: null });
  publicRpc.mockResolvedValue({ data: { status: "ok", ...tv }, error: null });
  vi.mocked(createClient).mockResolvedValue({ rpc, from: () => ({ select }) } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
  vi.mocked(createPublicClient).mockReturnValue({ rpc: publicRpc } as unknown as ReturnType<
    typeof createPublicClient
  >);
});

describe("settings and link", () => {
  it("are only for owners and managers", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getTvSettings(organizationId)).rejects.toThrow("404");
    await expect(saveTvSettings(settings)).rejects.toThrow("404");
    await expect(createTvLink({ organizationId })).rejects.toThrow("404");
    await expect(endTvLink({ organizationId })).rejects.toThrow("404");
    expect(requireManager).toHaveBeenCalledWith(organizationId);
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    [null, null],
    ["2026-12-28T22:30:00-03:00", "2026-12-29"],
  ])("with a link created at %j, says %j", async (link_created_at, linkCreatedOn) => {
    single.mockResolvedValue({
      data: { show_ranking: true, show_company: false, show_amounts: true, ranking_order: "net", link_created_at },
      error: null,
    });
    expect(await getTvSettings(organizationId)).toEqual({
      showRanking: true,
      showCompany: false,
      showAmounts: true,
      order: "net",
      linkCreatedOn,
    });
    expect(select).toHaveBeenCalledWith(expect.not.stringMatching(/token|channel|refusal/));
    expect(eq).toHaveBeenCalledWith("organization_id", organizationId);
  });

  it("saves the settings", async () => {
    expect(await saveTvSettings(settings)).toEqual({});
    expect(rpc).toHaveBeenCalledWith("set_tv_settings", {
      organization_id: organizationId,
      show_ranking: true,
      show_company: false,
      show_amounts: true,
      ranking_order: "net",
    });
  });

  it("explains both parts off, and throws other errors", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "SG026" } });
    expect(inEnglish((await saveTvSettings(settings)).error)).toEqual({
      errors: { parts: ["Show the ranking, the company, or both."] },
    });
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    await expect(saveTvSettings(settings)).rejects.toMatchObject({ code: "42501" });
    await expect(createTvLink({ organizationId })).rejects.toMatchObject({ code: "42501" });
    await expect(endTvLink({ organizationId })).rejects.toMatchObject({ code: "42501" });
  });

  it("creates a link with the address of the site, and only sends the hash to the database", async () => {
    const link = await createTvLink({ organizationId });
    expect(link).toMatch(/^https:\/\/sales\.example\/tv\/open\/[\w-]{43}$/);
    const newToken = link.slice(-43);
    expect(rpc.mock.calls).toEqual([
      ["create_tv_link", { organization_id: organizationId, token_hash: hashToken(newToken) }],
    ]);
  });

  it("ends the link", async () => {
    await endTvLink({ organizationId });
    expect(rpc).toHaveBeenCalledWith("end_tv_link", { organization_id: organizationId });
  });
});

describe("getTv", () => {
  const view = { order: "sales", amounts: true } as const;

  it("needs one of the two permissions", async () => {
    vi.mocked(requireAnyPermission).mockRejectedValue(new Error("404"));
    await expect(getTv(organizationId, view)).rejects.toThrow("404");
    expect(requireAnyPermission).toHaveBeenCalledWith(organizationId, [
      "view_ranking",
      "view_company_progress",
    ]);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("asks with the session of the user, for the view that they chose", async () => {
    rpc.mockResolvedValue({ data: tv, error: null });
    expect(await getTv(organizationId, view)).toEqual(tv);
    expect(rpc).toHaveBeenCalledWith("tv", {
      organization_id: organizationId,
      amounts: true,
      ranking_order: "sales",
    });
    expect(createPublicClient).not.toHaveBeenCalled();
  });

  it("gives the 404 page when the permissions were just removed, and throws other errors", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    await expect(getTv(organizationId, view)).rejects.toThrow("404");
    rpc.mockResolvedValue({ data: null, error: { code: "57014" } });
    await expect(getTv(organizationId, view)).rejects.toMatchObject({ code: "57014" });
  });
});

describe("getTvByLink", () => {
  it("asks without a session, and never for amounts", async () => {
    expect(await getTvByLink(token)).toMatchObject(tv);
    expect(publicRpc.mock.calls).toEqual([["tv_by_link", { token }]]);
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "short", `${token}x`])("is null for the token %j, without asking", async (bad) => {
    expect(await getTvByLink(bad)).toBeNull();
    expect(publicRpc).not.toHaveBeenCalled();
  });

  it("is null for an unknown link, and throws when the database fails", async () => {
    publicRpc.mockResolvedValue({ data: { status: "unknown" }, error: null });
    expect(await getTvByLink(token)).toBeNull();
    publicRpc.mockResolvedValue({ data: null, error: { code: "57014" } });
    await expect(getTvByLink(token)).rejects.toMatchObject({ code: "57014" });
  });
});

describe("reportAmountsRequest", () => {
  it.each([
    { data: { status: "refused" }, error: null },
    { data: null, error: { code: "57014" } },
  ])("asks for the amounts and ignores the answer %j", async (answer) => {
    publicRpc.mockResolvedValue(answer);
    expect(await reportAmountsRequest(token)).toBeUndefined();
    expect(publicRpc.mock.calls).toEqual([["tv_by_link", { token, amounts: true }]]);
  });

  it("does nothing without a token", async () => {
    await reportAmountsRequest(undefined);
    expect(publicRpc).not.toHaveBeenCalled();
  });
});
