import type { Metadata } from "next";
import Link from "next/link";
import { MonthNav } from "@/components/month-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { canManage, requireOrganization } from "@/server/organizations/service";
import { getSales } from "@/server/sales/service";
import { FindSaleForm, RecordSaleForm } from "./sales-forms";

export const metadata: Metadata = { title: "Sales" };

export default async function SalesPage({ params, searchParams }: PageProps<"/org/[orgId]/sales">) {
  const { orgId } = await params;
  const { currency, role, displayName } = await requireOrganization(orgId);
  const query = await searchParams;
  const { month, currentMonth, total, sales, returns, sellers, products } = await getSales(orgId, {
    month: query.month,
    page: query.page,
    returnsPage: query.returnsPage,
  });
  const pageUrl = `/org/${orgId}/sales`;

  const pageLink = (page: number, returnsPage: number) =>
    `${pageUrl}?${new URLSearchParams({ month, page: String(page), returnsPage: String(returnsPage) })}`;
  const saleLink = (number: number) => (
    <Link href={`${pageUrl}/${number}`} className="underline underline-offset-4">
      #{number}
    </Link>
  );
  const amountText = (amount: number, canceled: boolean) =>
    canceled ? (
      <span className="flex flex-wrap items-center justify-end gap-2">
        <Badge variant="secondary">Canceled</Badge>
        <s>{formatMoney(amount, currency)}</s>
      </span>
    ) : (
      formatMoney(amount, currency)
    );

  return (
    <>
      <div className="grid gap-2">
        <MonthNav
          month={month}
          currentMonth={currentMonth}
          lastMonth={currentMonth}
          pageUrl={pageUrl}
        />
        <p>
          Net total: <strong className="font-medium">{formatMoney(total, currency)}</strong>
        </p>
      </div>

      {products && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Record a sale</h2>
            </CardTitle>
            <CardDescription>The sale is always recorded with today&apos;s date.</CardDescription>
          </CardHeader>
          <CardContent>
            {products.length === 0 ? (
              <p className="text-muted-foreground">
                There are no products to sell yet.{" "}
                {canManage(role) ? (
                  <Link
                    href={`/org/${orgId}/settings/products`}
                    className="underline underline-offset-4"
                  >
                    Open the list of products
                  </Link>
                ) : (
                  "Ask an owner or a manager to add them."
                )}
              </p>
            ) : sellers?.length === 0 ? (
              <p className="text-muted-foreground">No sellers have joined yet.</p>
            ) : (
              <RecordSaleForm
                organizationId={orgId}
                sellers={sellers}
                sellerName={displayName}
                products={products}
                currency={currency}
              />
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Find a sale</h2>
          </CardTitle>
          <CardDescription>Opens a sale of any month.</CardDescription>
        </CardHeader>
        <CardContent>
          <FindSaleForm organizationId={orgId} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Sales</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {sales.items.length === 0 ? (
            <p className="text-muted-foreground">No sales in this month.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sale</TableHead>
                  <TableHead>Day</TableHead>
                  {sellers && <TableHead>Seller</TableHead>}
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.items.map(({ number, day, sellerName, amount, returned, canceled, source }) => (
                  <TableRow key={number}>
                    <TableCell className="whitespace-normal">
                      <span className="flex flex-wrap items-center gap-2">
                        {saleLink(number)}
                        {source === "webhook" && <Badge variant="outline">Webhook</Badge>}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal">{formatDay(day)}</TableCell>
                    {sellers && (
                      <TableCell className="min-w-20 whitespace-normal wrap-anywhere">{sellerName}</TableCell>
                    )}
                    <TableCell className="text-right whitespace-normal">
                      {amountText(amount, canceled)}
                      {returned > 0 && (
                        <p className="text-muted-foreground">
                          {formatMoney(returned, currency)} returned
                        </p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pages
            label="Pages of sales"
            newer={sales.page > 1 ? pageLink(sales.page - 1, returns.page) : null}
            older={sales.hasNext ? pageLink(sales.page + 1, returns.page) : null}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Returns</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {returns.items.length === 0 ? (
            <p className="text-muted-foreground">No returns in this month.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sale</TableHead>
                  <TableHead>Day</TableHead>
                  {sellers && <TableHead>Seller</TableHead>}
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returns.items.map(({ id, saleNumber, day, sellerName, amount, canceled }) => (
                  <TableRow key={id}>
                    <TableCell>{saleLink(saleNumber)}</TableCell>
                    <TableCell className="whitespace-normal">{formatDay(day)}</TableCell>
                    {sellers && (
                      <TableCell className="min-w-20 whitespace-normal wrap-anywhere">{sellerName}</TableCell>
                    )}
                    <TableCell className="text-right whitespace-normal">{amountText(amount, canceled)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pages
            label="Pages of returns"
            newer={returns.page > 1 ? pageLink(sales.page, returns.page - 1) : null}
            older={returns.hasNext ? pageLink(sales.page, returns.page + 1) : null}
          />
        </CardContent>
      </Card>
    </>
  );
}

function Pages({
  label,
  newer,
  older,
}: {
  label: string;
  newer: string | null;
  older: string | null;
}) {
  if (!newer && !older) return null;
  return (
    <nav aria-label={label} className="flex gap-2">
      {newer && (
        <Button asChild variant="outline" size="sm">
          <Link href={newer}>Newer</Link>
        </Button>
      )}
      {older && (
        <Button asChild variant="outline" size="sm">
          <Link href={older}>Older</Link>
        </Button>
      )}
    </nav>
  );
}
