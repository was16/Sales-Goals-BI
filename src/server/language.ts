import "server-only";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { createFormat, type Format } from "@/lib/format";
import { preferredLanguage, type Language } from "@/lib/language";
import type { Texts } from "@/lib/texts";
import { getUser } from "@/server/auth/service";

// `cache` only remembers during a render. An action reads the language once and passes it on.

/** The language that the browser prefers, whoever is signed in. */
export const getBrowserLanguage = cache(async () =>
  preferredLanguage((await headers()).get("accept-language")),
);

/** The choice of the signed-in person or, without one, the language of the browser. */
export const getLanguage = cache(
  async (): Promise<Language> => (await getUser())?.language ?? (await getBrowserLanguage()),
);

/**
 * For the root layout only. Never fails because of the session: no error page is above that layout,
 * and the TV of the secret link, which does not need a session, is under it too.
 */
export const getPageLanguage = cache(async (): Promise<Language> => {
  try {
    return await getLanguage();
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return getBrowserLanguage();
  }
});

/** The texts of an area, in the language of the request. */
export async function getTexts<Shape>(texts: Texts<Shape>): Promise<Shape> {
  return texts[await getLanguage()];
}

/** How dates, numbers and amounts look in the language of the request. */
export async function getFormat(): Promise<Format> {
  return createFormat(await getLanguage());
}
