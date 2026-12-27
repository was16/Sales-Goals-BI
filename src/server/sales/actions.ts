"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import {
  cancelReturnSchema,
  cancelSaleSchema,
  findSaleSchema,
  recordSaleSchema,
  returnSaleSchema,
} from "./schema";
import { cancelReturn, cancelSale, getSale, recordSale, returnSale } from "./service";

/** The list and the page of every sale. */
function revalidateSales() {
  revalidatePath("/org/[orgId]/sales", "layout");
}

export async function recordSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(recordSaleSchema, formData);
  if (form.state) return form.state;

  const result = await recordSale(form.data);
  if (result.error !== undefined) return { message: result.error, values: form.values };

  revalidateSales();
  // The sale is not in the list when another month or page is open.
  return { success: `Sale #${result.number} recorded.` };
}

export async function cancelSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(cancelSaleSchema, formData);
  if (form.state) return form.state;

  const { error } = await cancelSale(form.data);
  if (error) return { message: error, values: form.values };

  revalidateSales();
  return {};
}

export async function returnSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(returnSaleSchema, formData);
  if (form.state) return form.state;

  const { error } = await returnSale(form.data);
  if (error) return { message: error, values: form.values };

  revalidateSales();
  return {};
}

export async function cancelReturnAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(cancelReturnSchema, formData);
  if (form.state) return form.state;

  const { error } = await cancelReturn(form.data);
  if (error) return { message: error, values: form.values };

  revalidateSales();
  return {};
}

export async function findSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(findSaleSchema, formData);
  if (form.state) return form.state;

  const { organizationId, number } = form.data;
  if (!(await getSale(organizationId, number))) {
    return { errors: { number: ["This sale was not found."] }, values: form.values };
  }
  redirect(`/org/${organizationId}/sales/${number}`);
}
