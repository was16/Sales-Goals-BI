"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { organizationHome } from "@/lib/paths";
import { parseForm } from "@/server/form";
import {
  companyDetailsSchema,
  createOrganizationSchema,
  setCurrencySchema,
  setTimeZoneSchema,
} from "./schema";
import { createOrganization, setCompanyDetails, setCurrency, setTimeZone } from "./service";

export async function createOrganizationAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(createOrganizationSchema, formData);
  if (form.state) return form.state;

  const result = await createOrganization(form.data);
  if (result.error !== undefined) return { errors: { timeZone: [result.error] }, values: form.values };
  redirect(organizationHome(result.organizationId));
}

export async function setCompanyDetailsAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(companyDetailsSchema, formData);
  if (form.state) return form.state;

  const { error } = await setCompanyDetails(form.data);
  if (error) return { message: error, values: form.values };
  // The whole layout, because the menu shows the name.
  revalidatePath("/org/[orgId]", "layout");
  return { success: "Company details saved." };
}

export async function setCurrencyAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(setCurrencySchema, formData);
  if (form.state) return form.state;

  const { error } = await setCurrency(form.data);
  if (error) return { errors: { currency: [error] }, values: form.values };
  // The whole layout, because the currency appears on more than one page.
  revalidatePath("/org/[orgId]", "layout");
  return {};
}

export async function setTimeZoneAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(setTimeZoneSchema, formData);
  if (form.state) return form.state;

  const { error } = await setTimeZone(form.data);
  if (error) return { errors: { timeZone: [error] }, values: form.values };
  revalidatePath("/org/[orgId]", "layout");
  return {};
}
