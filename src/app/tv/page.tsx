import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LanguageProvider } from "@/components/language";
import { env } from "@/server/env";
import { getBrowserLanguage } from "@/server/language";
import { TV_COOKIE } from "@/server/tv/cookie";
import { viewSchema } from "@/server/tv/schema";
import { getTvByLink, reportAmountsRequest } from "@/server/tv/service";
import { commonTexts } from "@/texts/common";
import { tvTexts } from "@/texts/tv";
import { TvScreen } from "./tv-screen";
import type { TvAnswer } from "./use-tv-data";

// Nothing in this page reads getLanguage. The TV follows its browser, whoever is signed in there.

export async function generateMetadata(): Promise<Metadata> {
  const language = await getBrowserLanguage();
  return {
    title: tvTexts[language].title,
    // The one of the root layout is in the language of the person who is signed in.
    description: commonTexts[language].appDescription,
    robots: { index: false },
  };
}

async function firstAnswer(token: string | undefined): Promise<TvAnswer> {
  try {
    const data = await getTvByLink(token);
    return data ? { status: "ok", data } : { status: "no_access", data: null };
  } catch (error) {
    // The page keeps asking. The error page would need a click, and nobody clicks on a TV.
    console.error(error);
    return { status: "failed", data: null };
  }
}

/** TV mode of the secret link, which src/app/tv/open leaves in a cookie. */
export default async function TvPage({ searchParams }: PageProps<"/tv">) {
  const token = (await cookies()).get(TV_COOKIE)?.value;
  if (viewSchema.parse(await searchParams).amounts) {
    await reportAmountsRequest(token);
    // So that reloading the page does not repeat the attempt.
    redirect("/tv");
  }

  return (
    <LanguageProvider language={await getBrowserLanguage()} setsPage>
      <TvScreen
        first={await firstAnswer(token)}
        dataUrl="/tv/data"
        supabase={{
          url: env().NEXT_PUBLIC_SUPABASE_URL,
          key: env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        }}
      />
    </LanguageProvider>
  );
}
