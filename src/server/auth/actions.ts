"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withNext } from "@/lib/safe-next";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { signInSchema, signOutSchema, signUpSchema } from "./schema";
import * as auth from "./service";

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(signInSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await auth.signIn(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  // Every page, because all of them have the language, which can be another one for this person.
  revalidatePath("/", "layout");
  redirect(form.data.next);
}

export async function signUpAction(
  _: FormState & { sentTo?: string },
  formData: FormData,
): Promise<FormState & { sentTo?: string }> {
  const language = await getLanguage();
  const form = parseForm(signUpSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await auth.signUp(form.data, language);
  if (error) return { ...tell(error, language), values: form.values };
  return { sentTo: form.data.email };
}

export async function signOutAction(formData: FormData) {
  const { next } = signOutSchema.parse({ next: formData.get("next") });
  await auth.signOut();
  // From now on, the language is the one of the browser.
  revalidatePath("/", "layout");
  redirect(withNext("/sign-in", next));
}
