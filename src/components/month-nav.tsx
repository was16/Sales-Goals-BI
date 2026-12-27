import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMonth, shiftMonth } from "@/lib/month";

/** The title of a page about one month, with links to other months. */
export function MonthNav({
  month,
  currentMonth,
  lastMonth,
  pageUrl,
}: {
  month: string;
  currentMonth: string;
  /** There is no link past this month. */
  lastMonth?: string;
  pageUrl: string;
}) {
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = lastMonth !== undefined && month >= lastMonth ? null : shiftMonth(month, 1);

  return (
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
  );
}
