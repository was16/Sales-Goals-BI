"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { countText } from "@/lib/count";
import { formatMoney, formatPercent, type Currency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { RankedSeller } from "@/server/dashboard/view";

/** A button with what the podium or the list shows of a seller. It opens their other numbers. */
export function SellerDetails({
  seller,
  currency,
  className,
  children,
}: {
  seller: RankedSeller;
  currency: Currency;
  className?: string;
  /** Only elements that go inside a button. */
  children: ReactNode;
}) {
  const { name, position, sold, returned, net, goal, percent, difference } = seller;
  const money = (amount: number) => formatMoney(amount, currency);
  const details = [
    { label: "Sold", value: `${money(sold)} (${countText(seller.saleCount, "sale")})` },
    { label: "Returned", value: `${money(returned)} (${countText(seller.returnCount, "return")})` },
    { label: "Net amount", value: money(net) },
    { label: "Goal", value: goal === null ? "No goal" : money(goal) },
    ...(percent === null || difference === null
      ? []
      : [
          { label: "Percentage of the goal", value: formatPercent(percent) },
          difference < 0
            ? { label: "Left", value: money(-difference) }
            : { label: "Above the goal", value: money(difference) },
        ]),
  ];

  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          "cursor-pointer rounded-lg hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          className,
        )}
      >
        <span className="sr-only">
          {position === null ? "No position" : `Position ${position}`}, {name}.
        </span>
        {children}
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle className="wrap-anywhere">{name}</DialogTitle>
        <dl className="grid gap-2">
          {details.map(({ label, value }) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {seller.fullReturnCount > 0 && (
          <p className="text-muted-foreground">Sales returned in full do not count.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
