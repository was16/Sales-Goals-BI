"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { goalFormSchema } from "./schema";
import { removeGoal, setGoal } from "./service";

/** Saves or removes one goal, depending on the button. */
export async function goalFormAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(goalFormSchema, formData);
  if (form.state) return form.state;

  const { error } =
    form.data.intent === "save" ? await setGoal(form.data) : await removeGoal(form.data);
  if (error) return { message: error, values: form.values };

  revalidatePath(`/org/${form.data.organizationId}/goals`);
  return {};
}
