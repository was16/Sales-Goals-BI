import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProducts } from "@/server/products/service";
import { ProductList } from "./product-forms";

export const metadata: Metadata = { title: "Products and services" };

export default async function ProductsPage({
  params,
}: PageProps<"/org/[orgId]/settings/products">) {
  const { orgId } = await params;
  const { currency, products } = await getProducts(orgId);

  return (
    <>
      <Link
        href={`/org/${orgId}/settings`}
        className="justify-self-start text-sm underline underline-offset-4"
      >
        Back to Settings
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Products and services</h1>
          </CardTitle>
          <CardDescription>
            What the team sells. The price fills in when someone records a sale, and can be changed
            there. The code identifies the product in the sales webhook.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProductList organizationId={orgId} currency={currency} products={products} />
        </CardContent>
      </Card>
    </>
  );
}
