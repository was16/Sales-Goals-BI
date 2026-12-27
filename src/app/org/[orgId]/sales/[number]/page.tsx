import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { requireOrganization } from "@/server/organizations/service";
import { getSale } from "@/server/sales/service";
import { CancelReturnForm, CancelSaleForm, ReturnSaleForm } from "./sale-forms";

export const metadata: Metadata = { title: "Sale" };

export default async function SalePage({ params }: PageProps<"/org/[orgId]/sales/[number]">) {
  const { orgId, number } = await params;
  const { currency } = await requireOrganization(orgId);
  const sale = await getSale(orgId, number);
  if (!sale) notFound();

  const money = (amount: number) => formatMoney(amount, currency);
  const details = [
    { label: "Day", value: formatDay(sale.day) },
    { label: "Seller", value: sale.sellerName },
    { label: "Amount", value: sale.canceled ? <s>{money(sale.amount)}</s> : money(sale.amount) },
    ...(sale.canceled
      ? []
      : [
          { label: "Returned", value: money(sale.returned) },
          { label: "Amount left", value: money(sale.left) },
        ]),
    ...(sale.externalId === null ? [] : [{ label: "External id", value: sale.externalId }]),
  ];

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <h1>Sale #{sale.number}</h1>
            {sale.source === "webhook" && <Badge variant="outline">Webhook</Badge>}
            {sale.canceled && <Badge variant="secondary">Canceled</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <dl className="grid gap-2 sm:max-w-sm">
            {details.map(({ label, value }) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          {sale.canCancel && (
            <CancelSaleForm organizationId={orgId} saleId={sale.id} number={sale.number} />
          )}
        </CardContent>
      </Card>

      {sale.canReturn && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Register a return</h2>
            </CardTitle>
            <CardDescription>
              For the whole amount left or for part of it. It counts today.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReturnSaleForm organizationId={orgId} saleId={sale.id} left={sale.left} />
          </CardContent>
        </Card>
      )}

      {sale.returns.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Returns</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {sale.returns.map(({ id, day, amount, canceled, canCancel }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span>{formatDay(day)}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    {canceled && <Badge variant="secondary">Canceled</Badge>}
                    {canceled ? <s>{money(amount)}</s> : money(amount)}
                  </span>
                  {canCancel && (
                    <CancelReturnForm organizationId={orgId} returnId={id} amount={money(amount)} />
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
