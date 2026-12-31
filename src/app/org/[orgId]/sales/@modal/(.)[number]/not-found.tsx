import { DialogTitle } from "@/components/ui/dialog";
import { SaleDialog } from "../../sale-dialog";

export default function SaleNotFound() {
  return (
    <SaleDialog>
      <DialogTitle>Sale not found</DialogTitle>
      <p>This sale was not found.</p>
    </SaleDialog>
  );
}
