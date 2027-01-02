import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/service");
vi.mock("@/server/env", () => ({ env: () => ({ SITE_URL: "https://sales.example" }) }));
vi.mock("@/server/organizations/service");
vi.mock("@/server/supabase/server");

import { createInvitationSchema } from "@/server/invitations/schema";
import {
  acceptInvitation,
  createInvitation,
  invitationProblem,
  revokeInvitation,
} from "@/server/invitations/service";
import { requireOrganization } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { hashToken } from "@/server/token";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";

describe("createInvitationSchema", () => {
  it.each(["seller", "manager"])("accepts the role %s", (role) => {
    const input = { organizationId, email: "Ana@Example.com", role };
    expect(createInvitationSchema.parse(input)).toEqual({ organizationId, email: "ana@example.com", role });
  });

  it.each(["owner", "", "admin"])("rejects the role %j", (role) => {
    const result = createInvitationSchema.safeParse({ organizationId, email: "ana@example.com", role });
    expect(result.success).toBe(false);
  });
});

describe("the services", () => {
  const invitationId = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
  const create = () =>
    createInvitation({ organizationId, email: "ana@example.com", role: "seller" });
  const revoke = () => revokeInvitation({ organizationId, invitationId });
  const rpc = vi.fn();
  const signInAs = (role: "owner" | "manager") =>
    vi
      .mocked(requireOrganization)
      .mockResolvedValue({ role } as Awaited<ReturnType<typeof requireOrganization>>);

  beforeEach(() => {
    vi.resetAllMocks();
    signInAs("owner");
    rpc.mockResolvedValue({ data: null, error: null });
    // Without `from`: nothing is written straight in a table.
    vi.mocked(createClient).mockResolvedValue({ rpc } as unknown as Awaited<
      ReturnType<typeof createClient>
    >);
  });

  it("create an invitation with a function, which only gets the hash of the token", async () => {
    const link = await create();
    const token = link.split("/invite/")[1];
    expect(rpc.mock.calls).toEqual([
      [
        "create_invitation",
        {
          organization_id: organizationId,
          email: "ana@example.com",
          role: "seller",
          token_hash: hashToken(token),
        },
      ],
    ]);
  });

  it("revoke an invitation with a function", async () => {
    await revoke();
    expect(rpc.mock.calls).toEqual([
      ["revoke_invitation", { organization_id: organizationId, invitation_id: invitationId }],
    ]);
  });

  it("stop who is not the owner, and fail when the database does", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("down") });
    await expect(create()).rejects.toThrow("down");
    await expect(revoke()).rejects.toThrow("down");
    rpc.mockClear();
    signInAs("manager");
    await expect(create()).rejects.toThrow("Only owners");
    await expect(revoke()).rejects.toThrow("Only owners");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("put a name without a visible character on its field", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "SG045", details: "display_name" } });
    const result = await acceptInvitation({ token: "t", displayName: "Ana" });
    expect("error" in result && inEnglish(result.error)).toEqual({
      errors: { displayName: ["Use at least one visible character."] },
    });
  });
});

describe("invitationProblem", () => {
  it("translates database errors", () => {
    expect(invitationProblem({ code: "SG001", details: null })).toEqual({ problem: "invalid" });
    expect(invitationProblem({ code: "SG002", details: organizationId })).toEqual({
      problem: "already_member",
      organizationId,
    });
  });

  it("rethrows errors it does not know", () => {
    const error = { code: "57014", details: null };
    expect(() => invitationProblem(error)).toThrow();
  });
});
