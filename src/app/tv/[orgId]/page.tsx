import type { Metadata } from "next";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { env } from "@/server/env";
import { viewSchema } from "@/server/tv/schema";
import { getTv } from "@/server/tv/service";
import { TvScreen } from "../tv-screen";

export const metadata: Metadata = { title: "TV mode", robots: { index: false } };

/** TV mode of a member, with the parts of their permissions. */
export default async function MemberTvPage({ params, searchParams }: PageProps<"/tv/[orgId]">) {
  const { orgId } = await params;
  const view = viewSchema.parse(await searchParams);
  const data = await getTv(orgId, view);
  const query = new URLSearchParams({ order: view.order, ...(view.amounts && { amounts: "1" }) });

  return (
    <>
      <TvScreen
        // Another view starts again, so it celebrates nothing.
        key={query.toString()}
        first={{ status: "ok", data }}
        dataUrl={`/tv/${orgId}/data?${query}`}
        supabase={{
          url: env().NEXT_PUBLIC_SUPABASE_URL,
          key: env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        }}
        member={{ organizationId: orgId, view }}
      />
      <Suspense>
        <AttemptNotices isTv />
      </Suspense>
    </>
  );
}
