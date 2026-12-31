import "server-only";
import type { z } from "zod";
import { createPublicClient } from "@/server/supabase/public";
import {
  EXTERNAL_ID_MESSAGE,
  ITEMS_MESSAGE,
  PRICE_MESSAGE,
  PRODUCT_CODE_MESSAGE,
  type FieldErrors,
  type webhookSaleSchema,
} from "./schema";

type WebhookSale = z.infer<typeof webhookSaleSchema>;

export type WebhookSaleResult =
  | { status: "recorded" | "duplicate"; number: number; day: string }
  | { status: "unauthorized" | "conflict" }
  | { status: "invalid"; fields: FieldErrors };

/** The messages of the schema, for a value that only the database refused. */
const ITEM_MESSAGES: Record<string, string> = {
  product_code: PRODUCT_CODE_MESSAGE,
  price: PRICE_MESSAGE,
};

/** Translates the error codes raised by record_webhook_sale; rethrows anything else. */
export function webhookSaleError(
  error: { code: string; details?: string; hint?: string },
  sale: WebhookSale | null,
): WebhookSaleResult {
  // The database gives the positions of the items with the problem. For example, "0,2".
  const onItems = (field: string, message: (code: string) => string): WebhookSaleResult => ({
    status: "invalid",
    fields: Object.fromEntries(
      (error.details ?? "").split(",").map((position) => [
        `items[${position}].${field}`,
        [message(sale?.items[Number(position)]?.product_code ?? "")],
      ]),
    ),
  });

  switch (error.code) {
    case "SG014":
      return { status: "unauthorized" };
    case "SG015":
      return {
        status: "invalid",
        fields: { currency: ["This is not the currency of the organization."] },
      };
    case "SG016":
      return {
        status: "invalid",
        fields: { seller_code: ["No seller of this organization has this code."] },
      };
    case "SG017":
      return { status: "conflict" };
    case "SG018":
      return {
        status: "invalid",
        fields: { seller_code: ["This seller does not have permission to record sales."] },
      };
    case "SG019":
      return { status: "invalid", fields: { external_id: [EXTERNAL_ID_MESSAGE] } };
    case "SG027":
      return { status: "invalid", fields: { items: [ITEMS_MESSAGE] } };
    case "SG028": {
      const field = error.hint ?? "";
      return onItems(field, () => ITEM_MESSAGES[field] ?? ITEMS_MESSAGE);
    }
    case "SG029":
      return onItems("product_code", (code) => `No product has the code "${code}".`);
    case "SG030":
      return onItems("product_code", (code) => `The product "${code}" is archived.`);
    case "SG031":
      return { status: "invalid", fields: { items: ["The total goes up to 9999999999.99."] } };
    case "SG041":
      return onItems("product_code", (code) => `The product "${code}" is repeated.`);
    default:
      throw error;
  }
}

/**
 * Records a sale for the organization of the token. The caller has no session: the database
 * checks the token instead of a user.
 *
 * `sale` is null for an invalid payload. The database then only checks the token, and the result is
 * "unauthorized" or "invalid", because the external id is missing.
 */
export async function recordWebhookSale(
  token: string,
  sale: WebhookSale | null,
): Promise<WebhookSaleResult> {
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("record_webhook_sale", { token, ...sale }).single();
  if (error) return webhookSaleError(error, sale);
  return {
    status: data.created ? "recorded" : "duplicate",
    number: data.number,
    day: data.sold_on,
  };
}
