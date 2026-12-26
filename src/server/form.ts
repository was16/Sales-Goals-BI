import "server-only";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";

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

  const errors = z.flattenError(result.error).fieldErrors as FormState["errors"];
  return { state: { errors, values } };
}
