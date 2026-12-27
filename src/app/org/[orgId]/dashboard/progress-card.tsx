import { Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import type { Summary, Today } from "@/server/dashboard/view";
import { ProgressBar } from "./progress-bar";

/** For example, "1 sale" or "39 sales". */
export function countText(count: number, noun: string) {
  return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}

function workingDaysLeftText({ workingDaysLeft, isWorkingDay }: Today) {
  if (workingDaysLeft === 0) return "No more working days this month";
  if (!isWorkingDay) return `${countText(workingDaysLeft, "working day")} left`;
  if (workingDaysLeft === 1) return "Today is the last working day";
  return `${countText(workingDaysLeft, "working day")} left, including today`;
}

/** The lines of the block "Today". */
function describeStatus(today: Today, currency: Currency) {
  const { isWorkingDay, net, status, dailyGoal } = today;
  const netText = `${formatMoney(net, currency)} today`;
  const daysLeftText = workingDaysLeftText(today);
  const dayOff = isWorkingDay ? [] : ["Today is a day off."];

  switch (status) {
    case "open": {
      const goalText = formatMoney(dailyGoal ?? 0, currency);
      return isWorkingDay
        ? [`Today's goal: ${goalText}`, netText, daysLeftText]
        : [
            ...dayOff,
            netText,
            `Goal for each of the next working days: ${goalText}`,
            daysLeftText,
          ];
    }
    case "reached_before":
      return [...dayOff, "The goal of the month was reached before today.", netText, daysLeftText];
    case "reached_today":
      return [...dayOff, "The goal of the month was reached today.", netText, daysLeftText];
    case "reopened":
      return [
        ...dayOff,
        "Returns of today brought the month below its goal. Daily goals start again on the next working day.",
        netText,
        daysLeftText,
      ];
    case "no_days_left":
      return [
        isWorkingDay
          ? "Returns of today brought the month below its goal, and today is the last working day."
          : "No more working days this month.",
        netText,
      ];
    case "no_goal":
      return [...dayOff, netText, daysLeftText];
  }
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
  const { sold, returned, net, saleCount, returnCount, goal, percent, difference, today } = summary;
  const forecast = today?.forecast;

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
        {today && (
          <div className="grid gap-1 border-t pt-4">
            <h3 className="text-muted-foreground">Today</h3>
            {describeStatus(today, currency).map((line, index) => (
              <p key={line} className={index === 0 ? "text-base font-medium" : undefined}>
                {line}
              </p>
            ))}
          </div>
        )}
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
        {forecast && (
          <p>
            At the current rate: {formatMoney(forecast.amount, currency)}
            {forecast.percent !== null && `, ${formatPercent(forecast.percent)} of the goal`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
