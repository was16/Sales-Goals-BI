"use server";

import { revalidatePath } from "next/cache";
import type { FindSaleState, FormState, RecordSaleState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import {
  cancelReturnSchema,
  cancelSaleSchema,
  findSaleSchema,
  recordSaleSchema,
  returnSaleSchema,
} from "./schema";
import { cancelReturn, cancelSale, findSale, recordSale, returnSale } from "./service";

/** The list and the page of every sale. */
function revalidateSales() {
  revalidatePath("/org/[orgId]/sales", "layout");
}

export async function recordSaleAction(
  _: RecordSaleState,
  formData: FormData,
): Promise<RecordSaleState> {
  const language = await getLanguage();
  const form = parseForm(recordSaleSchema, formData, language);
  if (form.state) return form.state;

  const result = await recordSale(form.data);
  if (result.error) return { ...tell(result.error, language), values: form.values };

  revalidateSales();
  // The sale is not in the list when another month or page is open.
  return { number: result.number };
}

export async function cancelSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(cancelSaleSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await cancelSale(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateSales();
  return {};
}

export async function returnSaleAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(returnSaleSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await returnSale(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateSales();
  return {};
}

export async function cancelReturnAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(cancelReturnSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await cancelReturn(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateSales();
  return {};
}

/** The page opens the sale, so that it appears over the list. */
export async function findSaleAction(_: FindSaleState, formData: FormData): Promise<FindSaleState> {
  const language = await getLanguage();
  const form = parseForm(findSaleSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await findSale(form.data);
  if (error) return { ...tell(error, language), values: form.values };
  return { number: form.data.number };
}
