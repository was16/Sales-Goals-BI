import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatMonth, shiftMonth } from "@/lib/month";

/** The title of a page about one month, with links to other months. */
export function MonthNav({
  month,
  currentMonth,
  lastMonth,
  pageUrl,
  query = {},
  showAllMonths = false,
  actions,
}: {
  /** Null for all months. */
  month: string | null;
  currentMonth: string;
  /** There is no link past this month. */
  lastMonth?: string;
  pageUrl: string;
  /** Other parameters that the links keep. */
  query?: Record<string, string>;
  /** Adds a link to all months, with the month "all". */
  showAllMonths?: boolean;
  /** What the page itself offers, beside the links. */
  actions?: ReactNode;
}) {
  const previousMonth = month && shiftMonth(month, -1);
  const isLast = month === null || (lastMonth !== undefined && month >= lastMonth);
  const nextMonth = isLast ? null : shiftMonth(month, 1);
  const link = (monthQuery: { month?: string }) => {
    const search = new URLSearchParams({ ...monthQuery, ...query }).toString();
    return search ? `${pageUrl}?${search}` : pageUrl;
  };

  const links = (
    <nav aria-label="Months" className="flex flex-wrap gap-2">
      {previousMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({ month: previousMonth })}>Previous month</Link>
        </Button>
      )}
      {month !== currentMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({})}>Current month</Link>
        </Button>
      )}
      {nextMonth && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({ month: nextMonth })}>Next month</Link>
        </Button>
      )}
      {showAllMonths && month !== null && (
        <Button asChild variant="outline" size="sm">
          <Link href={link({ month: "all" })}>All months</Link>
        </Button>
      )}
    </nav>
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-medium">{month ? formatMonth(month) : "All months"}</h1>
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
