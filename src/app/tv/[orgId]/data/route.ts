import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/server/auth/service";
import { viewSchema } from "@/server/tv/schema";
import { getTv } from "@/server/tv/service";

/** The numbers for a member. Without access, getTv answers with a 404. */
export async function GET(request: NextRequest, { params }: RouteContext<"/tv/[orgId]/data">) {
  const { orgId } = await params;
  const headers = { "Cache-Control": "no-store" };

  // The proxy found the user just now, so this is a failure to reach Auth and not a sign-out.
  if (!(await getUser())) return new NextResponse(null, { status: 503, headers });

  const view = viewSchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return NextResponse.json(await getTv(orgId, view), { headers });
}
