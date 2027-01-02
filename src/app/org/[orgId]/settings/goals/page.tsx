import type { Metadata } from "next";
import { MonthNav } from "@/components/month-nav";
import { getGoals } from "@/server/goals/service";
import { getTexts } from "@/server/language";
import { requireManager } from "@/server/organizations/service";
import { goalsTexts } from "@/texts/goals";
import { GoalsCard } from "./goals-card";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(goalsTexts)).title };
}

export default async function GoalsPage({
  params,
  searchParams,
}: PageProps<"/org/[orgId]/settings/goals">) {
  const { orgId } = await params;
  const { currency } = await requireManager(orgId);
  const { month, currentMonth, editable, ...goals } = await getGoals(
    orgId,
    (await searchParams).month,
  );

  return (
    <GoalsCard
      // Without its own key, what was typed for one month would stay in the fields of the next.
      key={`${orgId}:${month}`}
      organizationId={orgId}
      month={month}
      currency={currency}
      isEditable={editable}
      goals={goals}
    >
      <MonthNav
        level={2}
        month={month}
        currentMonth={currentMonth}
        pageUrl={`/org/${orgId}/settings/goals`}
      />
    </GoalsCard>
  );
}
