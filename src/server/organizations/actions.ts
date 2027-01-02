"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { organizationHome } from "@/lib/paths";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { settingsTexts } from "@/texts/settings";
import {
  companyDetailsSchema,
  createOrganizationSchema,
  setCurrencySchema,
  setTimeZoneSchema,
} from "./schema";
import { createOrganization, setCompanyDetails, setCurrency, setTimeZone } from "./service";

export async function createOrganizationAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(createOrganizationSchema, formData, language);
  if (form.state) return form.state;

  const result = await createOrganization(form.data);
  if (result.error) return { ...tell(result.error, language), values: form.values };
  redirect(organizationHome(result.organizationId));
}

export async function setCompanyDetailsAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(companyDetailsSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await setCompanyDetails(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  // The whole layout, because the menu shows the name.
  revalidatePath("/org/[orgId]", "layout");
  return { success: settingsTexts[language].detailsSaved };
}

export async function setCurrencyAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(setCurrencySchema, formData, language);
  if (form.state) return form.state;

  const { error } = await setCurrency(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  // The whole layout, because the currency appears on more than one page.
  revalidatePath("/org/[orgId]", "layout");
  return {};
}

export async function setTimeZoneAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(setTimeZoneSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await setTimeZone(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  revalidatePath("/org/[orgId]", "layout");
  return {};
}
