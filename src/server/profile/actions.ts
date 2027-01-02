"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { profileTexts } from "@/texts/profile";
import { saveProfileSchema } from "./schema";
import { saveProfile } from "./service";

/** With the name that was saved, also when the language was not. */
export type ProfileFormState = FormState & { savedName?: string };

export async function saveProfileAction(
  _: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const language = await getLanguage();
  const form = parseForm(saveProfileSchema, formData, language);
  if (form.state) return form.state;

  const { error, savedName } = await saveProfile(form.data);
  // Every page, because all of them have the language. Also after an error, because the menu shows
  // the name, which may have been saved.
  revalidatePath("/", "layout");
  if (error) return { ...tell(error, language), savedName, values: form.values };
  // In the language that was just saved.
  return { success: profileTexts[form.data.language].saved, savedName };
}
