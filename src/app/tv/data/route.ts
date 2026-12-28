import { NextResponse, type NextRequest } from "next/server";
import { TV_COOKIE, tvCookieOptions } from "@/server/tv/cookie";
import { viewSchema } from "@/server/tv/schema";
import { getTvByLink, reportAmountsRequest } from "@/server/tv/service";

/** The numbers for the TV of the link. */
export async function GET(request: NextRequest) {
  const token = request.cookies.get(TV_COOKIE)?.value;
  // The page never asks for amounts.
  const { amounts } = viewSchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  if (amounts) await reportAmountsRequest(token);

  const tv = await getTvByLink(token);
  const headers = { "Cache-Control": "no-store" };
  if (!token || !tv) return new NextResponse(null, { status: 404, headers });

  const response = NextResponse.json(tv, { headers });
  // Browsers limit the life of a cookie, so each use renews it.
  response.cookies.set(TV_COOKIE, token, tvCookieOptions());
  return response;
}
