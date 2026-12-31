import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { SelectField } from "@/components/form";
import { MonthNav } from "@/components/month-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/day";
import { formatMoney } from "@/lib/money";
import { formatMonth } from "@/lib/month";
import { cn } from "@/lib/utils";
import { canManage, requireOrganization } from "@/server/organizations/service";
import { getSales } from "@/server/sales/service";
import type { Situation } from "@/server/sales/view";
import { LIST_HEADING_ID } from "./list-heading";
import { NewSaleDialog } from "./new-sale-dialog";
import { FindSaleForm } from "./sales-forms";

export const metadata: Metadata = { title: "Sales" };

const SITUATIONS: Record<Situation, { label: string; className?: string }> = {
  active: { label: "Active", className: "border-tint-border bg-tint text-link" },
  partly_returned: { label: "Partly returned", className: "border-border bg-card text-foreground" },
  returned: { label: "Returned" },
  canceled: { label: "Canceled" },
};

/** What a row shows, of a sale or of a return. */
type Row = {
  key: string;
  saleNumber: number;
  day: string;
  sellerName: string;
  products: string[];
  /** Null for returns, which do not have one. */
  source: "manual" | "webhook" | null;
  situation: Situation;
  amount: number;
  /** Zero, unless a part came back. */
  returned: number;
};

export default async function SalesPage({ params, searchParams }: PageProps<"/org/[orgId]/sales">) {
  const { orgId } = await params;
  const { currency, role, displayName } = await requireOrganization(orgId);
  const { month, currentMonth, total, filters, sales, returns, sellers, filterProducts, products } =
    await getSales(orgId, await searchParams);

  const pageUrl = `/org/${orgId}/sales`;
  const money = (amount: number) => formatMoney(amount, currency);
  const isReturns = returns !== null;
  const list = sales ?? returns;

  // The addresses leave out everything that has the default value.
  const tabQuery: Record<string, string> = isReturns ? { tab: "returns" } : {};
  const filterQuery = Object.fromEntries(
    Object.entries(filters).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  const monthQuery: Record<string, string> = month === currentMonth ? {} : { month };
  const link = (query: Record<string, string>) => {
    const search = new URLSearchParams(query).toString();
    return search ? `${pageUrl}?${search}` : pageUrl;
  };
  const pageLink = (page: number) =>
    link({
      ...tabQuery,
      ...monthQuery,
      ...filterQuery,
      ...(page > 1 && { page: String(page) }),
    });
  const hasFilters = Object.keys(filterQuery).length > 0;

  const monthNav = {
    month,
    currentMonth,
    lastMonth: currentMonth,
    pageUrl,
    query: { ...tabQuery, ...filterQuery },
  };

  const rows: Row[] = sales
    ? sales.items.map(({ number, returned, situation, ...sale }) => ({
        ...sale,
        key: String(number),
        saleNumber: number,
        situation,
        returned: situation === "partly_returned" ? returned : 0,
      }))
    : (returns?.items ?? []).map(({ id, canceled, ...row }) => ({
        ...row,
        key: id,
        source: null,
        situation: canceled ? "canceled" : "active",
        returned: 0,
      }));

  return (
    <div data-wide className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      {products ? (
        <NewSaleDialog
          monthNav={monthNav}
          canManageProducts={canManage(role)}
          organizationId={orgId}
          sellers={sellers}
          sellerName={displayName}
          products={products}
          currency={currency}
        />
      ) : (
        <MonthNav {...monthNav} />
      )}

      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Lists" className="flex gap-2">
              {[
                { label: "Sales", isOpen: !isReturns },
                { label: "Returns", isOpen: isReturns, tab: "returns" },
              ].map(({ label, isOpen, tab }) => (
                <Button key={label} asChild variant={isOpen ? "default" : "outline"} size="sm">
                  <Link
                    href={link({ ...(tab && { tab }), ...monthQuery, ...filterQuery })}
                    aria-current={isOpen ? "page" : undefined}
                  >
                    {label}
                  </Link>
                </Button>
              ))}
            </nav>
            <p>
              Net total of {formatMonth(month)}:{" "}
              <strong className="font-medium">{money(total)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <Form
              action={pageUrl}
              className="grid w-full items-end gap-3 sm:grid-cols-2 md:flex md:w-auto md:flex-wrap"
            >
              {Object.entries({ ...tabQuery, ...monthQuery }).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              {sellers && (
                <div className="min-w-0 md:w-48">
                  <SelectField
                    label="Seller"
                    name="seller"
                    options={[
                      { value: "all", label: "All sellers" },
                      ...sellers.map(({ id, display_name }) => ({ value: id, label: display_name })),
                    ]}
                    defaultValue={filters.seller ?? "all"}
                  />
                </div>
              )}
              {filterProducts && (
                <div className="min-w-0 md:w-48">
                  <SelectField
                    label="Product"
                    name="product"
                    options={[
                      { value: "all", label: "All products" },
                      ...filterProducts.map(({ id, name }) => ({ value: id, label: name })),
                    ]}
                    defaultValue={filters.product ?? "all"}
                  />
                </div>
              )}
              <div className="min-w-0 md:w-36">
                <SelectField
                  label="Status"
                  name="status"
                  options={[
                    { value: "all", label: "All" },
                    { value: "active", label: "Not canceled" },
                    { value: "canceled", label: "Canceled" },
                  ]}
                  defaultValue={filters.status ?? "all"}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit">Filter</Button>
                {hasFilters && (
                  <Button asChild variant="outline">
                    <Link href={link({ ...tabQuery, ...monthQuery })}>Clear</Link>
                  </Button>
                )}
              </div>
            </Form>
            <div className="w-full sm:w-60">
              <FindSaleForm organizationId={orgId} />
            </div>
          </div>

          <h2 id={LIST_HEADING_ID} tabIndex={-1} className="sr-only">
            {isReturns ? "Returns" : "Sales"}
          </h2>
          {rows.length === 0 ? (
            <p className="text-muted-foreground">
              {isReturns
                ? hasFilters
                  ? "No returns match these filters."
                  : "No returns in this month."
                : hasFilters
                  ? "No sales match these filters."
                  : "No sales in this month."}
            </p>
          ) : (
            <Table className="max-md:[&_td]:px-0.5 max-md:[&_td]:align-top max-md:[&_th]:px-0.5">
              <TableHeader>
                <TableRow>
                  <TableHead>Sale</TableHead>
                  <TableHead>Day</TableHead>
                  {sellers && <TableHead className="max-md:hidden">Seller</TableHead>}
                  <TableHead className="max-md:hidden">Products</TableHead>
                  {!isReturns && <TableHead className="max-md:hidden">Source</TableHead>}
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ key, saleNumber, day, sellerName, products, source, ...row }) => (
                  <TableRow key={key} className="relative">
                    <TableCell className="whitespace-normal">
                      {/* Covers the whole row, so that a click anywhere opens the sale. */}
                      <Link
                        href={`${pageUrl}/${saleNumber}`}
                        scroll={false}
                        className="font-medium underline underline-offset-4 outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                      >
                        #{saleNumber}
                      </Link>
                      <Narrow className="min-w-17">
                        <Products names={products} />
                        {source && <p>{sourceText(source)}</p>}
                      </Narrow>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {formatDay(day)}
                      {sellers && <Narrow className="min-w-14">{sellerName}</Narrow>}
                    </TableCell>
                    {sellers && (
                      <TableCell className="whitespace-normal wrap-anywhere max-md:hidden">
                        {sellerName}
                      </TableCell>
                    )}
                    <TableCell className="whitespace-normal max-md:hidden">
                      <Products names={products} />
                    </TableCell>
                    {source && (
                      <TableCell className="text-muted-foreground max-md:hidden">
                        {sourceText(source)}
                      </TableCell>
                    )}
                    <TableCell className="whitespace-normal">
                      <Badge
                        variant="secondary"
                        className={cn("h-auto shrink whitespace-normal max-md:px-1", SITUATIONS[row.situation].className)}
                      >
                        {SITUATIONS[row.situation].label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-normal">
                      {row.situation === "canceled" ? <s>{money(row.amount)}</s> : money(row.amount)}
                      {row.returned > 0 && (
                        <p className="text-muted-foreground">{money(row.returned)} returned</p>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {list && (
            <Pages
              label={isReturns ? "Pages of returns" : "Pages of sales"}
              list={list}
              link={pageLink}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function sourceText(source: "manual" | "webhook") {
  return source === "webhook" ? "Webhook" : "By hand";
}

/** What has its own column on wider screens. */
function Narrow({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      className={cn("mt-1 grid gap-1 text-xs text-muted-foreground wrap-anywhere md:hidden", className)}
    >
      {children}
    </div>
  );
}

/** The first product, and how many more. */
function Products({ names }: { names: string[] }) {
  if (names.length === 0) {
    return (
      <p>
        <span aria-hidden>–</span>
        <span className="sr-only">Not recorded</span>
      </p>
    );
  }
  return (
    <p className="wrap-anywhere">
      {names[0]}
      {names.length > 1 && (
        <>
          {" "}
          <Badge variant="secondary">
            <span aria-hidden>+{names.length - 1}</span>
            <span className="sr-only">and {names.length - 1} more</span>
          </Badge>
        </>
      )}
    </p>
  );
}

function Pages({
  label,
  list: { page, count, pageSize },
  link,
}: {
  label: string;
  list: { page: number; count: number; pageSize: number };
  link: (page: number) => string;
}) {
  if (count === 0) return null;
  const last = Math.min(page * pageSize, count);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground">
        {(page - 1) * pageSize + 1}–{last} of {count}
      </p>
      {count > pageSize && (
        <nav aria-label={label} className="flex gap-2">
          {page > 1 && (
            <Button asChild variant="outline" size="sm">
              <Link href={link(page - 1)}>Newer</Link>
            </Button>
          )}
          {last < count && (
            <Button asChild variant="outline" size="sm">
              <Link href={link(page + 1)}>Older</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
