import "server-only";
import type { z } from "zod";
import type { FormState, Problem, Untold } from "@/lib/form-state";
import type { Language } from "@/lib/language";
import { fieldName } from "@/server/field-name";
import { MESSAGES } from "@/texts/messages";

export const UNEXPECTED_ERROR = "Something went wrong. Please try again.";

const isKnown = (message: string): message is keyof typeof MESSAGES =>
  Object.hasOwn(MESSAGES, message);

/**
 * A message of the server in the language of the person. One that is not in the list comes from Zod
 * itself, which only happens with a form that somebody tampered with.
 */
function translate(message: string, language: Language) {
  if (language === "en") return message;
  return MESSAGES[isKnown(message) ? message : "Check this value."];
}

/** What went wrong, for a form. */
export function tell(
  { message, errors }: Problem,
  language: Language,
): Pick<FormState, "message" | "errors"> {
  const say = ({ sentence }: Untold) => translate(sentence, language);
  return {
    ...(message && { message: say(message) }),
    ...(errors && {
      errors: Object.fromEntries(
        Object.entries(errors).map(([field, messages]) => [field, messages.map(say)]),
      ),
    }),
  };
}

/** Validates a submitted form. On failure, `state` is ready to return to the form. */
export function parseForm<Schema extends z.ZodType>(
  schema: Schema,
  formData: FormData,
  language: Language,
): { data: z.output<Schema>; values: Record<string, string>; state?: never } | { state: FormState } {
  const input = Object.fromEntries(
    [...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
  const values = Object.fromEntries(Object.entries(input).filter(([name]) => name !== "password"));

  const result = schema.safeParse(input);
  if (result.success) return { data: result.data, values };

  const errors: Record<string, string[]> = {};
  for (const { path, message } of result.error.issues) {
    // Without a path, a problem is about no field.
    if (path.length > 0) (errors[fieldName(path)] ??= []).push(translate(message, language));
  }
  return { state: { errors, values } };
}
