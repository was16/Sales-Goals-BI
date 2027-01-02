"use client";

import { Check } from "lucide-react";
import { useFormat, useTexts } from "@/components/language";
import { Badge } from "@/components/ui/badge";
import type { Format } from "@/lib/format";
import type { Currency } from "@/lib/money";
import type { Tv, TvNumbers } from "@/server/tv/schema";
import { commonTexts } from "@/texts/common";
import { tvTexts } from "@/texts/tv";

export function Reached({ children }: { children: string }) {
  return (
    <Badge className="h-auto text-[0.8em]">
      <Check aria-hidden className="size-[1em]!" />
      {children}
    </Badge>
  );
}

/** What the texts of the amounts need. */
type Words = { texts: (typeof tvTexts)["en"]; format: Format };

/** For example, "$10.00 of $20.00". */
function amountText(
  net: number,
  goal: number | null,
  currency: Currency,
  { texts, format }: Words,
) {
  const netText = format.money(net, currency);
  return goal === null ? netText : texts.amountOfGoal(netText, format.money(goal, currency));
}

/** The net and the goal of the month. Null when the amounts are hidden. */
export function monthAmounts({ amounts }: TvNumbers, currency: Currency | null, words: Words) {
  return amounts && currency ? amountText(amounts.net, amounts.goal, currency, words) : null;
}

/** How today is going. Nothing without a goal for today, unless the amounts are visible. */
export function TodayLine({
  numbers: { day, amounts },
  currency,
}: {
  numbers: TvNumbers;
  currency: Currency | null;
}) {
  const texts = useTexts(tvTexts);
  const format = useFormat();
  const money =
    amounts &&
    currency &&
    amountText(amounts.day_net, amounts.day_goal, currency, { texts, format });
  if (!day && !money) return null;
  return (
    <p className="flex flex-wrap items-center [justify-content:inherit] gap-x-[0.5em]">
      {day?.reached ? (
        <Reached>{texts.todayReached}</Reached>
      ) : (
        <span>{day ? texts.todayAt(format.percent(day.percent)) : texts.today}</span>
      )}
      {money && <span className="text-muted-foreground">{money}</span>}
    </p>
  );
}

/** The part of the goal that is done: full from 100% on, and empty from 0% down. */
function Ring({ percent }: { percent: number }) {
  const done = Math.min(Math.max(percent, 0), 100);
  const circle = { cx: 50, cy: 50, r: 44, fill: "none", strokeWidth: 9 };
  const text = useFormat().percent(percent);

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[16em]">
      <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90">
        <circle {...circle} className="stroke-track" />
        {done > 0 && (
          <circle
            {...circle}
            className="stroke-chart-1"
            pathLength={100}
            strokeDasharray={`${done} 100`}
          />
        )}
      </svg>
      <p
        // A number like "12,345.67%" has to fit inside too.
        className={`absolute inset-0 grid place-items-center leading-tight font-semibold ${text.length > 7 ? "text-[1.8em]" : "text-[2.5em]"}`}
      >
        {text}
      </p>
    </div>
  );
}

export function Company({
  numbers,
  tv,
}: {
  numbers: TvNumbers;
  tv: Pick<Tv, "currency" | "is_working_day" | "ranking_order">;
}) {
  const texts = useTexts(tvTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const { month, sale_count } = numbers;
  const money = monthAmounts(numbers, tv.currency, { texts, format });

  return (
    <section className="grid content-center justify-center justify-items-center gap-[0.75em] rounded-xl bg-card p-[1em] ring-1 ring-foreground/10 text-center lg:min-h-0">
      <h2 className="text-[1.25em] font-medium">{texts.company}</h2>
      {month ? (
        <>
          <Ring percent={month.percent} />
          {month.reached && (
            <p>
              <Reached>{common.goalReached}</Reached>
            </p>
          )}
        </>
      ) : (
        <p>{common.noGoal}</p>
      )}
      {money && <p className="wrap-anywhere">{money}</p>}
      {tv.ranking_order === "sales" && <p>{common.sales(sale_count, format.count(sale_count))}</p>}
      {!tv.is_working_day && <p>{texts.isDayOff}</p>}
      <TodayLine numbers={numbers} currency={tv.currency} />
    </section>
  );
}
