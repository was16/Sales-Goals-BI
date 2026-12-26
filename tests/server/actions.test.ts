import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/service");
vi.mock("@/server/organizations/service");
vi.mock("@/server/invitations/service");

import * as authActions from "@/server/auth/actions";
import * as auth from "@/server/auth/service";
import * as invitationActions from "@/server/invitations/actions";
import * as invitations from "@/server/invitations/service";
import * as organizationActions from "@/server/organizations/actions";
import * as organizations from "@/server/organizations/service";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

beforeEach(() => vi.clearAllMocks());

describe("server actions stop invalid input before the service", () => {
  it("signInAction", async () => {
    const state = await authActions.signInAction({}, form({ email: "nope", password: "" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["email", "password"]);
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it("signUpAction, without echoing the password", async () => {
    const state = await authActions.signUpAction({}, form({ email: "ana@example.com", password: "short" }));
    expect(state.errors?.password).toBeDefined();
    expect(state.values).toEqual({ email: "ana@example.com" });
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("createOrganizationAction", async () => {
    const state = await organizationActions.createOrganizationAction({}, form({ name: "x" }));
    expect(Object.keys(state.errors ?? {})).toEqual(["name", "displayName"]);
    expect(organizations.createOrganization).not.toHaveBeenCalled();
  });

  it("createInvitationAction", async () => {
    const input = { organizationId: "1", email: "ana@example.com", role: "owner" };
    const state = await invitationActions.createInvitationAction({}, form(input));
    expect(Object.keys(state.errors ?? {})).toEqual(["organizationId", "role"]);
    expect(invitations.createInvitation).not.toHaveBeenCalled();
  });

  it("revokeInvitationAction", async () => {
    await expect(invitationActions.revokeInvitationAction(form({ invitationId: "1" }))).rejects.toThrow();
    expect(invitations.revokeInvitation).not.toHaveBeenCalled();
  });

  it("acceptInvitationAction", async () => {
    const state = await invitationActions.acceptInvitationAction({}, form({ token: "t", displayName: " " }));
    expect(state.errors?.displayName).toBeDefined();
    expect(invitations.acceptInvitation).not.toHaveBeenCalled();
  });
});
