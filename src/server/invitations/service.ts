import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { requireUser } from "@/server/auth/service";
import { env } from "@/server/env";
import { VISIBLE_MESSAGE } from "@/server/organizations/schema";
import { requireOrganization } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { createToken, hashToken } from "@/server/token";
import type { acceptInvitationSchema, createInvitationSchema, revokeInvitationSchema } from "./schema";

export type InvitationProblem =
  | { problem: "invalid" }
  | { problem: "already_member"; organizationId: string };

/** Translates the error codes raised by private.usable_invitation; rethrows anything else. */
export function invitationProblem(error: { code: string; details: string | null }): InvitationProblem {
  if (error.code === "SG001") return { problem: "invalid" };
  if (error.code === "SG002" && error.details) {
    return { problem: "already_member", organizationId: error.details };
  }
  throw error;
}

async function requireOwner(organizationId: string) {
  const { role } = await requireOrganization(organizationId);
  if (role !== "owner") throw new Error("Only owners can manage invitations.");
}

/** Pending and expired invitations. */
export async function listOpenInvitations(organizationId: string) {
  await requireOwner(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invitations")
    .select("id, email, role, expires_at")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const now = Date.now();
  return data.map(({ expires_at, ...invitation }) => ({
    ...invitation,
    expiresAt: expires_at,
    expired: Date.parse(expires_at) <= now,
  }));
}

/** Creates an invitation, replacing an open one for the same email. Returns its one-time link. */
export async function createInvitation({
  organizationId,
  email,
  role,
}: z.infer<typeof createInvitationSchema>) {
  await requireOwner(organizationId);
  const supabase = await createClient();
  const token = createToken();
  const { error } = await supabase.rpc("create_invitation", {
    organization_id: organizationId,
    email,
    role,
    token_hash: hashToken(token),
  });
  if (error) throw error;

  return new URL(`/invite/${token}`, env().SITE_URL).toString();
}

export async function revokeInvitation({
  organizationId,
  invitationId,
}: z.infer<typeof revokeInvitationSchema>) {
  await requireOwner(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invitation", {
    organization_id: organizationId,
    invitation_id: invitationId,
  });
  if (error) throw error;
}

export async function previewInvitation(token: string) {
  await requireUser(`/invite/${token}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("preview_invitation", { token }).single();
  if (error) return invitationProblem(error);
  return { organizationName: data.organization_name, role: data.role };
}

export async function acceptInvitation({
  token,
  displayName,
}: z.infer<typeof acceptInvitationSchema>): Promise<
  InvitationProblem | { organizationId: string; problem?: never } | { error: Problem; problem?: never }
> {
  await requireUser(`/invite/${token}`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { token, display_name: displayName });
  // Only if the database refuses what the schema accepted.
  if (error?.code === "SG045") {
    return { error: { errors: { displayName: [{ sentence: VISIBLE_MESSAGE }] } } };
  }
  if (error) return invitationProblem(error);
  return { organizationId: data };
}
