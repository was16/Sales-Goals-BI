import "server-only";
import { notFound } from "next/navigation";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { TV_PERMISSIONS } from "@/lib/permissions";
import { env } from "@/server/env";
import { requireAnyPermission, requireManager } from "@/server/organizations/service";
import { createPublicClient } from "@/server/supabase/public";
import { createClient } from "@/server/supabase/server";
import { createToken, hashToken } from "@/server/token";
import {
  PARTS_MESSAGE,
  tokenSchema,
  tvByLinkSchema,
  tvSchema,
  type Tv,
  type tvLinkFormSchema,
  type tvSettingsFormSchema,
  type TvView,
} from "./schema";

/** What the TV of the link shows, and since when there is a link. */
export async function getTvSettings(organizationId: string) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tv_settings")
    .select("show_ranking, show_company, show_amounts, ranking_order, link_created_at")
    .eq("organization_id", organizationId)
    .single();
  if (error) throw error;

  return {
    showRanking: data.show_ranking,
    showCompany: data.show_company,
    showAmounts: data.show_amounts,
    order: data.ranking_order,
    /** A day in UTC. Null without a link. */
    linkCreatedOn:
      data.link_created_at === null
        ? null
        : new Date(data.link_created_at).toISOString().slice(0, "YYYY-MM-DD".length),
  };
}

export async function saveTvSettings({
  organizationId,
  showRanking,
  showCompany,
  showAmounts,
  order,
}: z.infer<typeof tvSettingsFormSchema>): Promise<{ error?: Problem }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_tv_settings", {
    organization_id: organizationId,
    show_ranking: showRanking,
    show_company: showCompany,
    show_amounts: showAmounts,
    ranking_order: order,
  });
  if (error?.code === "SG026") return { error: { errors: { parts: [{ sentence: PARTS_MESSAGE }] } } };
  if (error) throw error;
  return {};
}

/** Ends the previous link and returns the new one. This is the only time it can be read. */
export async function createTvLink({ organizationId }: z.infer<typeof tvLinkFormSchema>) {
  await requireManager(organizationId);
  const token = createToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_tv_link", {
    organization_id: organizationId,
    token_hash: hashToken(token),
  });
  if (error) throw error;
  return new URL(`/tv/open/${token}`, env().SITE_URL).toString();
}

/** Without a link, does nothing. */
export async function endTvLink({ organizationId }: z.infer<typeof tvLinkFormSchema>) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("end_tv_link", { organization_id: organizationId });
  if (error) throw error;
}

/** The numbers for a member. Only has the parts that the user can see. */
export async function getTv(organizationId: string, { order, amounts }: TvView): Promise<Tv> {
  await requireAnyPermission(organizationId, TV_PERMISSIONS);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv", {
    organization_id: organizationId,
    amounts,
    ranking_order: order,
  });
  // The permissions were removed after the check above.
  if (error?.code === "42501") notFound();
  if (error) throw error;
  return tvSchema.parse(data);
}

/** The numbers for the TV of the link, or null for a link that does not work. */
export async function getTvByLink(token: unknown): Promise<Tv | null> {
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) return null;

  const { data, error } = await createPublicClient().rpc("tv_by_link", { token: parsed.data });
  if (error) throw error;
  const answer = tvByLinkSchema.parse(data);
  return answer.status === "ok" ? answer : null;
}

/**
 * Someone asked for the amounts through the address of the TV. The database records it when they
 * are off. The answer does not matter: the settings alone decide what the TV shows.
 */
export async function reportAmountsRequest(token: unknown) {
  const parsed = tokenSchema.safeParse(token);
  if (parsed.success) {
    await createPublicClient().rpc("tv_by_link", { token: parsed.data, amounts: true });
  }
}
