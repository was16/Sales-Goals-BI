import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { Card } from "@/components/ui/card";
import type { Format } from "@/lib/format";
import type { Currency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Summary, Today } from "@/server/dashboard/view";
import { getFormat, getTexts } from "@/server/language";
import { commonTexts } from "@/texts/common";
import { dashboardTexts } from "@/texts/dashboard";

type Words = { texts: (typeof dashboardTexts)["en"]; format: Format };

function workingDaysLeftText({ workingDaysLeft, isWorkingDay }: Today, { texts, format }: Words) {
  const count = format.count(workingDaysLeft);
  if (workingDaysLeft === 0) return texts.noDaysLeft;
  if (!isWorkingDay) return texts.daysLeft(workingDaysLeft, count);
  if (workingDaysLeft === 1) return texts.lastDay;
  return texts.daysLeftWithToday(workingDaysLeft, count);
}

/** The lines of the block "Today". */
function describeStatus(today: Today, currency: Currency, words: Words) {
  const { texts, format } = words;
  const { isWorkingDay, net, status, dailyGoal } = today;
  const netText = texts.netToday(format.money(net, currency));
  const daysLeftText = workingDaysLeftText(today, words);
  const dayOff = isWorkingDay ? [] : [texts.todayIsDayOff];

  switch (status) {
    case "open": {
      const goalText = format.money(dailyGoal ?? 0, currency);
      return isWorkingDay
        ? [texts.todayGoal(goalText), netText, daysLeftText]
        : [...dayOff, netText, texts.nextDaysGoal(goalText), daysLeftText];
    }
    case "reached_before":
      return [...dayOff, texts.reachedBefore, netText, daysLeftText];
    case "reached_today":
      return [...dayOff, texts.reachedToday, netText, daysLeftText];
    case "reopened":
      return [...dayOff, texts.reopened, netText, daysLeftText];
    case "no_days_left":
      return [isWorkingDay ? texts.reopenedOnLastDay : texts.monthIsOver, netText];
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

async function GoalCell({
  title,
  goalLabel,
  summary,
  currency,
}: ComponentProps<typeof MonthStrip>) {
  const [texts, common, format] = await Promise.all([
    getTexts(dashboardTexts),
    getTexts(commonTexts),
    getFormat(),
  ]);
  const { net, goal, percent, difference, today } = summary;

  if (goal === null || percent === null || difference === null) {
    return (
      <div className={CELL}>
        <p className="text-muted-foreground">{title}</p>
        <p className="font-heading text-3xl font-medium text-heading">{format.money(net, currency)}</p>
        <p className="text-muted-foreground">{texts.netAmount}</p>
        <p>{texts.noGoalThisMonth}</p>
      </div>
    );
  }

  return (
    <div className={cn(CELL, "grid content-start gap-1.5")}>
      <div className="flex flex-wrap justify-between gap-x-4 text-muted-foreground">
        <p>{goalLabel}</p>
        <p>
          {texts.netOfGoal(
            <span className="font-medium text-foreground">{format.money(net, currency)}</span>,
            format.money(goal, currency),
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <p className="font-heading text-3xl font-medium text-heading">{format.percent(percent)}</p>
        {difference < 0 ? (
          <p>{texts.left(format.money(-difference, currency))}</p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2">
            <span className="flex items-center gap-1 font-medium">
              <Check aria-hidden className="size-4" />
              {common.goalReached}
            </span>
            {difference > 0 && <span>{texts.aboveGoal(format.money(difference, currency))}</span>}
          </p>
        )}
      </div>
      <ProgressBar percent={percent} mark={today?.daysPassedPercent ?? undefined} />
      {today && today.daysPassedPercent !== null && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          {(today.isWorkingDay ? texts.daysPassedWithToday : texts.daysPassed)(
            format.percent(today.daysPassedPercent),
          )}
        </p>
      )}
    </div>
  );
}

async function TodayCell({ today, currency }: { today: Today; currency: Currency }) {
  const [texts, format] = await Promise.all([getTexts(dashboardTexts), getFormat()]);
  const [first, ...others] = describeStatus(today, currency, { texts, format });
  return (
    <div className={CELL}>
      <h3 className="font-sans text-sm font-normal tracking-normal text-muted-foreground">
        {texts.today}
      </h3>
      <p className="text-base font-medium">{first}</p>
      {others.map((line) => (
        <p key={line} className="text-[13px]">
          {line}
        </p>
      ))}
    </div>
  );
}

async function ForecastCell({ today, currency }: { today: Today; currency: Currency }) {
  const [texts, format] = await Promise.all([getTexts(dashboardTexts), getFormat()]);
  const { forecast, workingDaysLeft } = today;
  return (
    <div className={CELL}>
      <h3 className="font-sans text-sm font-normal tracking-normal text-muted-foreground">
        {texts.forecast}
      </h3>
      {forecast ? (
        <>
          <p className="font-heading text-xl font-medium text-heading">
            {format.money(forecast.amount, currency)}
          </p>
          <p className="text-[13px] text-muted-foreground">{texts.currentRate}</p>
          {forecast.percent !== null && (
            <p className="text-[13px]">{texts.ofGoal(format.percent(forecast.percent))}</p>
          )}
        </>
      ) : (
        <p>{workingDaysLeft === 0 ? texts.daysAreOver : texts.noForecast}</p>
      )}
    </div>
  );
}

async function TotalsCell({ summary, currency }: { summary: Summary; currency: Currency }) {
  const [texts, common, format] = await Promise.all([
    getTexts(dashboardTexts),
    getTexts(commonTexts),
    getFormat(),
  ]);
  const { sold, returned, saleCount, returnCount, fullReturnCount } = summary;
  const totals = [
    { label: texts.sold, amount: sold, count: common.sales(saleCount, format.count(saleCount)) },
    {
      label: texts.returned,
      amount: returned,
      count: texts.returns(returnCount, format.count(returnCount)),
    },
  ];
  return (
    <div className={CELL}>
      <dl className="grid gap-1.5">
        {totals.map(({ label, amount, count }) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-heading text-lg leading-tight font-medium text-heading">
                {format.money(amount, currency)}
              </span>
              <span className="text-[13px] text-muted-foreground">{count}</span>
            </dd>
          </div>
        ))}
      </dl>
      {fullReturnCount > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">{texts.fullReturns}</p>
      )}
    </div>
  );
}
