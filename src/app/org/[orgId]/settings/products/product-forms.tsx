"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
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
import { formatMoney, type Currency } from "@/lib/money";
import {
  archiveProductAction,
  createProductAction,
  updateProductAction,
} from "@/server/products/actions";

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
  const [success, setSuccess] = useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Products and services</h2>
        </CardTitle>
        <CardDescription>
          What the team sells. The price fills in when someone records a sale, and can be changed
          there. The code identifies the product in the sales webhook.
        </CardDescription>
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
          <p className="text-muted-foreground">
            No products yet. Every sale says what was sold, so create the first one before recording
            sales.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="hidden sm:table-cell">
                  <span className="sr-only">Actions</span>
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
                        {product.archived && <Badge variant="secondary">Archived</Badge>}
                      </span>
                      <span className="text-muted-foreground wrap-anywhere">{product.code}</span>
                      <div className="mt-2 sm:hidden">{buttons}</div>
                    </TableCell>
                    <TableCell className="text-right">{formatMoney(product.price, currency)}</TableCell>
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
  const [state, action] = useProductAction(archiveProductAction, onSuccess);
  const verb = product.archived ? "Restore" : "Archive";

  return (
    <div className="grid gap-2 sm:justify-items-end">
      <div className="flex flex-wrap gap-2">
        <ProductDialog organizationId={organizationId} product={product} onSuccess={onSuccess} />
        <form action={action}>
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="productId" value={product.id} />
          <input type="hidden" name="archived" value={String(!product.archived)} />
          <SubmitButton variant="outline" size="sm" aria-label={`${verb} ${product.name}`}>
            {verb}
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
  const [open, setOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {product ? (
          <Button type="button" variant="outline" size="sm" aria-label={`Edit ${product.name}`}>
            Edit
          </Button>
        ) : (
          <Button type="button">New product</Button>
        )}
      </DialogTrigger>
      <FormDialogContent isBusy={isSaving}>
        <DialogTitle>{product ? "Edit product" : "New product"}</DialogTitle>
        <DialogDescription>
          {product
            ? "A new price or code applies only to the next sales."
            : "A product or a service, with the price that fills in on each sale."}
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
        label="Name"
        name="name"
        type="text"
        autoComplete="off"
        defaultValue={state.values?.name ?? product?.name ?? ""}
        errors={state.errors?.name}
      />
      <TextField
        label="Price"
        name="price"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.price ?? product?.price.toFixed(2) ?? ""}
        errors={state.errors?.price}
      />
      <TextField
        label="Code"
        name="code"
        type="text"
        autoComplete="off"
        required={product !== undefined}
        hint={product ? undefined : "Leave it empty to create one."}
        defaultValue={state.values?.code ?? product?.code ?? ""}
        errors={state.errors?.code}
      />
      <SubmitButton className="justify-self-start">
        {product ? "Save product" : "Create product"}
      </SubmitButton>
    </form>
  );
}
