"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { createTokenSchema, revokeTokenSchema } from "./schema";
import { createWebhookToken, revokeWebhookToken } from "./service";

export type TokenFormState = FormState & { created?: { label: string; token: string } };

export async function createTokenAction(
  _: TokenFormState,
  formData: FormData,
): Promise<TokenFormState> {
  const form = parseForm(createTokenSchema, formData);
  if (form.state) return form.state;

  const token = await createWebhookToken(form.data);
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { created: { label: form.data.label, token } };
}

export async function revokeTokenAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(revokeTokenSchema, formData);
  if (form.state) return form.state;

  const { error } = await revokeWebhookToken(form.data);
  if (error) return { message: error, values: form.values };

  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return {};
}
