"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { createTokenSchema, revokeTokenSchema } from "./schema";
import { createWebhookToken, revokeWebhookToken } from "./service";

export type TokenFormState = FormState & { created?: { label: string; token: string } };

export async function createTokenAction(
  _: TokenFormState,
  formData: FormData,
): Promise<TokenFormState> {
  const language = await getLanguage();
  const form = parseForm(createTokenSchema, formData, language);
  if (form.state) return form.state;

  const token = await createWebhookToken(form.data);
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { created: { label: form.data.label, token } };
}

export async function revokeTokenAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(revokeTokenSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await revokeWebhookToken(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return {};
}
