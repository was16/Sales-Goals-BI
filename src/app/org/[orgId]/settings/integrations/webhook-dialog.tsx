"use client";

import Link from "next/link";
import { CopyField } from "@/components/copy-field";
import { useFormat, useTexts } from "@/components/language";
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
import type { Currency } from "@/lib/money";
import { commonTexts } from "@/texts/common";
import { integrationsTexts } from "@/texts/integrations";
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
  const texts = useTexts(integrationsTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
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
        <Button type="button" variant="outline" aria-label={texts.configureWhat(name)}>
          {texts.configure}
        </Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isBusy} className="max-w-[42rem]">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>{texts.webhookDetails}</DialogDescription>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
          <CopyField label={texts.address} value={webhookUrl} copyLabel={texts.theAddress} />

          <section className="grid gap-4">
            <div className="grid gap-1">
              <h3 className="font-medium">{texts.tokens}</h3>
              <p className="text-muted-foreground">{texts.tokensDescription}</p>
            </div>
            <CreateTokenForm organizationId={organizationId} onPendingChange={onPendingChange} />
            {tokens.length === 0 ? (
              <p className="text-muted-foreground">{texts.noTokens}</p>
            ) : (
              <ul className="divide-y">
                {tokens.map(({ id, label, createdOn, revokedOn }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium wrap-anywhere">{label}</p>
                      <p className="text-muted-foreground">
                        {texts.createdOn(format.day(createdOn))}
                      </p>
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
                        <Badge variant="secondary">{texts.revoked}</Badge>
                        {texts.dayInUtc(format.day(revokedOn))}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="grid gap-4">
            <div className="grid gap-1">
              <h3 className="font-medium">{texts.sellerCodes}</h3>
              <p className="text-muted-foreground">{texts.sellerCodesDescription}</p>
            </div>
            {sellers.length === 0 ? (
              <p className="text-muted-foreground">{common.noSellers}</p>
            ) : (
              <ul className="divide-y">
                {sellers.map(({ id, name: sellerName, code, canRecord }) => (
                  <li key={id} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:max-w-sm">
                    <CopyField
                      label={sellerName}
                      value={code}
                      copyLabel={texts.theCodeOf(sellerName)}
                    />
                    {!canRecord && (
                      <p className="flex flex-wrap items-center gap-2">
                        <Badge variant="destructive">{texts.cannotRecord}</Badge>
                        <Link
                          href={`/org/${organizationId}/settings/members`}
                          aria-label={texts.permissionsOf(sellerName)}
                          className="underline underline-offset-4"
                        >
                          {texts.permissions}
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
              {texts.example}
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
            <p className="text-muted-foreground">{texts.exampleNote}</p>
            <p className="text-muted-foreground">
              {texts.itemsNote}{" "}
              {product ? texts.codesNote(productsLink) : texts.noProductsNote(productsLink)}
            </p>
            <p>
              <strong className="font-medium">{texts.testIsReal}</strong> {texts.testNote}
            </p>
          </section>
        </div>
      </FormDialogContent>
    </Dialog>
  );
}
