"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { useTexts } from "@/components/language";
import { MonthNav } from "@/components/month-nav";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { commonTexts } from "@/texts/common";
import { salesTexts } from "@/texts/sales";
import { RecordSaleForm } from "./sales-forms";

/** The title of the page with the button of a new sale, and what was recorded with it. */
export function NewSaleDialog({
  monthNav,
  canManageProducts,
  organizationId,
  sellers,
  products,
  ...form
}: Omit<ComponentProps<typeof RecordSaleForm>, "onPendingChange" | "onRecorded" | "onCancel"> & {
  monthNav: Omit<ComponentProps<typeof MonthNav>, "actions">;
  canManageProducts: boolean;
}) {
  const texts = useTexts(salesTexts);
  const common = useTexts(commonTexts);
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  /** The number of the last recorded sale, until the dialog opens again. */
  const [recorded, setRecorded] = useState<number | null>(null);
  const hasForm = products.length > 0 && sellers?.length !== 0;

  return (
    <div>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          // The answer has to find the form still there.
          if (isSending) return;
          setIsOpen(open);
          if (open) setRecorded(null);
        }}
      >
        <MonthNav
          {...monthNav}
          actions={
            <DialogTrigger asChild>
              <Button size="sm">{texts.newSale}</Button>
            </DialogTrigger>
          }
        />
        <DialogContent
          className="max-w-[42rem]"
          {...(!hasForm && { "aria-describedby": undefined })}
          // A click outside would lose what was typed.
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogTitle>{texts.newSale}</DialogTitle>
          {hasForm ? (
            <>
              <DialogDescription>{texts.todayDate}</DialogDescription>
              <RecordSaleForm
                {...form}
                organizationId={organizationId}
                sellers={sellers}
                products={products}
                onPendingChange={setIsSending}
                onRecorded={(number) => {
                  setRecorded(number);
                  setIsOpen(false);
                }}
                onCancel={() => setIsOpen(false)}
              />
            </>
          ) : products.length === 0 ? (
            <p className="text-muted-foreground">
              {texts.nothingToSell}{" "}
              {canManageProducts ? (
                <Link
                  href={`/org/${organizationId}/settings/products`}
                  className="underline underline-offset-4"
                >
                  {texts.openProducts}
                </Link>
              ) : (
                texts.askForProducts
              )}
            </p>
          ) : (
            <p className="text-muted-foreground">{common.noSellers}</p>
          )}
        </DialogContent>
      </Dialog>
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium not-empty:mt-3">
        {recorded !== null &&
          texts.recorded(
            <Link
              href={`/org/${organizationId}/sales/${recorded}`}
              scroll={false}
              className="underline underline-offset-4"
            >
              #{recorded}
            </Link>,
          )}
      </p>
    </div>
  );
}
