"use server";

import { redirect } from "next/navigation";
import { withNext } from "@/lib/safe-next";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { signInSchema, signOutSchema, signUpSchema } from "./schema";
import * as auth from "./service";

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(signInSchema, formData);
  if (form.state) return form.state;

  const { error } = await auth.signIn(form.data);
  if (error) return { message: error, values: form.values };
  redirect(form.data.next);
}

export async function signUpAction(
  _: FormState & { sentTo?: string },
  formData: FormData,
): Promise<FormState & { sentTo?: string }> {
  const form = parseForm(signUpSchema, formData);
  if (form.state) return form.state;

  const { error } = await auth.signUp(form.data);
  if (error) return { message: error, values: form.values };
  return { sentTo: form.data.email };
}

export async function signOutAction(formData: FormData) {
  const { next } = signOutSchema.parse({ next: formData.get("next") });
  await auth.signOut();
  redirect(withNext("/sign-in", next));
}
