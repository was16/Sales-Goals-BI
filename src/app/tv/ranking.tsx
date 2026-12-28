"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ProgressBar } from "@/app/org/[orgId]/dashboard/progress-bar";
import { countText } from "@/app/org/[orgId]/dashboard/progress-card";
import { formatPercent } from "@/lib/money";
import type { Tv } from "@/server/tv/schema";
import { monthAmounts, Reached, TodayLine } from "./company";

const PAGE_SIZE = 8;
const PAGE_DURATION = 15_000;

type Sellers = NonNullable<Tv["ranking"]>;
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

export function Ranking({ sellers, tv }: { sellers: Sellers; tv: Options }) {
  const pageCount = Math.max(1, Math.ceil(sellers.length / PAGE_SIZE));
  const page = usePage(pageCount);
  // The same height for the rows of every page, also of the last one.
  const rowCount = pageCount > 1 ? PAGE_SIZE : sellers.length;

  return (
    <section className="flex min-w-0 flex-col rounded-xl bg-card p-[1em] ring-1 ring-foreground/10 lg:min-h-0">
      <div className="flex items-baseline justify-between gap-[1em]">
        <h2 className="text-[1.25em] font-medium">Ranking</h2>
        {pageCount > 1 && (
          <p className="text-muted-foreground">
            Page {page + 1} of {pageCount}
          </p>
        )}
      </div>
      {sellers.length === 0 ? (
        <p className="text-muted-foreground">No sellers have joined yet.</p>
      ) : (
        <ol
          style={{ "--rows": rowCount } as CSSProperties}
          className="grid divide-y lg:min-h-0 lg:flex-1 lg:grid-rows-[repeat(var(--rows),minmax(0,1fr))]"
        >
          {sellers.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((seller) => (
            <Row key={seller.key} seller={seller} tv={tv} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Row({ seller, tv }: { seller: Sellers[number]; tv: Options }) {
  const { name, position, month, sale_count } = seller;
  const money = monthAmounts(seller, tv.currency);

  return (
    <li className="grid min-w-0 content-center gap-[0.25em] py-[0.75em] leading-tight lg:py-0">
      <div className="flex flex-wrap items-center gap-x-[0.75em] lg:flex-nowrap">
        <span className="min-w-[1.5em] text-right text-[1.25em] text-muted-foreground">
          {position ?? (
            <>
              <span aria-hidden>–</span>
              <span className="sr-only">No position</span>
            </>
          )}
        </span>
        <span className="min-w-0 grow basis-2/5 text-[1.25em] font-medium wrap-anywhere lg:basis-0 lg:truncate">
          {name}
        </span>
        {month?.reached && (
          // On a phone, goes below the name instead of squeezing it.
          <span className="order-last pl-[2.6em] lg:order-none lg:pl-0">
            <Reached>Goal reached</Reached>
          </span>
        )}
        <span className="shrink-0 text-[1.25em] font-semibold">
          {month ? formatPercent(month.percent) : "No goal"}
        </span>
      </div>
      <div className="grid gap-[0.25em] pl-[2.6em]">
        {month && <ProgressBar percent={month.percent} />}
        <div className="flex flex-wrap items-center gap-x-[1.5em] lg:flex-nowrap lg:whitespace-nowrap">
          {tv.ranking_order === "sales" && <p>{countText(sale_count, "sale")}</p>}
          {money && <p className="wrap-anywhere">{money}</p>}
          <TodayLine numbers={seller} currency={tv.currency} />
        </div>
      </div>
    </li>
  );
}
