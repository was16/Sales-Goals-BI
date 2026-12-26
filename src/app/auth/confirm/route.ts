import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { confirmEmail } from "@/server/auth/service";

/** Target of the link in the confirmation email (supabase/templates/confirmation.html). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const confirmed = tokenHash !== null && (await confirmEmail(tokenHash));
  const next = safeNext(searchParams.get("next"));

  redirect(confirmed ? next : `/sign-in?${new URLSearchParams({ error: "confirmation", next })}`);
}
