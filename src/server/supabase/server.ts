import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/server/env";
import { fetchWithRefusals } from "@/server/supabase/refusal";
import type { Database } from "@/types/database";

/** Supabase client acting as the signed-in user, so RLS applies to every query. */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env().NEXT_PUBLIC_SUPABASE_URL,
    env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      global: { fetch: fetchWithRefusals },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
          } catch {
            // Server Components cannot write cookies; proxy.ts has already refreshed the session.
          }
        },
      },
    },
  );
}
