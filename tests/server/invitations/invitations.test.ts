import { describe, expect, it } from "vitest";
import { createInvitationSchema } from "@/server/invitations/schema";
import { invitationProblem } from "@/server/invitations/service";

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
