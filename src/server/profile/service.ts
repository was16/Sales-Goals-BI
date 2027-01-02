import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import { requireUser } from "@/server/auth/service";
import { getLanguage } from "@/server/language";
import { VISIBLE_MESSAGE } from "@/server/organizations/schema";
import { requireOrganization } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { saveProfileSchema } from "./schema";

/** What the person can change, with the name of this organization and the language of now. */
export async function getProfile(organizationId: string) {
  const { displayName } = await requireOrganization(organizationId);
  const { email } = await requireUser();
  return { name: displayName, email, language: await getLanguage() };
}

/**
 * Saves the name in all the organizations of the person, or in none, and then the language, which is
 * in another place. So the language can fail after the name was saved, and saving again finishes it.
 */
export async function saveProfile({
  organizationId,
  name,
  shownName,
  language,
}: z.infer<typeof saveProfileSchema>): Promise<{
  error?: Problem;
  /** Missing when the name was refused. */
  savedName?: string;
}> {
  await requireOrganization(organizationId);
  const supabase = await createClient();

  // Compared with what the person saw, and not with what is saved, which can be different in each
  // organization or have changed in another tab. Choosing a language must not rename anyone.
  const isNewName = name !== shownName;
  if (isNewName) {
    const { error } = await supabase.rpc("set_my_name", { display_name: name });
    if (error?.code === "SG044") {
      return { error: { errors: { name: [{ sentence: "Use 2 to 80 characters." }] } } };
    }
    if (error?.code === "SG045") {
      return { error: { errors: { name: [{ sentence: VISIBLE_MESSAGE }] } } };
    }
    if (error) throw error;
  }

  const updated = await supabase.auth.updateUser({ data: { language } });
  // The language is read from the session, which only gets it when it is renewed.
  const { error } = updated.error ? updated : await supabase.auth.refreshSession();
  if (!error) return { savedName: name };
  return {
    savedName: name,
    error: {
      message: {
        sentence: isNewName
          ? "Your name was saved, but the language could not be changed here. Try again."
          : "The language could not be changed here. Try again.",
      },
    },
  };
}
