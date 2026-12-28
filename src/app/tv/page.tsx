import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/server/env";
import { TV_COOKIE } from "@/server/tv/cookie";
import { viewSchema } from "@/server/tv/schema";
import { getTvByLink, reportAmountsRequest } from "@/server/tv/service";
import { TvScreen } from "./tv-screen";
import type { TvAnswer } from "./use-tv-data";

export const metadata: Metadata = { title: "TV mode", robots: { index: false } };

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
    <TvScreen
      first={await firstAnswer(token)}
      dataUrl="/tv/data"
      supabase={{
        url: env().NEXT_PUBLIC_SUPABASE_URL,
        key: env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      }}
    />
  );
}
