"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { createFormat } from "@/lib/format";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { goalsTexts } from "@/texts/goals";
import { saveGoalsFormSchema } from "./schema";
import { saveGoals } from "./service";

/** Saves the goals of a month that changed, all or none of them. */
export async function saveGoalsAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(saveGoalsFormSchema, formData, language);
  if (form.state) {
    // The page checks each line while typing, so a problem in one has no field to go to.
    const problem = Object.entries(form.state.errors ?? {}).find(([name]) => name.startsWith("goals"));
    return { ...form.state, message: problem?.[1]?.[0] };
  }

  const texts = goalsTexts[language];
  const showCurrentGoals = () =>
    revalidatePath(`/org/${form.data.organizationId}/settings/goals`);

  const result = await saveGoals(form.data);
  switch (result.status) {
    case "saved":
      showCurrentGoals();
      return { success: texts.saved };
    case "below": {
      showCurrentGoals();
      const missing = createFormat(language).money(result.missing, result.currency);
      return { message: texts.below(missing), values: form.values };
    }
    case "failed":
      // Not when the month closed: without a month in the address, the page would open the next one.
      if (result.isOutdated) showCurrentGoals();
      return { ...tell(result.error, language), values: form.values };
  }
}
