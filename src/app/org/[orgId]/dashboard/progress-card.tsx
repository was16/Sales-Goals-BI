import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import type { Summary } from "@/server/dashboard/view";
import { ProgressBar } from "./progress-bar";

/** For example, "1 sale" or "39 sales". */
export function countText(count: number, noun: string) {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}

/** The numbers of the month and how far they are from the goal. */
export function ProgressCard({
  title,
  summary,
  currency,
}: {
  title: string;
  summary: Summary;
  currency: Currency;
}) {
  const { sold, returned, net, saleCount, returnCount, goal, percent, difference } = summary;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Sold</dt>
            <dd className="text-xl font-medium">{formatMoney(sold, currency)}</dd>
            <dd className="text-muted-foreground">{countText(saleCount, "sale")}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Returned</dt>
            <dd className="text-xl font-medium">{formatMoney(returned, currency)}</dd>
            <dd className="text-muted-foreground">{countText(returnCount, "return")}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Net</dt>
            <dd className="text-3xl font-semibold">{formatMoney(net, currency)}</dd>
            <dd className="text-muted-foreground">sold − returned</dd>
          </div>
        </dl>
        {goal === null || percent === null || difference === null ? (
          <p>No goal for this month.</p>
        ) : (
          <div className="grid gap-2">
            <ProgressBar percent={percent} />
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <p>
                <span className="font-medium">{formatPercent(percent)}</span> of{" "}
                {formatMoney(goal, currency)}
              </p>
              {difference < 0 ? (
                <p>{formatMoney(-difference, currency)} left</p>
              ) : (
                <p className="flex flex-wrap items-center gap-x-2">
                  <span className="flex items-center gap-1 font-medium">
                    <Check aria-hidden className="size-4" />
                    Goal reached
                  </span>
                  {difference > 0 && <span>{formatMoney(difference, currency)} above the goal</span>}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
