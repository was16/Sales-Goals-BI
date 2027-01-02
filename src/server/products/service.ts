import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { AMOUNT_MESSAGE } from "@/server/amount";
import { requireManager, requirePermission } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { Message } from "@/texts/messages";
import {
  CODE_MESSAGE,
  NAME_MESSAGE,
  type archiveProductSchema,
  type createProductSchema,
  type updateProductSchema,
} from "./schema";

/** Translates the error codes about products; rethrows anything else. */
export function productError(error: { code: string }): Problem {
  const onField = (field: string, sentence: Message): Problem => ({
    errors: { [field]: [{ sentence }] },
  });

  switch (error.code) {
    case "42501":
      return { message: { sentence: "You no longer have permission to do this." } };
    case "SG005":
      return onField("price", AMOUNT_MESSAGE);
    case "SG035":
      return onField("name", "Another product has this name.");
    case "SG036":
      return onField("code", "Another product has this code.");
    case "SG037":
      return {
        message: {
          sentence: "An organization can have up to 1,000 products, archived ones included.",
        },
      };
    case "SG038":
      return { message: { sentence: "This product was not found." } };
    case "SG039":
      return onField("name", NAME_MESSAGE);
    case "SG040":
      return onField("code", CODE_MESSAGE);
    default:
      throw error;
  }
}

/** The whole list, by name, with the active ones first. */
export async function getProducts(organizationId: string) {
  const { currency } = await requireManager(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, code, price, archived_at")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;

  return {
    currency,
    products: data
      .map(({ archived_at, ...product }) => ({ ...product, archived: archived_at !== null }))
      // Sorting keeps the order of equal items, so each part stays by name.
      .sort((a, b) => Number(a.archived) - Number(b.archived)),
  };
}

/** For the Sales page: every product, by name. The form of a new sale only offers the active ones. */
export async function getProductChoices(organizationId: string) {
  await requirePermission(organizationId, "record_sales");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, price, archived_at")
    .eq("organization_id", organizationId)
    .order("name");
  if (error) throw error;
  return data.map(({ archived_at, ...product }) => ({ ...product, archived: archived_at !== null }));
}

export async function createProduct({
  organizationId,
  name,
  price,
  code,
}: z.infer<typeof createProductSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_product", {
    organization_id: organizationId,
    name,
    price,
    code,
  });
  return error ? { error: productError(error) } : {};
}

export async function updateProduct({
  organizationId,
  productId,
  name,
  price,
  code,
}: z.infer<typeof updateProductSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_product", {
    organization_id: organizationId,
    product_id: productId,
    name,
    price,
    code,
  });
  return error ? { error: productError(error) } : {};
}

export async function archiveProduct({
  organizationId,
  productId,
  archived,
}: z.infer<typeof archiveProductSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_product_archived", {
    organization_id: organizationId,
    product_id: productId,
    archived,
  });
  return error ? { error: productError(error) } : {};
}
