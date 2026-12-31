import { DialogTitle } from "@/components/ui/dialog";
import { SaleContent } from "../../[number]/sale-content";
import { SaleDialog } from "../../sale-dialog";

/** A sale opened from the list. After a reload, its address shows the page instead. */
export default async function SaleOverList({ params }: PageProps<"/org/[orgId]/sales/[number]">) {
  const { orgId, number } = await params;
  return (
    <SaleDialog>
      <SaleContent organizationId={orgId} number={number} heading={DialogTitle} />
    </SaleDialog>
  );
}
