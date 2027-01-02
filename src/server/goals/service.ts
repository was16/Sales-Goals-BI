import "server-only";
import type { z } from "zod";
import type { Problem } from "@/lib/form-state";
import type { Currency } from "@/lib/money";
import { isMonth } from "@/lib/month";
import { AMOUNT_MESSAGE } from "@/server/amount";
import { listSellers, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import type { Message } from "@/texts/messages";
import type { saveGoalsFormSchema } from "./schema";
import { summarizeGoals } from "./summary";

type SaveGoalsResult =
  | { status: "saved" }
  /** The sellers are `missing` below the company goal. Someone may have changed other goals. */
  | { status: "below"; missing: number; currency: Currency }
  /** `isOutdated` when someone changed what the page shows. */
  | { status: "failed"; error: Problem; isOutdated: boolean };

const firstDay = (month: string) => `${month}-01`;

/** Translates the error codes about goals; rethrows anything else. */
export function goalError(
  error: { code: string; details?: string | null },
  currency: Currency,
): SaveGoalsResult {
  const failed = (sentence: Message, isOutdated = false): SaveGoalsResult => ({
    status: "failed",
    error: { message: { sentence } },
    isOutdated,
  });

  switch (error.code) {
    case "SG003":
      return failed("This month is closed, so its goals cannot change.");
    case "SG004":
      return failed("This person is not a seller in this organization.", true);
    case "SG005":
      return failed(AMOUNT_MESSAGE);
    case "SG042":
      return { status: "below", missing: Number(error.details), currency };
    default:
      throw error;
  }
}

/** The goals of the requested month, or of the current one if it is missing or invalid. */
export async function getGoals(organizationId: string, requestedMonth: unknown) {
  await requireManager(organizationId);
  const supabase = await createClient();

  // Only the database works out the month, so that the page and the write functions always agree.
  const current = await supabase.rpc("current_month", { organization_id: organizationId });
  if (current.error) throw current.error;
  const currentMonth = current.data.slice(0, "YYYY-MM".length);
  const month = isMonth(requestedMonth) ? requestedMonth : currentMonth;

  const [sellers, goals] = await Promise.all([
    listSellers(organizationId),
    supabase
      .from("goals")
      .select("seller_id, target_amount")
      .eq("organization_id", organizationId)
      .eq("period", firstDay(month)),
  ]);
  if (goals.error) throw goals.error;

  return {
    ...summarizeGoals(sellers, goals.data),
    month,
    currentMonth,
    editable: month >= currentMonth,
  };
}

/** Only sends what this person changed, so that the goals that others changed meanwhile stay. */
export async function saveGoals({
  organizationId,
  month,
  goals,
}: z.infer<typeof saveGoalsFormSchema>): Promise<SaveGoalsResult> {
  const { currency } = await requireManager(organizationId);
  const changes = goals
    .filter(({ before, after }) => before !== after)
    .map(({ sellerId, after }) => ({
      seller_id: sellerId,
      amount: after === null ? null : after / 100,
    }));
  if (changes.length === 0) return { status: "saved" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_goals", {
    organization_id: organizationId,
    period: firstDay(month),
    changes,
  });
  return error ? goalError(error, currency) : { status: "saved" };
}
