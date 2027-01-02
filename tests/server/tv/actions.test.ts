import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/language", () => ({ getLanguage: vi.fn() }));
vi.mock("@/server/tv/service");

import { revalidatePath } from "next/cache";
import { getLanguage } from "@/server/language";
import { createTvLinkAction, endTvLinkAction, saveTvSettingsAction } from "@/server/tv/actions";
import { createTvLink, endTvLink, saveTvSettings } from "@/server/tv/service";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const integrationsPage = `/org/${organizationId}/settings/integrations`;
const auditPage = `/org/${organizationId}/audit`;

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getLanguage).mockResolvedValue("en");
});

describe("invalid input stops before the service", () => {
  it("saveTvSettingsAction", async () => {
    const state = await saveTvSettingsAction({}, form({ organizationId: "1", order: "name" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "order"]);
    expect(saveTvSettings).not.toHaveBeenCalled();
  });

  it("saveTvSettingsAction, with both parts off", async () => {
    const state = await saveTvSettingsAction({}, form({ organizationId, order: "goal" }));
    expect(state.errors).toEqual({ parts: ["Show the ranking, the company, or both."] });
    expect(saveTvSettings).not.toHaveBeenCalled();
  });

  it("the actions of the link", async () => {
    for (const action of [createTvLinkAction, endTvLinkAction]) {
      const state = await action({}, form({ organizationId: "1" }));
      expect(Object.keys(state.errors ?? {})).toEqual(["organizationId"]);
    }
    expect(createTvLink).not.toHaveBeenCalled();
    expect(endTvLink).not.toHaveBeenCalled();
  });
});

describe("saveTvSettingsAction", () => {
  const input = { organizationId, showCompany: "on", order: "sales" };

  it("saves what is marked", async () => {
    vi.mocked(saveTvSettings).mockResolvedValue({});
    expect(await saveTvSettingsAction({}, form(input))).toEqual({ success: "TV settings saved." });
    expect(saveTvSettings).toHaveBeenCalledWith({
      organizationId,
      showRanking: false,
      showCompany: true,
      showAmounts: false,
      order: "sales",
    });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[integrationsPage]]);
  });

  it("shows an error of the database", async () => {
    const sentence = "Show the ranking, the company, or both.";
    vi.mocked(saveTvSettings).mockResolvedValue({ error: { errors: { parts: [{ sentence }] } } });
    expect(await saveTvSettingsAction({}, form(input))).toEqual({
      errors: { parts: [sentence] },
      values: input,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("answers in Portuguese", async () => {
    vi.mocked(getLanguage).mockResolvedValue("pt-BR");
    vi.mocked(saveTvSettings).mockResolvedValue({});
    expect(await saveTvSettingsAction({}, form(input))).toEqual({
      success: "Configurações da TV salvas.",
    });
    expect(await saveTvSettingsAction({}, form({ organizationId, order: "goal" }))).toMatchObject({
      errors: { parts: ["Mostre o ranking, a empresa ou os dois."] },
    });
  });
});

describe("the link", () => {
  it("is returned once, when it is created", async () => {
    vi.mocked(createTvLink).mockResolvedValue("the-link");
    expect(await createTvLinkAction({}, form({ organizationId }))).toEqual({ link: "the-link" });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[integrationsPage], [auditPage]]);
  });

  it("is turned off", async () => {
    expect(await endTvLinkAction({ message: "old" }, form({ organizationId }))).toEqual({});
    expect(endTvLink).toHaveBeenCalledWith({ organizationId });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[integrationsPage], [auditPage]]);
  });
});
