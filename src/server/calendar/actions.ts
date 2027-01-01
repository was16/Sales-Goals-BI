"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { addDateFormSchema, removeDateFormSchema, workWeekFormSchema } from "./schema";
import { addDate, removeDate, setWorkWeek } from "./service";

export async function setWorkWeekAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(workWeekFormSchema, formData);
  if (form.state) return form.state;

  const { error } = await setWorkWeek(form.data);
  if (error) return { errors: { [error.field]: [error.message] }, values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return { success: "Working days saved." };
}

export async function addDateAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(addDateFormSchema, formData);
  if (form.state) return form.state;

  const { error } = await addDate(form.data);
  if (error) return { errors: { [error.field]: [error.message] }, values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return { success: "Date added." };
}

export async function removeDateAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(removeDateFormSchema, formData);
  if (form.state) return form.state;

  const { error } = await removeDate(form.data);
  if (error) return { errors: { [error.field]: [error.message] }, values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return {};
}
