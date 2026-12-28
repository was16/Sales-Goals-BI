import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/server/auth/service";
import { dismissSchema } from "@/server/notices/schema";
import { dismissAttempts, getAttemptNotices } from "@/server/notices/service";

const headers = { "Cache-Control": "no-store" };
const answer = (status: number) => new NextResponse(null, { status, headers });

/** The attempts to see hidden amounts that the user has not seen. */
export async function GET() {
  // The proxy found the user just now, so this is a failure to reach Auth and not a sign-out.
  if (!(await getUser())) return answer(503);
  return NextResponse.json(await getAttemptNotices(), { headers });
}

/** Dismisses a notice. A route and not an action, which would render the open page again. */
export async function POST(request: NextRequest) {
  // A form of another site cannot send this type.
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return answer(415);

  // Invalid JSON is undefined, which the schema refuses.
  const body: unknown = await request.json().catch(() => undefined);
  const parsed = dismissSchema.safeParse(body);
  if (!parsed.success) return answer(400);

  if (!(await getUser())) return answer(503);
  await dismissAttempts(parsed.data);
  return answer(204);
}
