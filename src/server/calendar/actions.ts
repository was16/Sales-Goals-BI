"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { calendarTexts } from "@/texts/calendar";
import { addDateFormSchema, removeDateFormSchema, workWeekFormSchema } from "./schema";
import { addDate, removeDate, setWorkWeek } from "./service";

export async function setWorkWeekAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(workWeekFormSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await setWorkWeek(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return { success: calendarTexts[language].workingDaysSaved };
}

export async function addDateAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(addDateFormSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await addDate(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return { success: calendarTexts[language].dateAdded };
}

export async function removeDateAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(removeDateFormSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await removeDate(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  revalidatePath(`/org/${form.data.organizationId}/settings/company/calendar`);
  return {};
}
