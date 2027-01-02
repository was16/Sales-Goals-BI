import "server-only";
import type { z } from "zod";
import { countText } from "@/lib/count";
import { formatDay } from "@/lib/day";
import { env } from "@/server/env";
import { requireManager, requireOwner } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { createToken, hashToken } from "@/server/token";
import { getTvSettings } from "@/server/tv/service";
import type { createTokenSchema, revokeTokenSchema } from "./schema";

/** The day of an instant in UTC. */
const toDay = (instant: string) => new Date(instant).toISOString().slice(0, "YYYY-MM-DD".length);

/** What the owner needs to connect another system. */
export async function getIntegrations(organizationId: string) {
  const { currency } = await requireOwner(organizationId);
  const supabase = await createClient();
  const [tokens, sellers, products] = await Promise.all([
    supabase
      .from("webhook_tokens")
      .select("id, label, created_at, revoked_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("memberships")
      .select("id, display_name, seller_codes(code), seller_permissions(permission)")
      .eq("organization_id", organizationId)
      .eq("role", "seller")
      .order("display_name"),
    supabase
      .from("products")
      .select("code, price")
      .eq("organization_id", organizationId)
      .is("archived_at", null)
      .order("name")
      .limit(1),
  ]);
  if (tokens.error) throw tokens.error;
  if (sellers.error) throw sellers.error;
  if (products.error) throw products.error;

  return {
    currency,
    /** The first active product, for the example. */
    product: products.data[0] ?? null,
    webhookUrl: new URL("/api/webhooks/sales", env().SITE_URL).toString(),
    tokens: tokens.data
      .map(({ id, label, created_at, revoked_at }) => ({
        id,
        label,
        createdOn: toDay(created_at),
        revokedOn: revoked_at === null ? null : toDay(revoked_at),
      }))
      // Active ones first. Sorting keeps the order of equal items, so the newest still come first.
      .sort((a, b) => Number(a.revokedOn !== null) - Number(b.revokedOn !== null)),
    sellers: sellers.data.map(({ id, display_name, seller_codes, seller_permissions }) => ({
      id,
      name: display_name,
      code: seller_codes?.code ?? "",
      canRecord: seller_permissions.some(({ permission }) => permission === "record_sales"),
    })),
  };
}

/** What the card of each integration says, with everything that its dialog needs. */
export async function getIntegrationCards(organizationId: string) {
  const { role } = await requireManager(organizationId);
  const [tv, webhook] = await Promise.all([
    getTvSettings(organizationId),
    // Only the owner has the webhook, so nobody else causes a request about it.
    role === "owner" ? getIntegrations(organizationId) : null,
  ]);
  const activeTokens = webhook?.tokens.filter(({ revokedOn }) => revokedOn === null).length ?? 0;

  return {
    webhook: webhook && {
      ...webhook,
      isActive: activeTokens > 0,
      fact: activeTokens > 0 ? countText(activeTokens, "active token") : "No active tokens",
    },
    tv: {
      ...tv,
      isActive: tv.linkCreatedOn !== null,
      fact:
        tv.linkCreatedOn === null
          ? "No link"
          : `Link created on ${formatDay(tv.linkCreatedOn)} (UTC)`,
    },
  };
}

/** Creates a token and returns it. This is the only time it exists outside the other system. */
export async function createWebhookToken({
  organizationId,
  label,
}: z.infer<typeof createTokenSchema>) {
  await requireOwner(organizationId);
  // The prefix makes a leaked token easy to recognize.
  const token = `sgb_${createToken()}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_webhook_token", {
    organization_id: organizationId,
    label,
    token_hash: hashToken(token),
  });
  if (error) throw error;
  return token;
}

export async function revokeWebhookToken({
  organizationId,
  tokenId,
}: z.infer<typeof revokeTokenSchema>): Promise<{ error?: string }> {
  await requireOwner(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_webhook_token", {
    organization_id: organizationId,
    token_id: tokenId,
  });
  if (error?.code === "SG014") return { error: "This token was not found." };
  if (error) throw error;
  return {};
}
