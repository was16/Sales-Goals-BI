import type { Metadata } from "next";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { LanguageProvider } from "@/components/language";
import { env } from "@/server/env";
import { getLanguage, getTexts } from "@/server/language";
import { viewSchema } from "@/server/tv/schema";
import { getTv } from "@/server/tv/service";
import { tvTexts } from "@/texts/tv";
import { TvScreen } from "../tv-screen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(tvTexts)).title, robots: { index: false } };
}

/** TV mode of a member, with the parts of their permissions. */
export default async function MemberTvPage({ params, searchParams }: PageProps<"/tv/[orgId]">) {
  const { orgId } = await params;
  const view = viewSchema.parse(await searchParams);
  const data = await getTv(orgId, view);
  const query = new URLSearchParams({ order: view.order, ...(view.amounts && { amounts: "1" }) });

  return (
    <LanguageProvider language={await getLanguage()} setsPage>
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
    </LanguageProvider>
  );
}
