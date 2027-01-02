import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getFormat, getTexts } from "@/server/language";
import { requireOrganization } from "@/server/organizations/service";
import { getSale } from "@/server/sales/service";
import { salesTexts } from "@/texts/sales";
import { CancelReturnForm, CancelSaleForm, ReturnSaleForm } from "./sale-forms";

/** One sale, for its page and for the dialog over the list. */
export async function SaleContent({
  organizationId,
  number,
  heading: Heading,
}: {
  organizationId: string;
  number: string;
  /** The title of the page or the one of the dialog. */
  heading: "h1" | typeof DialogTitle;
}) {
  const { currency } = await requireOrganization(organizationId);
  const sale = await getSale(organizationId, number);
  if (!sale) notFound();

  const [texts, format] = await Promise.all([getTexts(salesTexts), getFormat()]);
  const money = (amount: number) => format.money(amount, currency);
  const details = [
    { label: texts.day, value: format.day(sale.day) },
    { label: texts.seller, value: sale.sellerName },
    { label: texts.amount, value: sale.canceled ? <s>{money(sale.amount)}</s> : money(sale.amount) },
    ...(sale.canceled
      ? []
      : [
          { label: texts.returned, value: money(sale.returned) },
          { label: texts.amountLeft, value: money(sale.left) },
        ]),
    ...(sale.externalId === null ? [] : [{ label: texts.externalId, value: sale.externalId }]),
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pr-8">
        <Heading className="pr-0 font-heading text-base font-medium text-heading">
          {texts.saleTitle(String(sale.number))}
        </Heading>
        {sale.source === "webhook" && <Badge variant="outline">{texts.sources.webhook}</Badge>}
        {sale.canceled && <Badge variant="secondary">{texts.situations.canceled}</Badge>}
      </div>
      <dl className="grid gap-2 sm:max-w-sm">
        {details.map(({ label, value }) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {sale.canCancel && (
        <CancelSaleForm organizationId={organizationId} saleId={sale.id} number={sale.number} />
      )}

      <Section title={texts.products}>
        {sale.lines.length === 0 ? (
          <p className="text-muted-foreground">{texts.withoutProducts}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{texts.product}</TableHead>
                <TableHead className="text-right">{texts.price}</TableHead>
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
                      <p className="text-muted-foreground">{texts.listPrice(money(listPrice))}</p>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      {sale.canReturn && (
        <Section
          title={texts.registerTitle}
          description={sale.lines.length === 0 ? texts.registerByAmount : texts.registerByProduct}
        >
          <ReturnSaleForm
            organizationId={organizationId}
            saleId={sale.id}
            left={sale.left}
            lines={sale.lines}
            currency={currency}
          />
        </Section>
      )}

      {sale.returns.length > 0 && (
        <Section title={texts.returns}>
          <ul className="divide-y">
            {sale.returns.map(({ id, day, amount, canceled, canCancel, items, fee, refunded }) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="grid min-w-0 gap-1">
                  <span>{format.day(day)}</span>
                  {items.map((name, index) => (
                    <span key={index} className="text-muted-foreground wrap-anywhere">
                      {name}
                    </span>
                  ))}
                  {fee > 0 && (
                    <span className="text-muted-foreground">
                      {texts.refundedWithFee(money(refunded), money(fee))}
                    </span>
                  )}
                </div>
                <span className="flex flex-wrap items-center gap-2">
                  {canceled && <Badge variant="secondary">{texts.situations.canceled}</Badge>}
                  {canceled ? <s>{money(amount)}</s> : money(amount)}
                </span>
                {canCancel && (
                  <CancelReturnForm
                    organizationId={organizationId}
                    returnId={id}
                    amount={money(amount)}
                  />
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid min-w-0 gap-3 border-t pt-4">
      <div className="grid gap-1">
        <h2 className="font-heading font-medium text-heading">{title}</h2>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
