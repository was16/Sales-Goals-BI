import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { isLanguage, type Language } from "@/lib/language";
import { withNext } from "@/lib/safe-next";
import { env } from "@/server/env";
import { createClient } from "@/server/supabase/server";
import type { Message } from "@/texts/messages";
import type { signInSchema, signUpSchema } from "./schema";

/** The verified current user, with the language that they chose, or null. getClaims checks the token's signature. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const { sub, email, user_metadata } = data.claims;
  // The person can write anything there. What the app does not know is the same as no choice.
  const language: unknown = user_metadata?.language;
  return { id: sub, email: email ?? "", language: isLanguage(language) ? language : null };
});

/** The current user; signed-out visitors go to sign-in and come back to `next`. */
export async function requireUser(next = "/") {
  return (await getUser()) ?? redirect(withNext("/sign-in", next));
}

export async function signIn({
  email,
  password,
}: z.infer<typeof signInSchema>): Promise<{ error?: Problem }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? { error: signInError(error.code) } : {};
}

/** Succeeds even if the address already has an account, so the form does not reveal who has one. */
export async function signUp(
  { email, password, next }: z.infer<typeof signUpSchema>,
  /** Of the page, for the email. It is not a choice of the person. */
  language: Language,
): Promise<{ error?: Problem }> {
  const confirmUrl = new URL("/auth/confirm", env().SITE_URL);
  // Always present: the email template appends its own parameters after it.
  confirmUrl.searchParams.set("next", next);

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirmUrl.toString(), data: { email_language: language } },
  });
  return error ? { error: signUpError(error.code) } : {};
}

export async function confirmEmail(tokenHash: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
  return !error;
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
}

const problem = (sentence: Message): Problem => ({ message: { sentence } });

export function signInError(code: string | undefined): Problem {
  switch (code) {
    case "invalid_credentials":
      return problem("Wrong email or password.");
    // Supabase only reports this after checking the password.
    case "email_not_confirmed":
      return problem("Confirm your email first. Check your inbox for the link.");
    default:
      return problem("Something went wrong. Please try again.");
  }
}

export function signUpError(code: string | undefined): Problem | undefined {
  switch (code) {
    case "user_already_exists":
    case "email_exists":
      return undefined;
    case "weak_password":
      return problem("Choose a stronger password.");
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return problem("Too many attempts. Please wait a few minutes.");
    default:
      return problem("Something went wrong. Please try again.");
  }
}
