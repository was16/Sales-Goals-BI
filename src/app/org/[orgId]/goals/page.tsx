import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, type Currency } from "@/lib/money";
import { formatMonth, shiftMonth } from "@/lib/month";
import { getGoals } from "@/server/goals/service";
import { requireOrganization } from "@/server/organizations/service";
import { GoalForm } from "./goal-form";

export const metadata: Metadata = { title: "Goals" };

function differenceText(difference: number, currency: Currency) {
  if (difference === 0) return "The seller goals match the company goal";
  const amount = formatMoney(Math.abs(difference), currency);
  return `${amount} ${difference < 0 ? "below" : "above"} the company goal`;
}

export default async function GoalsPage({ params, searchParams }: PageProps<"/org/[orgId]/goals">) {
  const { orgId } = await params;
  const { currency } = await requireOrganization(orgId);
  const goals = await getGoals(orgId, (await searchParams).month);
  const { month, currentMonth, editable } = goals;
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);
  const pageUrl = `/org/${orgId}/goals`;

  const goal = (name: string, sellerId: string | null, amount: number | null) =>
    editable ? (
      <GoalForm
        // Without its own key, an amount typed for one month would stay in the field of the next.
        key={`${orgId}:${month}:${sellerId ?? "company"}`}
        organizationId={orgId}
        month={month}
        sellerId={sellerId}
        name={name}
        amount={amount}
        currency={currency}
      />
    ) : (
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
        <span>{amount === null ? "No goal" : formatMoney(amount, currency)}</span>
      </p>
    );

  return (
    <>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-medium">{formatMonth(month)}</h1>
          <nav aria-label="Months" className="flex flex-wrap gap-2">
            {previousMonth && (
              <Button asChild variant="outline" size="sm">
                <Link href={`${pageUrl}?month=${previousMonth}`}>Previous month</Link>
              </Button>
            )}
            {month !== currentMonth && (
              <Button asChild variant="outline" size="sm">
                <Link href={pageUrl}>Current month</Link>
              </Button>
            )}
            {nextMonth && (
              <Button asChild variant="outline" size="sm">
                <Link href={`${pageUrl}?month=${nextMonth}`}>Next month</Link>
              </Button>
            )}
          </nav>
        </div>
        {month < currentMonth && (
          <p className="text-sm text-muted-foreground">This month is closed.</p>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Company goal</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>{goal("Company", null, goals.companyAmount)}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Seller goals</h2>
          </CardTitle>
          {goals.sellers.length > 0 && (
            <CardDescription>
              <p>Total: {formatMoney(goals.sellerTotal, currency)}</p>
              {goals.difference !== null && <p>{differenceText(goals.difference, currency)}</p>}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {goals.sellers.length === 0 ? (
            <p className="text-muted-foreground">No sellers have joined yet.</p>
          ) : (
            <ul className="divide-y">
              {goals.sellers.map(({ id, name, amount }) => (
                <li key={id} className="py-3 first:pt-0 last:pb-0">
                  {goal(name, id, amount)}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
