"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useFormat, useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { shiftMonth } from "@/lib/month";
import { commonTexts } from "@/texts/common";

/** The title of a page about one month, with links to other months. */
export function MonthNav({
  month,
  currentMonth,
  lastMonth,
  pageUrl,
  query = {},
  level = 1,
  actions,
}: {
  month: string;
  currentMonth: string;
  /** There is no link past this month. */
  lastMonth?: string;
  pageUrl: string;
  /** Other parameters that the links keep. */
  query?: Record<string, string>;
  /** Of the title. 2 inside Settings, which has its own. */
  level?: 1 | 2;
  /** What the page itself offers, beside the links. */
  actions?: ReactNode;
}) {
  const texts = useTexts(commonTexts);
  const format = useFormat();
  const Title = level === 1 ? "h1" : "h2";
  const previousMonth = shiftMonth(month, -1);
  const isLast = lastMonth !== undefined && month >= lastMonth;
  const nextMonth = isLast ? null : shiftMonth(month, 1);
  const link = (monthQuery: { month?: string }) => {
    const search = new URLSearchParams({ ...monthQuery, ...query }).toString();
    return search ? `${pageUrl}?${search}` : pageUrl;
  };

  const links = (
    <nav aria-label={texts.months} className="flex flex-wrap gap-2">
      {previousMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({ month: previousMonth })}>{texts.previousMonth}</Link>
        </Button>
      )}
      {month !== currentMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({})}>{texts.currentMonth}</Link>
        </Button>
      )}
      {nextMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({ month: nextMonth })}>{texts.nextMonth}</Link>
        </Button>
      )}
    </nav>
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Title className="text-xl font-medium first-letter:uppercase">{format.month(month)}</Title>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">
          {links}
          {actions}
        </div>
      ) : (
        links
      )}
    </div>
  );
}
