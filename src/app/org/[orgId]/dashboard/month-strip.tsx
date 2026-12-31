import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { Card } from "@/components/ui/card";
import { countText } from "@/lib/count";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Summary, Today } from "@/server/dashboard/view";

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

/** The numbers of the month, side by side. A past month has neither today nor a forecast. */
export function MonthStrip({
  title,
  goalLabel,
  summary,
  currency,
}: {
  title: string;
  goalLabel: string;
  summary: Summary;
  currency: Currency;
}) {
  const { today } = summary;
  return (
    <Card
      className={cn(
        // The gaps show the color behind, as lines between the cells.
        "grid gap-px bg-border py-0 sm:grid-cols-2",
        today && "xl:grid-cols-[1.7fr_1fr_1fr_1fr]",
      )}
    >
      <h2 className="sr-only">{title}</h2>
      <GoalCell title={title} goalLabel={goalLabel} summary={summary} currency={currency} />
      {today && <TodayCell today={today} currency={currency} />}
      {today && <ForecastCell today={today} currency={currency} />}
      <TotalsCell summary={summary} currency={currency} />
    </Card>
  );
}

const CELL = "min-w-0 bg-card p-4 leading-snug";

function GoalCell({ title, goalLabel, summary, currency }: ComponentProps<typeof MonthStrip>) {
  const { net, goal, percent, difference, today } = summary;

  if (goal === null || percent === null || difference === null) {
    return (
      <div className={CELL}>
        <p className="text-muted-foreground">{title}</p>
        <p className="font-heading text-3xl font-medium text-heading">{formatMoney(net, currency)}</p>
        <p className="text-muted-foreground">Net amount</p>
        <p>No goal for this month.</p>
      </div>
    );
  }

  return (
    <div className={cn(CELL, "grid content-start gap-1.5")}>
      <div className="flex flex-wrap justify-between gap-x-4 text-muted-foreground">
        <p>{goalLabel}</p>
        <p>
          Net <span className="font-medium text-foreground">{formatMoney(net, currency)}</span> of{" "}
          {formatMoney(goal, currency)}
        </p>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <p className="font-heading text-3xl font-medium text-heading">{formatPercent(percent)}</p>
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
      <ProgressBar percent={percent} mark={today?.daysPassedPercent ?? undefined} />
      {today && today.daysPassedPercent !== null && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatPercent(today.daysPassedPercent)} of the working days passed
          {today.isWorkingDay && ", with today"}
        </p>
      )}
    </div>
  );
}

function TodayCell({ today, currency }: { today: Today; currency: Currency }) {
  const [first, ...others] = describeStatus(today, currency);
  return (
    <div className={CELL}>
      <h3 className="font-sans text-sm font-normal tracking-normal text-muted-foreground">Today</h3>
      <p className="text-base font-medium">{first}</p>
      {others.map((line) => (
        <p key={line} className="text-[13px]">
          {line}
        </p>
      ))}
    </div>
  );
}

function ForecastCell({ today, currency }: { today: Today; currency: Currency }) {
  const { forecast, workingDaysLeft } = today;
  return (
    <div className={CELL}>
      <h3 className="font-sans text-sm font-normal tracking-normal text-muted-foreground">Forecast</h3>
      {forecast ? (
        <>
          <p className="font-heading text-xl font-medium text-heading">
            {formatMoney(forecast.amount, currency)}
          </p>
          <p className="text-[13px] text-muted-foreground">At the current rate</p>
          {forecast.percent !== null && (
            <p className="text-[13px]">{formatPercent(forecast.percent)} of the goal</p>
          )}
        </>
      ) : (
        <p>
          {workingDaysLeft === 0 ? "The working days of the month are over" : "No forecast yet"}
        </p>
      )}
    </div>
  );
}

function TotalsCell({ summary, currency }: { summary: Summary; currency: Currency }) {
  const { sold, returned, saleCount, returnCount, fullReturnCount } = summary;
  const totals = [
    { label: "Sold", amount: sold, count: countText(saleCount, "sale") },
    { label: "Returned", amount: returned, count: countText(returnCount, "return") },
  ];
  return (
    <div className={CELL}>
      <dl className="grid gap-1.5">
        {totals.map(({ label, amount, count }) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-heading text-lg leading-tight font-medium text-heading">
                {formatMoney(amount, currency)}
              </span>
              <span className="text-[13px] text-muted-foreground">{count}</span>
            </dd>
          </div>
        ))}
      </dl>
      {fullReturnCount > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">Sales returned in full do not count.</p>
      )}
    </div>
  );
}
