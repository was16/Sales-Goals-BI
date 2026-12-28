import "server-only";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { withNext } from "@/lib/safe-next";
import { env } from "@/server/env";

// TV mode of the secret link has a token instead of a session.
const PUBLIC_PATHS = ["/sign-in", "/sign-up", "/auth/confirm", "/tv", "/tv/data"];

const isPublic = (pathname: string) =>
  PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/tv/open/");

/** What an open page asks for by itself: the notices, and the numbers of TV mode of a member. */
const isAskedByPage = (pathname: string) =>
  pathname === "/notices" || /^\/tv\/[^/]+\/data$/.test(pathname);

/**
 * Refreshes the session cookies and sends signed-out visitors to the sign-in page.
 * This is a convenience, not the access check: pages, services and RLS do that.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env().NEXT_PUBLIC_SUPABASE_URL,
    env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getClaims();
  const { pathname, search } = request.nextUrl;

  if (!data && !isPublic(pathname)) {
    // Without an answer from Auth, nobody knows if the session ended, so the page keeps what it has.
    if (isAskedByPage(pathname) && isAuthRetryableFetchError(error)) {
      return new NextResponse(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.redirect(new URL(withNext("/sign-in", pathname + search), request.url));
  }
  return response;
}
