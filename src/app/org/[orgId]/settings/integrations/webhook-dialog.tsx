"use client";

import Link from "next/link";
import { CopyField } from "@/components/copy-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useBusyCount,
} from "@/components/ui/dialog";
import { formatDay } from "@/lib/day";
import type { Currency } from "@/lib/money";
import { CreateTokenForm, RevokeTokenForm } from "./token-forms";

export function WebhookDialog({
  name,
  organizationId,
  currency,
  webhookUrl,
  tokens,
  sellers,
  product,
}: {
  name: string;
  organizationId: string;
  currency: Currency;
  webhookUrl: string;
  /** Revoked ones have the day when it happened. */
  tokens: { id: string; label: string; createdOn: string; revokedOn: string | null }[];
  sellers: { id: string; name: string; code: string; canRecord: boolean }[];
  /** For the example. Null without any. */
  product: { code: string; price: number } | null;
}) {
  const { isBusy, onPendingChange } = useBusyCount();
  const productsLink = (text: string) => (
    <Link
      href={`/org/${organizationId}/settings/products`}
      className="underline underline-offset-4"
    >
      {text}
    </Link>
  );
  const example = `curl -X POST ${webhookUrl} \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "external_id": "ORDER-1042",
    "seller_code": "${sellers[0]?.code ?? "SELLER_CODE"}",
    "currency": "${currency}",
    "items": [
      { "product_code": "${product?.code ?? "PRODUCT_CODE"}", "price": ${(product?.price ?? 100).toFixed(2)} }
    ]
  }'`;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" aria-label={`Configure ${name}`}>
          Configure
        </Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isBusy} className="max-w-[42rem]">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>
          Another system can send each sale here as it happens. The sale gets the date of the day it
          arrives.
        </DialogDescription>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <CopyField label="Address" value={webhookUrl} copyLabel="the address" />

          <section className="grid gap-4">
            <div className="grid gap-1">
              <h3 className="font-medium">Tokens</h3>
              <p className="text-muted-foreground">
                Each token authorizes one system to record sales. Days are in UTC.
              </p>
            </div>
            <CreateTokenForm organizationId={organizationId} onPendingChange={onPendingChange} />
            {tokens.length === 0 ? (
              <p className="text-muted-foreground">No tokens yet.</p>
            ) : (
              <ul className="divide-y">
                {tokens.map(({ id, label, createdOn, revokedOn }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium wrap-anywhere">{label}</p>
                      <p className="text-muted-foreground">Created {formatDay(createdOn)} (UTC)</p>
                    </div>
                    {revokedOn === null ? (
                      <RevokeTokenForm
                        organizationId={organizationId}
                        tokenId={id}
                        label={label}
                        onPendingChange={onPendingChange}
                      />
                    ) : (
                      <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                        <Badge variant="secondary">Revoked</Badge>
                        {formatDay(revokedOn)} (UTC)
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="grid gap-4">
            <div className="grid gap-1">
              <h3 className="font-medium">Seller codes</h3>
              <p className="text-muted-foreground">
                The seller_code of a call says who made the sale. A code never changes, and gives
                access to nothing.
              </p>
            </div>
            {sellers.length === 0 ? (
              <p className="text-muted-foreground">No sellers have joined yet.</p>
            ) : (
              <ul className="divide-y">
                {sellers.map(({ id, name: sellerName, code, canRecord }) => (
                  <li key={id} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:max-w-sm">
                    <CopyField
                      label={sellerName}
                      value={code}
                      copyLabel={`the code of ${sellerName}`}
                    />
                    {!canRecord && (
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge variant="destructive">Cannot record sales</Badge>
                        <Link
                          href={`/org/${organizationId}/settings/members`}
                          aria-label={`Permissions of ${sellerName}`}
                          className="underline underline-offset-4"
                        >
                          Permissions
                        </Link>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="grid gap-2">
            <h3 id="example" className="font-medium">
              Example call
            </h3>
            {/* Focusable, so that the keyboard can scroll it. */}
            <pre
              role="region"
              aria-labelledby="example"
              tabIndex={0}
              className="overflow-x-auto rounded-lg border bg-muted/50 p-4 text-xs"
            >
              <code>{example}</code>
            </pre>
            <p className="text-muted-foreground">
              For a Bash terminal. Replace YOUR_TOKEN, and use a new external_id for each sale.
            </p>
            <p className="text-muted-foreground">
              A sale has from 1 to 50 items, each one with a different product, and its amount is
              the sum of their prices.{" "}
              {product ? (
                <>The code of each product is in the {productsLink("list of products")}.</>
              ) : (
                <>
                  There are no products to sell yet. Create one in the{" "}
                  {productsLink("list of products")}, which has the code of each one, and use it
                  instead of PRODUCT_CODE.
                </>
              )}
            </p>
            <p>
              <strong className="font-medium">A test call records a real sale.</strong> It cannot be
              deleted, and the first sale locks the currency of the organization for good.
            </p>
          </section>
        </div>
      </FormDialogContent>
    </Dialog>
  );
}
