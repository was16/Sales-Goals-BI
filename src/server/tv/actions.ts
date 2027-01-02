"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { integrationsTexts } from "@/texts/integrations";
import { tvLinkFormSchema, tvSettingsFormSchema } from "./schema";
import { createTvLink, endTvLink, saveTvSettings } from "./service";

export type TvLinkFormState = FormState & { link?: string };

/** Integrations, and the card of the link in Audit. */
function revalidateTvLink(organizationId: string) {
  revalidatePath(`/org/${organizationId}/settings/integrations`);
  revalidatePath(`/org/${organizationId}/audit`);
}

export async function saveTvSettingsAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(tvSettingsFormSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await saveTvSettings(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { success: integrationsTexts[language].tvSettingsSaved };
}

export async function createTvLinkAction(
  _: TvLinkFormState,
  formData: FormData,
): Promise<TvLinkFormState> {
  const language = await getLanguage();
  const form = parseForm(tvLinkFormSchema, formData, language);
  if (form.state) return form.state;

  const link = await createTvLink(form.data);
  revalidateTvLink(form.data.organizationId);
  return { link };
}

export async function endTvLinkAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(tvLinkFormSchema, formData, language);
  if (form.state) return form.state;

  await endTvLink(form.data);
  revalidateTvLink(form.data.organizationId);
  return {};
}
