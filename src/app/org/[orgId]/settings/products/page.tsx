import type { Metadata } from "next";
import { getTexts } from "@/server/language";
import { getProducts } from "@/server/products/service";
import { productsTexts } from "@/texts/products";
import { ProductList } from "./product-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(productsTexts)).title };
}

export default async function ProductsPage({
  params,
}: PageProps<"/org/[orgId]/settings/products">) {
  const { orgId } = await params;
  const { currency, products } = await getProducts(orgId);

  return <ProductList organizationId={orgId} currency={currency} products={products} />;
}
