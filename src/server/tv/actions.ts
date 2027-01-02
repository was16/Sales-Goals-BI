"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { tvLinkFormSchema, tvSettingsFormSchema } from "./schema";
import { createTvLink, endTvLink, saveTvSettings } from "./service";

export type TvLinkFormState = FormState & { link?: string };

/** Integrations, and the card of the link in Audit. */
function revalidateTvLink(organizationId: string) {
  revalidatePath(`/org/${organizationId}/settings/integrations`);
  revalidatePath(`/org/${organizationId}/audit`);
}

export async function saveTvSettingsAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(tvSettingsFormSchema, formData);
  if (form.state) return form.state;

  const { error } = await saveTvSettings(form.data);
  if (error) return { errors: { parts: [error] }, values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { success: "TV settings saved." };
}

export async function createTvLinkAction(
  _: TvLinkFormState,
  formData: FormData,
): Promise<TvLinkFormState> {
  const form = parseForm(tvLinkFormSchema, formData);
  if (form.state) return form.state;

  const link = await createTvLink(form.data);
  revalidateTvLink(form.data.organizationId);
  return { link };
}

export async function endTvLinkAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(tvLinkFormSchema, formData);
  if (form.state) return form.state;

  await endTvLink(form.data);
  revalidateTvLink(form.data.organizationId);
  return {};
}
