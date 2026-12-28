import { unstable_rethrow } from "next/navigation";
import { env } from "@/server/env";
import { canManage, listMyOrganizations } from "@/server/organizations/service";
import { AttemptNoticesClient } from "./attempt-notices-client";

/** A failure only leaves the page without notices. */
async function managesAnOrganization() {
  try {
    return (await listMyOrganizations()).some(({ role }) => canManage(role));
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return false;
  }
}

/**
 * Tells owners and managers about attempts to see hidden amounts. Goes last in the page, inside a
 * Suspense without a fallback, so that the page does not wait for it.
 */
export async function AttemptNotices({ isTv }: { isTv?: boolean }) {
  if (!(await managesAnOrganization())) return null;
  return (
    <AttemptNoticesClient
      supabase={{
        url: env().NEXT_PUBLIC_SUPABASE_URL,
        key: env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      }}
      isTv={isTv}
    />
  );
}
