import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Products</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sale.lines.length === 0 ? (
            <p className="text-muted-foreground">
              This sale was recorded before the app had products.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sale.lines.map(({ id, name, code, price, listPrice }) => (
                  <TableRow key={id}>
                    <TableCell className="whitespace-normal wrap-anywhere">
                      <p className="font-medium">{name}</p>
                      <p className="text-muted-foreground">{code}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      <p>{money(price)}</p>
                      {price !== listPrice && (
                        <p className="text-muted-foreground">List price: {money(listPrice)}</p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
              {sale.lines.length === 0
                ? "For the whole amount left or for part of it."
                : "For all the products left or for some of them."}{" "}
              It counts today.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReturnSaleForm
              organizationId={orgId}
              saleId={sale.id}
              left={sale.left}
              lines={sale.lines}
              currency={currency}
            />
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
              {sale.returns.map(({ id, day, amount, canceled, canCancel, items, fee, refunded }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid min-w-0 gap-1">
                    <span>{formatDay(day)}</span>
                    {items.map((name, index) => (
                      <span key={index} className="text-muted-foreground wrap-anywhere">
                        {name}
                      </span>
                    ))}
                    {fee > 0 && (
                      <span className="text-muted-foreground">
                        {money(refunded)} refunded, {money(fee)} fee
                      </span>
                    )}
                  </div>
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
