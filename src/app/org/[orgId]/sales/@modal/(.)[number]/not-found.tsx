"use client";

import { useTexts } from "@/components/language";
import { DialogTitle } from "@/components/ui/dialog";
import { salesTexts } from "@/texts/sales";
import { SaleDialog } from "../../sale-dialog";

export default function SaleNotFound() {
  const texts = useTexts(salesTexts);
  return (
    <SaleDialog>
      <DialogTitle>{texts.notFound}</DialogTitle>
      <p>{texts.notFoundText}</p>
    </SaleDialog>
  );
}
