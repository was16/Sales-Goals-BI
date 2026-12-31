import type { FormState } from "@/lib/form-state";
import { toCents } from "@/lib/money";

/** The amount as typed, in cents, or null while it is not one. */
export function typedCents(amount: string) {
  return /^\d{1,10}(\.\d{1,2})?$/.test(amount.trim()) ? toCents(Number(amount)) : null;
}

/** The lines that a form sent, in the order in which they were sent. */
function sentLines(state: FormState): unknown[] {
  return state.values?.items ? JSON.parse(state.values.items) : [];
}

/**
 * Finds the errors of a line by what was sent, and not by its position on the screen, because
 * another line can be removed, or not be sent at all. They disappear when the line changes.
 */
export function lineErrors(state: FormState, line: Record<string, string | number>) {
  const text = JSON.stringify(line);
  const position = sentLines(state).findIndex((sent) => JSON.stringify(sent) === text);
  return (field: string) => state.errors?.[`items[${position}].${field}`];
}
