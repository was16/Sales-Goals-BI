"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { organizationHome } from "@/lib/paths";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { acceptInvitationSchema, createInvitationSchema, revokeInvitationSchema } from "./schema";
import * as invitations from "./service";

export type InviteFormState = FormState & { invited?: { email: string; link: string } };

export async function createInvitationAction(
  _: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const language = await getLanguage();
  const form = parseForm(createInvitationSchema, formData, language);
  if (form.state) return form.state;

  const link = await invitations.createInvitation(form.data);
  revalidatePath(`/org/${form.data.organizationId}/settings/members`);
  return { invited: { email: form.data.email, link } };
}

export async function revokeInvitationAction(formData: FormData) {
  const input = revokeInvitationSchema.parse(Object.fromEntries(formData));
  await invitations.revokeInvitation(input);
  revalidatePath(`/org/${input.organizationId}/settings/members`);
}

export async function acceptInvitationAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(acceptInvitationSchema, formData, language);
  if (form.state) return form.state;

  const result = await invitations.acceptInvitation(form.data);
  // The page explains the problem: it checks the invitation again on every visit.
  if (result.problem) redirect(`/invite/${encodeURIComponent(form.data.token)}`);
  if ("error" in result) return { ...tell(result.error, language), values: form.values };
  redirect(organizationHome(result.organizationId));
}
