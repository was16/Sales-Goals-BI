"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { permissionsTexts } from "@/texts/permissions";
import { permissionsFormSchema } from "./schema";
import { setSellerPermissions } from "./service";

export async function savePermissionsAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(permissionsFormSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await setSellerPermissions(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidatePath(`/org/${form.data.organizationId}/settings/members`);
  // The webhook says who cannot record sales.
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { success: permissionsTexts[language].saved };
}
