import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/server/env";
import { fetchWithRefusals } from "@/server/supabase/refusal";
import type { Database } from "@/types/database";

/** Supabase client without a user, for the functions that check a token instead. */
export function createPublicClient() {
  return createClient<Database>(
    env().NEXT_PUBLIC_SUPABASE_URL,
    env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      global: { fetch: fetchWithRefusals },
      // Without these, every call would leave a timer running in the server.
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    },
  );
}
