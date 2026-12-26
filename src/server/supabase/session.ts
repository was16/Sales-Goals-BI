import "server-only";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { withNext } from "@/lib/safe-next";
import { env } from "@/server/env";

const PUBLIC_PATHS = ["/sign-in", "/sign-up", "/auth/confirm"];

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

  const { data } = await supabase.auth.getClaims();
  const { pathname, search } = request.nextUrl;

  if (!data && !PUBLIC_PATHS.includes(pathname)) {
    return NextResponse.redirect(new URL(withNext("/sign-in", pathname + search), request.url));
  }
  return response;
}
