"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { permissionsFormSchema } from "./schema";
import { setSellerPermissions } from "./service";

export async function savePermissionsAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(permissionsFormSchema, formData);
  if (form.state) return form.state;

  const { error } = await setSellerPermissions(form.data);
  if (error) return { message: error, values: form.values };

  revalidatePath(`/org/${form.data.organizationId}/settings/members`);
  // The webhook says who cannot record sales.
  revalidatePath(`/org/${form.data.organizationId}/settings/integrations`);
  return { success: "Permissions saved." };
}
