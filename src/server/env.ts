import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SITE_URL: z.url(),
});

let cached: z.infer<typeof schema> | undefined;

/** Reads the environment on first use, so that builds do not need it. */
export function env() {
  return (cached ??= schema.parse(process.env));
}
