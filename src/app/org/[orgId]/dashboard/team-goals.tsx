import { ArrowDown, ArrowUp, Check, Medal, Trophy } from "lucide-react";
import Link from "next/link";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { countText } from "@/lib/count";
import { initials } from "@/lib/initials";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import { placeText, splitPodium } from "@/lib/podium";
import { cn } from "@/lib/utils";
import type { Direction, Order, RankedSeller } from "@/server/dashboard/view";
import { SellerDetails } from "./seller-details";

const ORDERS: { value: Order; label: string }[] = [
  { value: "net", label: "Net amount" },
  { value: "goal", label: "% of goal" },
  { value: "sales", label: "Number of sales" },
];

type SellerProps = { seller: RankedSeller; order: Order; currency: Currency };

/** The number of the seller in the chosen order. */
function resultText({ seller, order, currency }: SellerProps) {
  switch (order) {
    case "net":
      return formatMoney(seller.net, currency);
    case "goal":
      return seller.percent === null ? "No goal" : formatPercent(seller.percent);
    case "sales":
      return countText(seller.saleCount, "sale");
  }
}

/** The goals of the sellers: the three first on a podium, and the others in a list. */
export function TeamGoals({
  sellers,
  currency,
  order,
  direction,
  link,
  className,
}: {
  sellers: RankedSeller[];
  currency: Currency;
  order: Order;
  direction: Direction;
  link: (order: Order, direction: Direction) => string;
  className?: string;
}) {
  const highestFirst = direction === "desc";
  const Arrow = highestFirst ? ArrowDown : ArrowUp;
  // A podium shows the best, so with the lowest first there is only the list.
  const { podium, others } = highestFirst ? splitPodium(sellers) : { podium: [], others: sellers };

  return (
    <Card className={cn("min-w-0 gap-3 [--card-spacing:--spacing(4)]", className)}>
      <CardHeader>
        <CardTitle>
          <h2>Team goals</h2>
        </CardTitle>
        {order === "sales" && (
          <CardDescription className="text-xs">
            Sales returned in full do not count in this order.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <nav aria-label="Order" className="flex flex-wrap gap-1.5">
          {ORDERS.map(({ value, label }) => (
            <Button
              key={value}
              asChild
              variant={value === order ? "default" : "outline"}
              size="sm"
              className="px-2 text-[13px]"
            >
              <Link
                href={link(value, direction)}
                scroll={false}
                aria-current={value === order ? "true" : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
          <Button asChild variant="ghost" size="icon-sm">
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
            </Link>
          </Button>
        </nav>
        {sellers.length === 0 && (
          <p className="text-muted-foreground">No sellers have joined yet.</p>
        )}
        {podium.length > 0 && (
          <ol className="flex min-h-52 justify-center gap-2 xl:max-h-68 xl:flex-[1_0_auto]">
            {podium.map((seller, index) => (
              <PodiumPlace key={index} index={index} seller={seller} order={order} currency={currency} />
            ))}
          </ol>
        )}
        {others.length > 0 && (
          <ol start={podium.length + 1} className="grid gap-1">
            {others.map((seller, index) => (
              <li key={index}>
                <SellerRow seller={seller} order={order} currency={currency} />
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

/** Where each place goes on the screen. The first one is in the middle, and the highest. */
const PODIUM = ["order-2", "order-1 pt-5", "order-3 pt-9"];

function PodiumPlace({ index, ...props }: SellerProps & { index: number }) {
  const { seller, order, currency } = props;
  const { name, position, percent } = seller;
  // Someone who shares the first position is also first.
  const isFirst = position === 1;
  const Prize = isFirst ? Trophy : Medal;

  return (
    <li className={cn("flex w-1/3 max-w-48 min-w-0", PODIUM[index])}>
      <SellerDetails
        seller={seller}
        currency={currency}
        className="group flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center text-[13px] leading-tight hover:bg-transparent"
      >
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full font-semibold ring-1 ring-tint-border ring-inset",
            isFirst ? "bg-primary text-primary-foreground" : "bg-tint text-link",
          )}
        >
          {initials(name)}
        </span>
        <span aria-hidden title={name} className="line-clamp-2 shrink-0 font-medium wrap-anywhere">
          {name}
        </span>
        <span
          className={cn(
            "flex w-full flex-1 flex-col gap-1 rounded-lg border px-1 py-2 sm:px-2 group-hover:border-border-strong",
            isFirst ? "border-tint-border bg-tint" : "bg-muted",
          )}
        >
          <span className="flex items-center justify-center gap-1 text-xs">
            <Prize aria-hidden className="size-4" />
            {position !== null && placeText(position)}
          </span>
          <span className="font-semibold wrap-anywhere sm:text-sm">{resultText(props)}</span>
          {percent === null ? (
            order !== "goal" && <span>No goal</span>
          ) : (
            <>
              <ProgressBar percent={percent} />
              {/* In the order by goal, it is already the result. */}
              {order !== "goal" && <span className="text-xs">{formatPercent(percent)}</span>}
            </>
          )}
        </span>
      </SellerDetails>
    </li>
  );
}

function SellerRow(props: SellerProps) {
  const { seller, currency } = props;
  const { name, position, goal, percent, difference } = seller;

  return (
    <SellerDetails
      seller={seller}
      currency={currency}
      className="flex w-full items-center gap-2.5 px-1 py-1.5 text-left text-[13px] leading-tight"
    >
      <span aria-hidden className="min-w-4 shrink-0 text-right text-muted-foreground">
        {position ?? "–"}
      </span>
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-link ring-1 ring-tint-border ring-inset"
      >
        {initials(name)}
      </span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex justify-between gap-3 text-sm">
          <span aria-hidden className="min-w-0 font-medium wrap-anywhere">
            {name}
          </span>
          <span className="shrink-0 font-semibold">{resultText(props)}</span>
        </span>
        {goal === null || percent === null || difference === null ? (
          props.order !== "goal" && <span className="text-muted-foreground">No goal</span>
        ) : (
          <>
            <ProgressBar percent={percent} />
            <span className="flex flex-wrap justify-between gap-x-3 text-muted-foreground">
              <span>
                {formatPercent(percent)} of {formatMoney(goal, currency)}
              </span>
              {difference < 0 ? (
                <span>{formatMoney(-difference, currency)} left</span>
              ) : (
                <span className="flex items-center gap-1 text-foreground">
                  <Check aria-hidden className="size-3.5" />
                  Goal reached
                </span>
              )}
            </span>
          </>
        )}
      </span>
    </SellerDetails>
  );
}
