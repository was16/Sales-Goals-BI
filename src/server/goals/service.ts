import "server-only";
import type { z } from "zod";
import { isMonth } from "@/lib/month";
import {
  canManage,
  listMembers,
  requireManager,
  requireOrganization,
} from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { AMOUNT_MESSAGE, type goalFormSchema } from "./schema";
import { summarizeGoals } from "./summary";

type GoalForm = z.infer<typeof goalFormSchema>;
type SaveGoal = Omit<Extract<GoalForm, { intent: "save" }>, "intent">;
type RemoveGoal = Omit<Extract<GoalForm, { intent: "remove" }>, "intent">;

const firstDay = (month: string) => `${month}-01`;

/** Translates the error codes about goals; rethrows anything else. */
export function goalError(error: { code: string }) {
  switch (error.code) {
    case "SG003":
      return "This month is closed, so its goals cannot change.";
    case "SG004":
      return "This person is not a seller in this organization.";
    case "SG005":
      return AMOUNT_MESSAGE;
    default:
      throw error;
  }
}

/** The goals of the requested month, or of the current one if it is missing or invalid. */
export async function getGoals(organizationId: string, requestedMonth: unknown) {
  const { role } = await requireOrganization(organizationId);
  const supabase = await createClient();

  // Only the database works out the month, so that the page and the write functions always agree.
  const current = await supabase.rpc("current_month", { organization_id: organizationId });
  if (current.error) throw current.error;
  const currentMonth = current.data.slice(0, "YYYY-MM".length);
  const month = isMonth(requestedMonth) ? requestedMonth : currentMonth;

  const [members, goals] = await Promise.all([
    listMembers(organizationId),
    supabase
      .from("goals")
      .select("seller_id, target_amount")
      .eq("organization_id", organizationId)
      .eq("period", firstDay(month)),
  ]);
  if (goals.error) throw goals.error;

  return {
    ...summarizeGoals(
      members.filter((member) => member.role === "seller"),
      goals.data,
    ),
    month,
    currentMonth,
    editable: canManage(role) && month >= currentMonth,
  };
}

export async function setGoal({
  organizationId,
  month,
  sellerId,
  amount,
}: SaveGoal): Promise<{ error?: string }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_goal", {
    organization_id: organizationId,
    period: firstDay(month),
    amount,
    // Left out for the company goal.
    seller_id: sellerId ?? undefined,
  });
  return error ? { error: goalError(error) } : {};
}

export async function removeGoal({
  organizationId,
  month,
  sellerId,
}: RemoveGoal): Promise<{ error?: string }> {
  await requireManager(organizationId);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_goal", {
    organization_id: organizationId,
    period: firstDay(month),
    seller_id: sellerId ?? undefined,
  });
  return error ? { error: goalError(error) } : {};
}
