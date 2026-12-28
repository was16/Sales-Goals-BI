import "server-only";
import type { z } from "zod";
import { requireUser } from "@/server/auth/service";
import { requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { AttemptNotices, dismissSchema } from "./schema";

/** Only about the organizations that the user owns or manages. The others give nothing. */
export async function getAttemptNotices(): Promise<AttemptNotices> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tv_attempts");
  if (error) throw error;

  return {
    channels: data.map(({ channel }) => channel),
    notices: data
      .filter(({ recorded }) => recorded > 0)
      .map((row) => ({
        organizationId: row.organization_id,
        organizationName: row.organization_name,
        recorded: row.recorded,
        lastAttempt: row.last_attempt,
        lastDay: row.last_day,
        lastTime: row.last_time,
      })),
  };
}

/** Only for the user, up to that attempt. A later one gives another notice. */
export async function dismissAttempts({
  organizationId,
  lastAttempt,
}: z.infer<typeof dismissSchema>) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_tv_attempts", {
    organization_id: organizationId,
    last_attempt: lastAttempt,
  });
  if (error) throw error;
}
