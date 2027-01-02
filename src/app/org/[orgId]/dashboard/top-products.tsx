"use client";

import { useState } from "react";
import { useFormat, useTexts } from "@/components/language";
import { ProgressBar } from "@/components/progress-bar";
import { Segmented } from "@/components/segmented";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Currency } from "@/lib/money";
import type { TopProducts } from "@/server/dashboard/view";
import { commonTexts } from "@/texts/common";
import { dashboardTexts } from "@/texts/dashboard";

const ORDERS = ["byCount", "byAmount"] as const;

/** The best-selling products. Both orders are already here, so changing it asks for nothing. */
export function TopProductsCard({
  products,
  currency,
}: {
  products: TopProducts;
  currency: Currency;
}) {
  const [order, setOrder] = useState<keyof TopProducts>("byCount");
  const texts = useTexts(dashboardTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const rows = products[order];

  return (
    <Card className="gap-2 [--card-spacing:--spacing(4)] xl:shrink-0">
      <CardHeader className="gap-0">
        <CardTitle>
          <h2>{texts.topProducts}</h2>
        </CardTitle>
        <CardDescription className="text-xs">{texts.topProductsNote}</CardDescription>
        <CardAction>
          <Segmented
            legend={texts.orderOfProducts}
            options={ORDERS.map((value) => ({ value, label: texts[value] }))}
            value={order}
            onChange={setOrder}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{texts.noProducts}</p>
        ) : (
          <ol className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto_auto]">
            {rows.map(({ name, saleCount, amount, share }) => (
              <li
                key={name}
                className="col-span-full grid min-h-7 grid-cols-subgrid items-center gap-y-1 py-1 sm:py-0"
              >
                <span className="line-clamp-2 leading-tight wrap-anywhere" title={name}>
                  {name}
                </span>
                <span className="order-last col-span-full sm:order-none sm:col-span-1">
                  <ProgressBar percent={share} />
                </span>
                <span className={order === "byCount" ? "text-right font-semibold" : "text-right text-muted-foreground"}>
                  {common.sales(saleCount, format.count(saleCount))}
                </span>
                <span className={order === "byAmount" ? "text-right font-semibold" : "text-right text-muted-foreground"}>
                  {format.money(amount, currency)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
