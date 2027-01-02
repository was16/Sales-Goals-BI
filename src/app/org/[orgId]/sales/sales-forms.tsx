"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FieldError, FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import type { FindSaleState, FormState, RecordSaleState } from "@/lib/form-state";
import type { Format } from "@/lib/format";
import { toCents, type Currency } from "@/lib/money";
import { lineErrors, typedCents } from "@/lib/sale-lines";
import { submitWith } from "@/lib/submit-with";
import { findSaleAction, recordSaleAction } from "@/server/sales/actions";
import { commonTexts } from "@/texts/common";
import { salesTexts } from "@/texts/sales";

const MAX_LINES = 50;

type Product = { id: string; name: string; price: number };
type Seller = { id: string; display_name: string };
/** As typed. The id only exists on the screen. */
type Line = { id: number; productId: string; price: string };

const emptyLine = (id: number): Line => ({ id, productId: "", price: "" });

export function RecordSaleForm({
  organizationId,
  sellers,
  sellerName,
  products,
  currency,
  onPendingChange,
  onRecorded,
  onCancel,
}: {
  organizationId: string;
  /** Null for sellers, who always record for themselves. */
  sellers: Seller[] | null;
  /** The name of the person, for sellers. */
  sellerName: string;
  products: Product[];
  currency: Currency;
  /** Called with true while the sale is being sent. */
  onPendingChange: (pending: boolean) => void;
  onRecorded: (number: number) => void;
  onCancel: () => void;
}) {
  const texts = useTexts(salesTexts);
  const common = useTexts(commonTexts);
  const [state, action, pending] = useActionState(
    async (previous: RecordSaleState, formData: FormData) => {
      const result = await recordSaleAction(previous, formData);
      if (result.number !== undefined) onRecorded(result.number);
      return result;
    },
    {},
  );

  useEffect(() => {
    onPendingChange(pending);
    // Also when the form leaves the screen.
    return () => onPendingChange(false);
  }, [pending, onPendingChange]);

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{state.message}</FormMessage>
      <SaleFields
        state={state}
        sellers={sellers}
        sellerName={sellerName}
        products={products}
        currency={currency}
      />
      <div className="flex flex-wrap gap-2">
        <SubmitButton disabled={pending}>{texts.recordSale}</SubmitButton>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {common.cancel}
        </Button>
      </div>
    </form>
  );
}

function SaleFields({
  state,
  sellers,
  sellerName,
  products,
  currency,
}: {
  state: FormState;
  sellers: Seller[] | null;
  sellerName: string;
  products: Product[];
  currency: Currency;
}) {
  const texts = useTexts(salesTexts);
  const format = useFormat();
  const [lines, setLines] = useState([emptyLine(0)]);
  const nextId = useRef(1);
  const addButton = useRef<HTMLButtonElement>(null);

  const change = (id: number, values: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...values } : line)));

  const remove = (id: number) => {
    // Now, because the button cannot have the focus while it is disabled.
    flushSync(() => setLines((current) => current.filter((line) => line.id !== id)));
    addButton.current?.focus();
  };

  return (
    <>
      {sellers ? (
        <div className="sm:max-w-sm">
          <SelectField
            label={texts.seller}
            name="sellerId"
            placeholder={texts.chooseSeller}
            options={sellers.map(({ id, display_name }) => ({ value: id, label: display_name }))}
            defaultValue=""
            errors={state.errors?.sellerId}
          />
        </div>
      ) : (
        <div className="grid gap-2">
          <p className="font-medium">{texts.seller}</p>
          <p className="wrap-anywhere">{sellerName}</p>
        </div>
      )}

      <input type="hidden" name="items" value={JSON.stringify(lines)} />
      {lines.map((line, index) => (
        <LineFields
          key={line.id}
          line={line}
          number={index + 1}
          // Each product goes in once.
          products={products.map((product) => ({
            ...product,
            chosen: lines.some(({ id, productId }) => id !== line.id && productId === product.id),
          }))}
          currency={currency}
          errorsOf={lineErrors(state, line)}
          onChange={(values) => change(line.id, values)}
          onRemove={lines.length > 1 ? () => remove(line.id) : undefined}
        />
      ))}
      <FieldError id="items-error" errors={state.errors?.items} />
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="justify-self-start"
        disabled={lines.length >= Math.min(MAX_LINES, products.length)}
        onClick={() => setLines([...lines, emptyLine(nextId.current++)])}
      >
        {texts.addProduct}
      </Button>

      <p>
        {texts.total(
          <output className="font-medium wrap-anywhere">{totalText(lines, currency, format)}</output>,
        )}
      </p>
    </>
  );
}

/** Only information: the database works out the amount of the sale. */
function totalText(lines: Line[], currency: Currency, format: Format) {
  let total = 0;
  for (const { productId, price } of lines) {
    const cents = typedCents(price);
    if (!productId || !cents) return "—";
    total += cents;
  }
  return format.money(total / 100, currency);
}

function LineFields({
  line,
  number,
  products,
  currency,
  errorsOf,
  onChange,
  onRemove,
}: {
  line: Line;
  /** Its position on the screen, from 1. */
  number: number;
  /** `chosen`: in another line. */
  products: (Product & { chosen: boolean })[];
  currency: Currency;
  errorsOf: (field: string) => string[] | undefined;
  onChange: (values: Partial<Line>) => void;
  /** Undefined for the only line. */
  onRemove?: () => void;
}) {
  const texts = useTexts(salesTexts);
  const format = useFormat();
  const product = products.find(({ id }) => id === line.productId);
  const isOtherPrice = product && typedCents(line.price) !== toCents(product.price);

  return (
    <fieldset className="min-w-0 rounded-lg border p-3">
      <legend className="px-1 font-medium">{texts.productNumber(String(number))}</legend>
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <SelectField
            label={texts.product}
            placeholder={texts.chooseProduct}
            options={products.map(({ id, name, chosen }) => ({
              value: id,
              label: name,
              disabled: chosen,
            }))}
            defaultValue=""
            // Only lines that "Add product" created.
            autoFocus={line.id > 0}
            errors={errorsOf("productId")}
            onChange={(event) => {
              const productId = event.target.value;
              const price = products.find(({ id }) => id === productId)?.price;
              onChange({ productId, price: price?.toFixed(2) ?? "" });
            }}
          />
        </div>
        <TextField
          label={texts.price}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={line.price}
          hint={isOtherPrice ? texts.listPrice(format.money(product.price, currency)) : undefined}
          errors={errorsOf("price")}
          onChange={(event) => onChange({ price: event.target.value })}
        />
        <Button
          type="button"
          variant="outline"
          className="mt-5.5 justify-self-start"
          aria-label={texts.removeProduct(String(number))}
          disabled={!onRemove}
          onClick={onRemove}
        >
          {texts.remove}
        </Button>
      </div>
    </fieldset>
  );
}

export function FindSaleForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const texts = useTexts(salesTexts);
  const [state, action] = useActionState(async (previous: FindSaleState, formData: FormData) => {
    const result = await findSaleAction(previous, formData);
    if (result.number !== undefined) {
      router.push(`/org/${organizationId}/sales/${result.number}`, { scroll: false });
    }
    return result;
  }, {});

  return (
    <form action={action} className="flex items-start gap-2">
      <input type="hidden" name="organizationId" value={organizationId} />
      <div className="min-w-0 flex-1">
        <TextField
          label={texts.saleNumber}
          name="number"
          type="text"
          autoComplete="off"
          defaultValue={state.values?.number ?? ""}
          errors={state.errors?.number}
        />
      </div>
      <SubmitButton variant="outline" className="mt-5.5">
        {texts.openSale}
      </SubmitButton>
    </form>
  );
}
