import "server-only";
import type { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { fieldName } from "@/server/field-name";

export const UNEXPECTED_ERROR = "Something went wrong. Please try again.";

/** Validates a submitted form. On failure, `state` is ready to return to the form. */
export function parseForm<Schema extends z.ZodType>(
  schema: Schema,
  formData: FormData,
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
    if (path.length > 0) (errors[fieldName(path)] ??= []).push(message);
  }
  return { state: { errors, values } };
}
