"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useReportPending,
  type OnPendingChange,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { FormState } from "@/lib/form-state";
import type { Currency } from "@/lib/money";
import {
  archiveProductAction,
  createProductAction,
  updateProductAction,
} from "@/server/products/actions";
import { commonTexts } from "@/texts/common";
import { productsTexts } from "@/texts/products";

type Product = { id: string; name: string; code: string; price: number; archived: boolean };
type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

/** Runs `onSuccess` with the message of the action when it succeeds. */
function useProductAction(action: Action, onSuccess: (message: string) => void) {
  return useActionState(async (previous: FormState, formData: FormData) => {
    const result = await action(previous, formData);
    if (result.success) onSuccess(result.success);
    return result;
  }, {});
}

export function ProductList({
  organizationId,
  currency,
  products,
}: {
  organizationId: string;
  currency: Currency;
  products: Product[];
}) {
  const texts = useTexts(productsTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const [success, setSuccess] = useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.title}</h2>
        </CardTitle>
        <CardDescription>{texts.description}</CardDescription>
        <CardAction>
          <ProductDialog organizationId={organizationId} onSuccess={setSuccess} />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {/* Always present, so that screen readers notice when its text changes. */}
        <p role="status" className="font-medium wrap-anywhere empty:hidden">
          {success}
        </p>
        {products.length === 0 ? (
          <p className="text-muted-foreground">{texts.none}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{texts.product}</TableHead>
                <TableHead className="text-right">{texts.price}</TableHead>
                <TableHead className="hidden sm:table-cell">
                  <span className="sr-only">{common.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => {
                const buttons = (
                  <ProductButtons
                    organizationId={organizationId}
                    product={product}
                    onSuccess={setSuccess}
                  />
                );
                return (
                  <TableRow key={product.id}>
                    <TableCell className="whitespace-normal">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 font-medium wrap-anywhere">{product.name}</span>
                        {product.archived && <Badge variant="secondary">{texts.isArchived}</Badge>}
                      </span>
                      <span className="text-muted-foreground wrap-anywhere">{product.code}</span>
                      <div className="mt-2 sm:hidden">{buttons}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      {format.money(product.price, currency)}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{buttons}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ProductButtons({
  organizationId,
  product,
  onSuccess,
}: {
  organizationId: string;
  product: Product;
  onSuccess: (message: string) => void;
}) {
  const texts = useTexts(productsTexts);
  const [state, action] = useProductAction(archiveProductAction, onSuccess);
  const label = product.archived ? texts.restoreProduct : texts.archiveProduct;

  return (
    <div className="grid gap-2 sm:justify-items-end">
      <div className="flex flex-wrap gap-2">
        <ProductDialog organizationId={organizationId} product={product} onSuccess={onSuccess} />
        <form action={action}>
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="productId" value={product.id} />
          <input type="hidden" name="archived" value={String(!product.archived)} />
          <SubmitButton variant="outline" size="sm" aria-label={label(product.name)}>
            {product.archived ? texts.restore : texts.archive}
          </SubmitButton>
        </form>
      </div>
      <FormMessage>{state.message}</FormMessage>
    </div>
  );
}

/** The button and the dialog that create a product or, with one, edit it. */
function ProductDialog({
  organizationId,
  product,
  onSuccess,
}: {
  organizationId: string;
  product?: Product;
  onSuccess: (message: string) => void;
}) {
  const texts = useTexts(productsTexts);
  const [open, setOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {product ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={texts.editProduct(product.name)}
          >
            {texts.edit}
          </Button>
        ) : (
          <Button type="button">{texts.add}</Button>
        )}
      </DialogTrigger>
      <FormDialogContent isBusy={isSaving}>
        <DialogTitle>{product ? texts.editTitle : texts.add}</DialogTitle>
        <DialogDescription>
          {product ? texts.editDescription : texts.addDescription}
        </DialogDescription>
        <ProductForm
          organizationId={organizationId}
          product={product}
          onPendingChange={setIsSaving}
          onSuccess={(message) => {
            setOpen(false);
            onSuccess(message);
          }}
        />
      </FormDialogContent>
    </Dialog>
  );
}

function ProductForm({
  organizationId,
  product,
  onPendingChange,
  onSuccess,
}: {
  organizationId: string;
  product?: Product;
  onPendingChange?: OnPendingChange;
  onSuccess: (message: string) => void;
}) {
  const texts = useTexts(productsTexts);
  const [state, action, pending] = useProductAction(
    product ? updateProductAction : createProductAction,
    onSuccess,
  );
  useReportPending(pending, onPendingChange);

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      {product && <input type="hidden" name="productId" value={product.id} />}
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={texts.name}
        name="name"
        type="text"
        autoComplete="off"
        defaultValue={state.values?.name ?? product?.name ?? ""}
        errors={state.errors?.name}
      />
      <TextField
        label={texts.price}
        name="price"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.price ?? product?.price.toFixed(2) ?? ""}
        errors={state.errors?.price}
      />
      <TextField
        label={texts.code}
        name="code"
        type="text"
        autoComplete="off"
        required={product !== undefined}
        hint={product ? undefined : texts.codeHint}
        defaultValue={state.values?.code ?? product?.code ?? ""}
        errors={state.errors?.code}
      />
      <SubmitButton className="justify-self-start">
        {product ? texts.save : texts.create}
      </SubmitButton>
    </form>
  );
}
