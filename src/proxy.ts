import type { NextRequest } from "next/server";
import { updateSession } from "@/server/supabase/session";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Webhooks have a token instead of a session, so they must not be sent to the sign-in page.
  // The icon also shows there, so only its exact address is free.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon\\.svg$|api/webhooks/).*)"],
};
