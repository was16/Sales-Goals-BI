import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { salesTexts } from "@/texts/sales";
import { SaleContent } from "./sale-content";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(salesTexts)).sale };
}

export default async function SalePage({ params }: PageProps<"/org/[orgId]/sales/[number]">) {
  const { orgId, number } = await params;
  const texts = await getTexts(salesTexts);
  return (
    <>
      <Link href={`/org/${orgId}/sales`} className="justify-self-start underline underline-offset-4">
        {texts.allSales}
      </Link>
      <Card>
        <CardContent className="grid gap-4">
          <SaleContent organizationId={orgId} number={number} heading="h1" />
        </CardContent>
      </Card>
    </>
  );
}
