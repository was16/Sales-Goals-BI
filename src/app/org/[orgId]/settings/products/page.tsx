import type { Metadata } from "next";
import { getProducts } from "@/server/products/service";
import { ProductList } from "./product-forms";

export const metadata: Metadata = { title: "Products and services" };

export default async function ProductsPage({
  params,
}: PageProps<"/org/[orgId]/settings/products">) {
  const { orgId } = await params;
  const { currency, products } = await getProducts(orgId);

  return <ProductList organizationId={orgId} currency={currency} products={products} />;
}
