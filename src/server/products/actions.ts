"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/form-state";
import { parseForm } from "@/server/form";
import { archiveProductSchema, createProductSchema, updateProductSchema } from "./schema";
import { archiveProduct, createProduct, updateProduct } from "./service";

/** The list, and the form of a new sale. */
function revalidateProducts(organizationId: string) {
  revalidatePath(`/org/${organizationId}/settings/products`);
  revalidatePath(`/org/${organizationId}/sales`);
}

export async function createProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(createProductSchema, formData);
  if (form.state) return form.state;

  const refused = await createProduct(form.data);
  if (refused) return { ...refused, values: form.values };

  revalidateProducts(form.data.organizationId);
  return { success: `${form.data.name} created.` };
}

export async function updateProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(updateProductSchema, formData);
  if (form.state) return form.state;

  const refused = await updateProduct(form.data);
  if (refused) return { ...refused, values: form.values };

  revalidateProducts(form.data.organizationId);
  return { success: `${form.data.name} saved.` };
}

export async function archiveProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const form = parseForm(archiveProductSchema, formData);
  if (form.state) return form.state;

  const refused = await archiveProduct(form.data);
  if (refused) return { ...refused, values: form.values };

  revalidateProducts(form.data.organizationId);
  return { success: form.data.archived ? "Product archived." : "Product restored." };
}
