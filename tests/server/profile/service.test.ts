import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/service");
vi.mock("@/server/language");
vi.mock("@/server/organizations/service");
vi.mock("@/server/supabase/server");

import { requireUser } from "@/server/auth/service";
import { getLanguage } from "@/server/language";
import { requireOrganization } from "@/server/organizations/service";
import { getProfile, saveProfile } from "@/server/profile/service";
import { createClient } from "@/server/supabase/server";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
/** What was called, in order. */
let calls: unknown[][];
const answers = { rpc: vi.fn(), updateUser: vi.fn(), refreshSession: vi.fn() };
const down = { error: { code: "unexpected_failure", message: "down" } };

beforeEach(() => {
  vi.resetAllMocks();
  calls = [];
  const spy =
    (name: keyof typeof answers) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args]);
      return answers[name]();
    };
  for (const answer of Object.values(answers)) answer.mockReturnValue({ error: null });
  vi.mocked(createClient).mockResolvedValue({
    rpc: spy("rpc"),
    auth: { updateUser: spy("updateUser"), refreshSession: spy("refreshSession") },
  } as unknown as Awaited<ReturnType<typeof createClient>>);
  // The saved name is another one: somebody changed it in another tab.
  vi.mocked(requireOrganization).mockResolvedValue({
    id: organizationId,
    name: "Aurora",
    displayName: "Ana of another tab",
  } as Awaited<ReturnType<typeof requireOrganization>>);
});

const save = (name: string) =>
  saveProfile({ organizationId, name, shownName: "Ana", language: "pt-BR" });
const LANGUAGE_CALLS = [["updateUser", { data: { language: "pt-BR" } }], ["refreshSession"]];
const NAME_CALL = ["rpc", "set_my_name", { display_name: "Ana Souza" }];

describe("saveProfile", () => {
  it("does not send the name that the page showed, also when the saved one is another", async () => {
    expect(await save("Ana")).toEqual({ savedName: "Ana" });
    expect(calls).toEqual(LANGUAGE_CALLS);
  });

  it("saves a new name once, then the language, and then renews the session", async () => {
    expect(await save("Ana Souza")).toEqual({ savedName: "Ana Souza" });
    expect(calls).toEqual([NAME_CALL, ...LANGUAGE_CALLS]);
  });

  it.each([
    ["updateUser", "Ana Souza", "Your name was saved, but the language could not be changed here. Try again."],
    ["refreshSession", "Ana Souza", "Your name was saved, but the language could not be changed here. Try again."],
    ["updateUser", "Ana", "The language could not be changed here. Try again."],
    ["refreshSession", "Ana", "The language could not be changed here. Try again."],
  ] as const)("says what was saved when %s fails, with the name %s", async (call, name, message) => {
    answers[call].mockReturnValue(down);
    const { error, savedName } = await save(name);
    expect(inEnglish(error)).toEqual({ message });
    expect(savedName).toBe(name);
    expect(calls.filter(([made]) => made === "refreshSession")).toHaveLength(
      call === "updateUser" ? 0 : 1,
    );
  });

  it.each([
    ["SG044", "Use 2 to 80 characters."],
    ["SG045", "Use at least one visible character."],
  ])("stops at a name that the database refuses with %s", async (code, message) => {
    answers.rpc.mockReturnValue({ error: { code } });
    const { error, savedName } = await save("Ana Souza");
    expect(inEnglish(error)).toEqual({ errors: { name: [message] } });
    expect(savedName).toBeUndefined();
    expect(calls).toEqual([NAME_CALL]);
  });

  it("throws other errors of the database, before the language", async () => {
    answers.rpc.mockReturnValue({ error: { code: "XX000" } });
    await expect(save("Ana Souza")).rejects.toEqual({ code: "XX000" });
    expect(calls).toEqual([NAME_CALL]);
  });
});

describe("access", () => {
  it("is a 404 for who is not a member, before anything else", async () => {
    vi.mocked(requireOrganization).mockRejectedValue(new Error("404"));
    await expect(save("Ana Souza")).rejects.toThrow("404");
    await expect(getProfile(organizationId)).rejects.toThrow("404");
    expect(requireOrganization).toHaveBeenCalledWith(organizationId);
    expect(createClient).not.toHaveBeenCalled();
  });
});

it("getProfile gives the name of the organization, the email and the language of now", async () => {
  vi.mocked(requireUser).mockResolvedValue({ id: "u1", email: "ana@example.com", language: null });
  vi.mocked(getLanguage).mockResolvedValue("pt-BR");
  expect(await getProfile(organizationId)).toEqual({
    name: "Ana of another tab",
    email: "ana@example.com",
    language: "pt-BR",
  });
});
