"use client";

import type { ReactNode } from "react";
import { useFormat, useTexts } from "@/components/language";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { Currency } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { RankedSeller } from "@/server/dashboard/view";
import { commonTexts } from "@/texts/common";
import { dashboardTexts } from "@/texts/dashboard";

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
  const texts = useTexts(dashboardTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const { name, position, sold, returned, net, goal, percent, difference } = seller;
  const money = (amount: number) => format.money(amount, currency);
  const details: { label: string; value: string; count?: string }[] = [
    {
      label: texts.sold,
      value: money(sold),
      count: common.sales(seller.saleCount, format.count(seller.saleCount)),
    },
    {
      label: texts.returned,
      value: money(returned),
      count: texts.returns(seller.returnCount, format.count(seller.returnCount)),
    },
    { label: texts.netAmount, value: money(net) },
    { label: texts.goal, value: goal === null ? common.noGoal : money(goal) },
    ...(percent === null || difference === null
      ? []
      : [
          { label: texts.percentageOfGoal, value: format.percent(percent) },
          difference < 0
            ? { label: texts.leftToGoal, value: money(-difference) }
            : { label: texts.aboveTheGoal, value: money(difference) },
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
          {position === null
            ? texts.sellerWithoutPosition(name)
            : texts.sellerAt(format.count(position), name)}
        </span>
        {children}
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle className="wrap-anywhere">{name}</DialogTitle>
        <dl className="grid gap-2">
          {details.map(({ label, value, count }) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">
                {value}
                {count && ` (${count})`}
              </dd>
            </div>
          ))}
        </dl>
        {seller.fullReturnCount > 0 && (
          <p className="text-muted-foreground">{texts.fullReturns}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
