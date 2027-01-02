"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm, tell } from "@/server/form";
import { getLanguage } from "@/server/language";
import { productsTexts } from "@/texts/products";
import { archiveProductSchema, createProductSchema, updateProductSchema } from "./schema";
import { archiveProduct, createProduct, updateProduct } from "./service";

/** The list, and the form of a new sale. */
function revalidateProducts(organizationId: string) {
  revalidatePath(`/org/${organizationId}/settings/products`);
  revalidatePath(`/org/${organizationId}/sales`);
}

export async function createProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(createProductSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await createProduct(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateProducts(form.data.organizationId);
  return { success: productsTexts[language].created(form.data.name) };
}

export async function updateProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(updateProductSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await updateProduct(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateProducts(form.data.organizationId);
  return { success: productsTexts[language].saved(form.data.name) };
}

export async function archiveProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const language = await getLanguage();
  const form = parseForm(archiveProductSchema, formData, language);
  if (form.state) return form.state;

  const { error } = await archiveProduct(form.data);
  if (error) return { ...tell(error, language), values: form.values };

  revalidateProducts(form.data.organizationId);
  const texts = productsTexts[language];
  return { success: form.data.archived ? texts.archived : texts.restored };
}
