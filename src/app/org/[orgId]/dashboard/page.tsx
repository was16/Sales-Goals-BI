import type { Metadata } from "next";
import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { Button } from "@/components/ui/button";
import { TV_PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { getDashboard } from "@/server/dashboard/service";
import type { Direction, Order } from "@/server/dashboard/view";
import { getTexts } from "@/server/language";
import { requireOrganization } from "@/server/organizations/service";
import { dashboardTexts } from "@/texts/dashboard";
import { ChartCard } from "./chart-card";
import { MonthStrip } from "./month-strip";
import { TeamGoals } from "./team-goals";
import { TopProductsCard } from "./top-products";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(dashboardTexts)).title };
}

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
  const { month, currentMonth, own, company, ranking, days, products, order, direction } =
    await getDashboard(orgId, {
      month: query.month,
      order: query.order,
      direction: query.direction,
    });
  const texts = await getTexts(dashboardTexts);
  const pageUrl = `/org/${orgId}/dashboard`;
  const hasLeftColumn = days !== null || products !== null;

  return (
    // From 1280 px on, at least as tall as the window, without the padding of the layout.
    <div data-wide className="grid gap-4 xl:flex xl:min-h-[calc(100dvh-2.5rem)] xl:flex-col">
      <MonthNav
        month={month}
        currentMonth={currentMonth}
        lastMonth={currentMonth}
        pageUrl={pageUrl}
        query={rankingQuery(order, direction)}
        actions={
          TV_PERMISSIONS.some((permission) => permissions.includes(permission)) && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/tv/${orgId}`}>{texts.tvMode}</Link>
            </Button>
          )
        }
      />
      {own && (
        <MonthStrip
          title={texts.yourMonth}
          goalLabel={texts.yourGoal}
          summary={own}
          currency={currency}
        />
      )}
      {company && (
        <MonthStrip
          title={texts.company}
          goalLabel={texts.companyGoal}
          summary={company}
          currency={currency}
        />
      )}
      {(ranking || hasLeftColumn) && (
        <div
          className={cn(
            "grid gap-4 xl:flex-1",
            ranking && hasLeftColumn && "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
          )}
        >
          {/* First, because on narrow screens it comes before the chart. */}
          {ranking && (
            <TeamGoals
              sellers={ranking}
              currency={currency}
              order={order}
              direction={direction}
              link={(newOrder, newDirection) =>
                `${pageUrl}?${new URLSearchParams({ month, ...rankingQuery(newOrder, newDirection) })}`
              }
              className={hasLeftColumn ? "xl:order-last" : undefined}
            />
          )}
          {hasLeftColumn && (
            // Not taller than the window, so that a long list of sellers does not stretch the chart.
            <div className="grid min-w-0 gap-4 xl:flex xl:max-h-[max(100dvh,32rem)] xl:flex-col">
              {days && <ChartCard days={days} currency={currency} />}
              {products && <TopProductsCard products={products} currency={currency} />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
