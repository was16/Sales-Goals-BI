import "server-only";
import { env } from "@/server/env";

/** Holds the token of the link, so that the address of the TV does not show it. */
export const TV_COOKIE = "tv_token";
export const TV_COOKIE_PATH = "/tv";

export function tvCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env().SITE_URL.startsWith("https:"),
    path: TV_COOKIE_PATH,
    // 400 days, the most that browsers accept.
    maxAge: 400 * 24 * 60 * 60,
  } as const;
}
