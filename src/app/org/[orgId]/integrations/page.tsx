import type { Metadata } from "next";
import Link from "next/link";
import { CopyField } from "@/components/copy-field";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/day";
import { getIntegrations } from "@/server/integrations/service";
import { CreateTokenForm, RevokeTokenForm } from "./token-forms";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage({ params }: PageProps<"/org/[orgId]/integrations">) {
  const { orgId } = await params;
  const { currency, webhookUrl, tokens, sellers, product } = await getIntegrations(orgId);
  const productsLink = (text: string) => (
    <Link href={`/org/${orgId}/settings/products`} className="underline underline-offset-4">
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
    <>
      <h1 className="text-xl font-medium">Integrations</h1>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Sales webhook</h2>
          </CardTitle>
          <CardDescription>
            Another system can send each sale here as it happens. The sale gets the date of the day it
            arrives.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <CopyField label="Address" value={webhookUrl} copyLabel="the address" />
          <div className="grid gap-2">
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
          </div>
          <p>
            <strong className="font-medium">A test call records a real sale.</strong> It cannot be
            deleted, and the first sale locks the currency of the organization for good.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Tokens</h2>
          </CardTitle>
          <CardDescription>
            Each token authorizes one system to record sales. Days are in UTC.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <CreateTokenForm organizationId={orgId} />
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
                    <RevokeTokenForm organizationId={orgId} tokenId={id} label={label} />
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Seller codes</h2>
          </CardTitle>
          <CardDescription>
            The seller_code of a call says who made the sale. A code never changes, and gives
            access to nothing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sellers.length === 0 ? (
            <p className="text-muted-foreground">No sellers have joined yet.</p>
          ) : (
            <ul className="divide-y">
              {sellers.map(({ id, name, code, canRecord }) => (
                <li key={id} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:max-w-sm">
                  <CopyField label={name} value={code} copyLabel={`the code of ${name}`} />
                  {!canRecord && (
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge variant="destructive">Cannot record sales</Badge>
                      <Link
                        href={`/org/${orgId}/members/${id}/permissions`}
                        aria-label={`Permissions of ${name}`}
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
        </CardContent>
      </Card>
    </>
  );
}
