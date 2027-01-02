"use client";

import { Medal, Trophy } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useFormat, useTexts } from "@/components/language";
import { ProgressBar } from "@/components/progress-bar";
import { initials } from "@/lib/initials";
import { splitPodium } from "@/lib/podium";
import type { Tv } from "@/server/tv/schema";
import { commonTexts } from "@/texts/common";
import { tvTexts } from "@/texts/tv";
import { monthAmounts, Reached, TodayLine } from "./company";

/** How many sellers a page of the list has, under a podium and without one. */
const PAGE_SIZE = { underPodium: 5, alone: 8 };
const PAGE_DURATION = 15_000;

type Seller = NonNullable<Tv["ranking"]>[number];
type Options = Pick<Tv, "currency" | "ranking_order">;

/** Goes from page to page. Returns the number of the current one, from 0. */
function usePage(pageCount: number) {
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    if (pageCount < 2) return;
    const interval = window.setInterval(() => setTurns((last) => last + 1), PAGE_DURATION);
    return () => window.clearInterval(interval);
  }, [pageCount]);
  return turns % pageCount;
}

export function Ranking({ sellers, tv }: { sellers: Seller[]; tv: Options }) {
  const texts = useTexts(tvTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const { podium, others } = splitPodium(
    sellers.map((seller) => ({ ...seller, aboveZero: seller.above_zero })),
  );
  const pageSize = podium.length > 0 ? PAGE_SIZE.underPodium : PAGE_SIZE.alone;
  const pageCount = Math.max(1, Math.ceil(others.length / pageSize));
  const page = usePage(pageCount);
  // The same height for the rows of every page, also of the last one.
  const rowCount = pageCount > 1 ? pageSize : others.length;

  return (
    <section className="flex min-w-0 flex-col gap-[0.5em] rounded-xl bg-card p-[1em] ring-1 ring-foreground/10 lg:min-h-0">
      <div className="flex items-baseline justify-between gap-[1em]">
        <h2 className="text-[1.25em] font-medium">{texts.ranking}</h2>
        {pageCount > 1 && (
          <p className="text-muted-foreground">
            {texts.page(format.count(page + 1), format.count(pageCount))}
          </p>
        )}
      </div>
      {sellers.length === 0 && <p className="text-muted-foreground">{common.noSellers}</p>}
      {podium.length > 0 && (
        <ol className="flex justify-center gap-[0.5em] max-lg:flex-col lg:max-h-[24em] lg:min-h-0 lg:flex-[2_1_0%]">
          {podium.map((seller, index) => (
            <Place key={seller.key} index={index} seller={seller} tv={tv} />
          ))}
        </ol>
      )}
      {others.length > 0 && (
        <ol
          start={podium.length + 1 + page * pageSize}
          style={{ "--rows": rowCount } as CSSProperties}
          // The podium takes what the rows leave.
          className="grid grid-cols-[minmax(0,1fr)] divide-y lg:flex-[1_0_auto] lg:grid-rows-[repeat(var(--rows),minmax(3.6em,1fr))]"
        >
          {others.slice(page * pageSize, (page + 1) * pageSize).map((seller) => (
            <Row key={seller.key} seller={seller} tv={tv} />
          ))}
        </ol>
      )}
    </section>
  );
}

/** Where each place goes on large screens. The first one is in the middle, and the highest. */
const PODIUM = ["lg:order-2", "lg:order-1 lg:pt-[0.5em]", "lg:order-3 lg:pt-[0.9em]"];

function Place({ index, seller, tv }: { index: number; seller: Seller; tv: Options }) {
  const texts = useTexts(tvTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const { name, position, month, sale_count } = seller;
  const money = monthAmounts(seller, tv.currency, { texts, format });
  // Someone who shares the first position is also first.
  const isFirst = position === 1;
  const Prize = isFirst ? Trophy : Medal;

  return (
    <li
      className={`flex min-w-0 flex-col items-center gap-[0.25em] text-center leading-tight lg:w-1/3 lg:max-w-[18em] ${PODIUM[index]}`}
    >
      <span
        aria-hidden
        className={`grid size-[1.9em] shrink-0 place-items-center rounded-full font-semibold ring-1 ring-tint-border ring-inset ${isFirst ? "bg-primary text-primary-foreground" : "bg-tint text-link"}`}
      >
        {initials(name)}
      </span>
      <p className="w-full shrink-0 text-[1.1em] font-medium wrap-anywhere lg:truncate">{name}</p>
      <div
        className={`flex w-full flex-1 flex-col items-center justify-center gap-[0.2em] rounded-lg border p-[0.35em] lg:min-h-0 ${isFirst ? "border-tint-border bg-tint" : "bg-muted"}`}
      >
        <p className="flex items-center gap-[0.35em]">
          <Prize aria-hidden className="size-[1.1em]" />
          {position !== null && common.place(position)}
          <span className="ml-[0.25em] text-[1.25em] font-semibold">
            {month ? format.percent(month.percent) : common.noGoal}
          </span>
        </p>
        {month && (
          <div className="w-full">
            <ProgressBar percent={month.percent} />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-[0.5em] gap-y-[0.25em]">
          {month?.reached && <Reached>{common.goalReached}</Reached>}
          {tv.ranking_order === "sales" && <p>{common.sales(sale_count, format.count(sale_count))}</p>}
        </div>
        {money && <p className="text-[0.8em] wrap-anywhere">{money}</p>}
        <div className="flex justify-center text-[0.8em]">
          <TodayLine numbers={seller} currency={tv.currency} />
        </div>
      </div>
    </li>
  );
}

function Row({ seller, tv }: { seller: Seller; tv: Options }) {
  const texts = useTexts(tvTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const { name, position, month, sale_count } = seller;
  const money = monthAmounts(seller, tv.currency, { texts, format });

  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-center gap-[0.2em] py-[0.75em] leading-tight lg:py-0">
      <div className="flex flex-wrap items-center gap-x-[0.75em] lg:flex-nowrap">
        <span className="min-w-[1.5em] text-right text-[1.25em] text-muted-foreground">
          {position ?? (
            <>
              <span aria-hidden>–</span>
              <span className="sr-only">{texts.noPosition}</span>
            </>
          )}
        </span>
        <span className="min-w-0 grow basis-2/5 text-[1.25em] font-medium wrap-anywhere lg:basis-0 lg:truncate">
          {name}
        </span>
        {month?.reached && (
          // On a phone, goes below the name instead of squeezing it.
          <span className="order-last pl-[2.6em] lg:order-none lg:pl-0">
            <Reached>{common.goalReached}</Reached>
          </span>
        )}
        <span className="shrink-0 text-[1.25em] font-semibold">
          {month ? format.percent(month.percent) : common.noGoal}
        </span>
      </div>
      <div className="grid gap-[0.2em] pl-[2.6em]">
        {month && <ProgressBar percent={month.percent} />}
        <div className="flex flex-wrap items-center gap-x-[1.5em] lg:flex-nowrap lg:text-[0.85em] lg:whitespace-nowrap lg:[&>p]:flex-nowrap">
          {tv.ranking_order === "sales" && <p>{common.sales(sale_count, format.count(sale_count))}</p>}
          {money && <p className="wrap-anywhere">{money}</p>}
          <TodayLine numbers={seller} currency={tv.currency} />
        </div>
      </div>
    </li>
  );
}
