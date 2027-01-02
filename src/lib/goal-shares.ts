// The goals of a month: what is typed, the share of each seller and the rule of the total.
// The page uses it while typing, and the server uses the same functions.
import { AMOUNT_MESSAGE, MAX_MESSAGE } from "@/lib/amount";
import type { Untold } from "@/lib/form-state";
import type { AmountMessage } from "@/texts/amounts";

export const PERCENT_MESSAGE =
  "Enter a percentage like 25.00, without commas." satisfies AmountMessage;

const MAX_CENTS = 999_999_999_999;
/** Longer text could overflow to Infinity. */
const MAX_LENGTH = 13;
const TWO_DECIMALS = /^\d+(\.\d{1,2})?$/;

/** The error still has to be said in the language of the person. */
type Parsed<Value> =
  | (Value & { error?: never })
  | ({ [Key in keyof Value]?: never } & { error: Untold<AmountMessage> });

/** Two decimals as a whole number, or null for zero and for an empty text. */
function readHundredths(text: string) {
  return Math.round(Number(text) * 100) || null;
}

/** An amount as typed. An empty one, or zero, means no goal. */
export function parseGoal(text: string): Parsed<{ cents: number | null }> {
  const amount = text.trim();
  if (amount !== "" && !TWO_DECIMALS.test(amount)) return { error: { sentence: AMOUNT_MESSAGE } };
  const cents = amount.length > MAX_LENGTH ? Infinity : readHundredths(amount);
  return cents !== null && cents > MAX_CENTS ? { error: { sentence: MAX_MESSAGE } } : { cents };
}

/** A percentage as typed. An empty one, or zero, means no goal. */
export function parsePercent(text: string): Parsed<{ percent: number | null }> {
  const percent = text.trim();
  if (percent === "") return { percent: null };
  if (!TWO_DECIMALS.test(percent) || percent.length > MAX_LENGTH) {
    return { error: { sentence: PERCENT_MESSAGE } };
  }
  const hundredths = readHundredths(percent);
  return { percent: hundredths && hundredths / 100 };
}

/** The product of two whole numbers divided by another one, rounded. Exact also above 2^53. */
function divide(a: number, b: number, by: number) {
  const half = BigInt(by);
  return Number((BigInt(a) * BigInt(b) * BigInt(2) + half) / (half * BigInt(2)));
}

/** In cents. */
export function amountFromPercent(percent: number, companyCents: number) {
  return divide(companyCents, Math.round(percent * 100), 10_000);
}

/** With two decimals. */
export function percentFromAmount(cents: number, companyCents: number) {
  return divide(cents, 10_000, companyCents) / 100;
}

/**
 * The sellers have to reach the goal of the company, and can go above it. Without a goal of the
 * company, or without sellers, nothing is missing.
 */
export function compareGoals(
  companyCents: number | null,
  sellerCents: readonly (number | null)[],
): { totalCents: number; missingCents: number; aboveCents: number } {
  const totalCents = sellerCents.reduce<number>((sum, cents) => sum + (cents ?? 0), 0);
  const isCompared = companyCents !== null && sellerCents.length > 0;
  const difference = isCompared ? totalCents - companyCents : 0;
  return {
    totalCents,
    missingCents: Math.max(0, -difference),
    aboveCents: Math.max(0, difference),
  };
}
