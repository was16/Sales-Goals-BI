import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { env } from "@/server/env";
import type { Database } from "@/types/database";
import {
  AMOUNT_MESSAGE,
  EXTERNAL_ID_MESSAGE,
  type FieldErrors,
  type webhookSaleSchema,
} from "./schema";

export type WebhookSaleResult =
  | { status: "recorded" | "duplicate"; number: number; day: string }
  | { status: "unauthorized" | "conflict" }
  | { status: "invalid"; fields: FieldErrors };

/** Translates the error codes raised by record_webhook_sale; rethrows anything else. */
export function webhookSaleError(error: { code: string }): WebhookSaleResult {
  switch (error.code) {
    case "SG005":
      return { status: "invalid", fields: { amount: [AMOUNT_MESSAGE] } };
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
  sale: z.infer<typeof webhookSaleSchema> | null,
): Promise<WebhookSaleResult> {
  const supabase = createClient<Database>(
    env().NEXT_PUBLIC_SUPABASE_URL,
    env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    // Without these, every call would leave a timer running in the server.
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data, error } = await supabase.rpc("record_webhook_sale", { token, ...sale }).single();
  if (error) return webhookSaleError(error);
  return {
    status: data.created ? "recorded" : "duplicate",
    number: data.number,
    day: data.sold_on,
  };
}
