import { ArrowDown, ArrowUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/day";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import { TV_PERMISSIONS } from "@/lib/permissions";
import { getDashboard } from "@/server/dashboard/service";
import type { Day, Direction, Order } from "@/server/dashboard/view";
import { requireOrganization } from "@/server/organizations/service";
import { AccumulatedChart, DailyChart } from "./charts";
import { ProgressBar } from "./progress-bar";
import { countText, ProgressCard } from "./progress-card";

export const metadata: Metadata = { title: "Dashboard" };

const ORDERS: { value: Order; label: string }[] = [
  { value: "net", label: "Net amount" },
  { value: "goal", label: "% of goal" },
  { value: "sales", label: "Number of sales" },
];

type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

/** The parameters of the address, without the ones that have the default value. */
function rankingQuery(order: Order, direction: Direction): Record<string, string> {
  return { ...(order !== "net" && { order }), ...(direction !== "desc" && { direction }) };
}

export default async function DashboardPage({
  params,
  searchParams,
}: PageProps<"/org/[orgId]/dashboard">) {
  const { orgId } = await params;
  const { currency, permissions } = await requireOrganization(orgId);
  const query = await searchParams;
  const { month, currentMonth, own, company, ranking, days, order, direction } = await getDashboard(
    orgId,
    { month: query.month, order: query.order, direction: query.direction },
  );
  const pageUrl = `/org/${orgId}/dashboard`;

  return (
    <>
      {TV_PERMISSIONS.some((permission) => permissions.includes(permission)) && (
        <Button asChild variant="outline" size="sm" className="justify-self-end">
          <Link href={`/tv/${orgId}`}>TV mode</Link>
        </Button>
      )}
      <MonthNav
        month={month}
        currentMonth={currentMonth}
        lastMonth={currentMonth}
        pageUrl={pageUrl}
        query={rankingQuery(order, direction)}
      />
      {own && <ProgressCard title="Your month" summary={own} currency={currency} />}
      {company && <ProgressCard title="Company" summary={company} currency={currency} />}
      {ranking && (
        <RankingCard
          sellers={ranking}
          currency={currency}
          order={order}
          direction={direction}
          link={(newOrder, newDirection) =>
            `${pageUrl}?${new URLSearchParams({ month, ...rankingQuery(newOrder, newDirection) })}`
          }
        />
      )}
      {days && <ChartCards days={days} currency={currency} />}
    </>
  );
}

function RankingCard({
  sellers,
  currency,
  order,
  direction,
  link,
}: {
  sellers: NonNullable<Dashboard["ranking"]>;
  currency: Currency;
  order: Order;
  direction: Direction;
  link: (order: Order, direction: Direction) => string;
}) {
  const highestFirst = direction === "desc";
  const Arrow = highestFirst ? ArrowDown : ArrowUp;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Ranking</h2>
        </CardTitle>
        {order === "sales" && (
          <CardDescription>Sales returned in full do not count in this order.</CardDescription>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        <nav aria-label="Order" className="flex flex-wrap gap-2">
          {ORDERS.map(({ value, label }) => (
            <Button key={value} asChild variant={value === order ? "default" : "outline"} size="sm">
              <Link
                href={link(value, direction)}
                scroll={false}
                aria-current={value === order ? "true" : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
          <Button asChild variant="ghost" size="sm">
            <Link
              href={link(order, highestFirst ? "asc" : "desc")}
              scroll={false}
              aria-label={
                highestFirst
                  ? "Highest first. Change to lowest first"
                  : "Lowest first. Change to highest first"
              }
            >
              <Arrow aria-hidden />
              {highestFirst ? "Highest first" : "Lowest first"}
            </Link>
          </Button>
        </nav>
        {sellers.length === 0 ? (
          <p className="text-muted-foreground">No sellers have joined yet.</p>
        ) : (
          <ol className="divide-y">
            {sellers.map((seller, index) => (
              <li key={index} className="grid gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline gap-3">
                  <span className="min-w-5 text-right text-muted-foreground">
                    {seller.position ?? (
                      <>
                        <span aria-hidden>–</span>
                        <span className="sr-only">No position</span>
                      </>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">{seller.name}</span>
                  <span className="text-base font-semibold">{formatMoney(seller.net, currency)}</span>
                </div>
                <div className="grid gap-1 pl-8">
                  {seller.goal === null || seller.percent === null ? (
                    <p>No goal</p>
                  ) : (
                    <>
                      <ProgressBar percent={seller.percent} />
                      <p>
                        {formatPercent(seller.percent)} of {formatMoney(seller.goal, currency)}
                      </p>
                    </>
                  )}
                  <p className="text-muted-foreground">
                    Sold {formatMoney(seller.sold, currency)} ({countText(seller.saleCount, "sale")}) ·
                    Returned {formatMoney(seller.returned, currency)} (
                    {countText(seller.returnCount, "return")})
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

function ChartCards({ days, currency }: { days: Day[]; currency: Currency }) {
  const amount = (value: number | null) => (value === null ? "–" : formatMoney(value, currency));
  const hasGoal = days.some(({ pace }) => pace !== null);
  const hasDailyGoal = days.some(({ dailyGoal }) => dailyGoal !== null);
  const goalText = ({ isWorkingDay, dailyGoal }: Day) => {
    if (!isWorkingDay) return "Day off";
    return dailyGoal === 0 ? "Reached" : amount(dailyGoal);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Sales per day</h2>
          </CardTitle>
          <CardDescription>Net amount: sold − returned</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <DailyChart days={days} currency={currency} />
          <ChartTable
            columns={hasDailyGoal ? ["Day", "Amount", "Daily goal"] : ["Day", "Amount"]}
            rows={
              hasDailyGoal
                ? days.map((day) => [day.day, amount(day.net), goalText(day)])
                : days.filter(({ net }) => net !== null).map(({ day, net }) => [day, amount(net)])
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Accumulated</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <AccumulatedChart days={days} currency={currency} />
          <ChartTable
            columns={hasGoal ? ["Day", "Accumulated", "Even pace"] : ["Day", "Accumulated"]}
            rows={
              hasGoal
                ? days.map(({ day, accumulated, pace }) => [day, amount(accumulated), amount(pace)])
                : days
                    .filter(({ accumulated }) => accumulated !== null)
                    .map(({ day, accumulated }) => [day, amount(accumulated)])
            }
          />
        </CardContent>
      </Card>
    </>
  );
}

/** The numbers of a chart. The first column is the day. */
function ChartTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <details>
      <summary className="w-fit cursor-pointer">Show as a table</summary>
      <Table className="mt-2 tabular-nums">
        <TableHeader>
          <TableRow>
            {columns.map((column, index) => (
              <TableHead key={column} className={index > 0 ? "text-right" : undefined}>
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(([day, ...amounts]) => (
            <TableRow key={day}>
              <TableCell>{formatDay(day)}</TableCell>
              {amounts.map((text, index) => (
                <TableCell key={index} className="text-right">
                  {text}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </details>
  );
}
