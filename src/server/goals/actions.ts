"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { saveGoalsFormSchema } from "./schema";
import { saveGoals } from "./service";

/** Saves the goals of a month that changed, all or none of them. */
export async function saveGoalsAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(saveGoalsFormSchema, formData);
  if (form.state) {
    // The page checks each line while typing, so a problem in one has no field to go to.
    const problem = Object.entries(form.state.errors ?? {}).find(([name]) => name.startsWith("goals"));
    return { ...form.state, message: problem?.[1]?.[0] };
  }

  const { error, isOutdated } = await saveGoals(form.data);
  // Not when the month closed: without a month in the address, the page would open the next one.
  if (!error || isOutdated) revalidatePath(`/org/${form.data.organizationId}/settings/goals`);
  return error ? { message: error, values: form.values } : { success: "Goals saved." };
}
