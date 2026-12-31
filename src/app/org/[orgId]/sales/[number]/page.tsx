import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { SaleContent } from "./sale-content";

export const metadata: Metadata = { title: "Sale" };

export default async function SalePage({ params }: PageProps<"/org/[orgId]/sales/[number]">) {
  const { orgId, number } = await params;
  return (
    <>
      <Link href={`/org/${orgId}/sales`} className="justify-self-start underline underline-offset-4">
        All sales
      </Link>
      <Card>
        <CardContent className="grid gap-4">
          <SaleContent organizationId={orgId} number={number} heading="h1" />
        </CardContent>
      </Card>
    </>
  );
}
