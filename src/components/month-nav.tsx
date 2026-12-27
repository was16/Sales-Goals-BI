import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatMonth, shiftMonth } from "@/lib/month";

/** The title of a page about one month, with links to other months. */
export function MonthNav({
  month,
  currentMonth,
  lastMonth,
  pageUrl,
  query = {},
}: {
  month: string;
  currentMonth: string;
  /** There is no link past this month. */
  lastMonth?: string;
  pageUrl: string;
  /** Other parameters that the links keep. */
  query?: Record<string, string>;
}) {
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = lastMonth !== undefined && month >= lastMonth ? null : shiftMonth(month, 1);
  const link = (monthQuery: { month?: string }) => {
    const search = new URLSearchParams({ ...monthQuery, ...query }).toString();
    return search ? `${pageUrl}?${search}` : pageUrl;
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-medium">{formatMonth(month)}</h1>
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
      </nav>
    </div>
  );
}
