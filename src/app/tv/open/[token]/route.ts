import { NextResponse, type NextRequest } from "next/server";
import { TV_COOKIE, TV_COOKIE_PATH, tvCookieOptions } from "@/server/tv/cookie";
import { tokenSchema } from "@/server/tv/schema";

/** Target of the secret link. Moves its token to a cookie, so that the address does not show it. */
export async function GET(_request: NextRequest, { params }: RouteContext<"/tv/open/[token]">) {
  const { token } = await params;
  // Relative, because request.url can have the address of the server and not the one that the TV used.
  const response = new NextResponse(null, { status: 307, headers: { Location: "/tv" } });
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");

  // The TV itself says when a link does not work.
  if (tokenSchema.safeParse(token).success) {
    response.cookies.set(TV_COOKIE, token, tvCookieOptions());
  } else {
    // Without the path, the browser would keep it.
    response.cookies.delete({ name: TV_COOKIE, path: TV_COOKIE_PATH });
  }
  return response;
}
