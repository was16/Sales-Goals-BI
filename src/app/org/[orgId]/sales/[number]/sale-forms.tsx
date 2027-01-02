"use client";

import { useActionState, useId, useState, type FormEvent } from "react";
import { FieldError, FormMessage, SubmitButton, TextField } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import { toCents, type Currency } from "@/lib/money";
import { lineErrors, typedCents } from "@/lib/sale-lines";
import { submitWith } from "@/lib/submit-with";
import { cancelReturnAction, cancelSaleAction, returnSaleAction } from "@/server/sales/actions";
import { salesTexts } from "@/texts/sales";

/** Stops the form, and its action, unless the user confirms. */
function askBeforeSubmit(question: string) {
  return (event: FormEvent) => {
    if (!window.confirm(question)) event.preventDefault();
  };
}

export function CancelSaleForm({
  organizationId,
  saleId,
  number,
}: {
  organizationId: string;
  saleId: string;
  number: number;
}) {
  const texts = useTexts(salesTexts);
  const [state, action] = useActionState(cancelSaleAction, {});
  return (
    <form
      action={action}
      onSubmit={askBeforeSubmit(texts.cancelSaleQuestion(String(number)))}
      className="grid gap-3"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="saleId" value={saleId} />
      <FormMessage>{state.message}</FormMessage>
      <SubmitButton variant="destructive" className="justify-self-start">
        {texts.cancelSale}
      </SubmitButton>
    </form>
  );
}

/** A line of the sale. */
type Line = { id: string; name: string; price: number; returned: boolean };

/** By product or, for sales from before the app had products, by amount. */
export function ReturnSaleForm({
  organizationId,
  saleId,
  left,
  lines,
  currency,
}: {
  organizationId: string;
  saleId: string;
  left: number;
  lines: Line[];
  currency: Currency;
}) {
  if (lines.length === 0) {
    return <ReturnAmountForm organizationId={organizationId} saleId={saleId} left={left} />;
  }
  const linesLeft = lines.filter(({ returned }) => !returned);
  return (
    <ReturnLinesForm
      // Marks and refund start again after a return is registered or canceled.
      key={linesLeft.map(({ id }) => id).join()}
      organizationId={organizationId}
      saleId={saleId}
      lines={linesLeft}
      currency={currency}
    />
  );
}

function ReturnLinesForm({
  organizationId,
  saleId,
  lines,
  currency,
}: {
  organizationId: string;
  saleId: string;
  lines: Line[];
  currency: Currency;
}) {
  const texts = useTexts(salesTexts);
  const format = useFormat();
  const [state, action, pending] = useActionState(returnSaleAction, {});
  /** The ids of the marked lines. */
  const [marked, setMarked] = useState<string[]>([]);
  /** As typed. Null while it follows the value of the marked lines. */
  const [typedRefund, setTypedRefund] = useState<string | null>(null);
  const errorId = useId();

  const chosen = lines.filter(({ id }) => marked.includes(id));
  // The name of the field is the one of the schema.
  const items = JSON.stringify(chosen.map(({ id }) => ({ saleItemId: id })));

  const value = chosen.reduce((sum, { price }) => sum + toCents(price), 0);
  const refund = typedRefund ?? (value / 100).toFixed(2);
  const refundCents = typedCents(refund);
  const fee = refundCents === null ? 0 : value - refundCents;
  const itemsErrors = state.values?.items === items ? state.errors?.items : undefined;

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="saleId" value={saleId} />
      <input type="hidden" name="items" value={items} />
      <FormMessage>{state.message}</FormMessage>
      <fieldset
        className="grid min-w-0 gap-2"
        aria-describedby={itemsErrors ? `${errorId}-items` : undefined}
      >
        <legend className="mb-2 font-medium">{texts.whatCameBack}</legend>
        {lines.map(({ id, name, price }) => {
          const errors = marked.includes(id)
            ? lineErrors(state, { saleItemId: id })("saleItemId")
            : undefined;
          return (
            <div key={id} className="grid gap-1">
              <label className="flex items-start gap-2">
                {/* Without a name, because the hidden field sends the marks. */}
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-chart-1"
                  checked={marked.includes(id)}
                  aria-invalid={Boolean(errors)}
                  aria-describedby={errors ? `${errorId}-${id}` : undefined}
                  onChange={({ target }) => {
                    const others = marked.filter((other) => other !== id);
                    setMarked(target.checked ? [...others, id] : others);
                    setTypedRefund(null);
                  }}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                <span>{format.money(price, currency)}</span>
              </label>
              <FieldError id={`${errorId}-${id}`} errors={errors} />
            </div>
          );
        })}
        <FieldError id={`${errorId}-items`} errors={itemsErrors} />
      </fieldset>
      <TextField
        label={texts.amountToRefund}
        name="amount"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={refund}
        errors={state.errors?.amount}
        onChange={(event) => setTypedRefund(event.target.value)}
      />
      <div className="grid gap-1 text-muted-foreground">
        <p>{texts.valueOfProducts(format.money(value / 100, currency))}</p>
        {fee > 0 && <p>{texts.feeNote(format.money(fee / 100, currency))}</p>}
      </div>
      <SubmitButton className="justify-self-start" disabled={pending}>
        {texts.register}
      </SubmitButton>
    </form>
  );
}

function ReturnAmountForm({
  organizationId,
  saleId,
  left,
}: {
  organizationId: string;
  saleId: string;
  left: number;
}) {
  const texts = useTexts(salesTexts);
  const [state, action] = useActionState(returnSaleAction, {});
  return (
    <form action={action} className="grid gap-3 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="saleId" value={saleId} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={texts.amountToReturn}
        name="amount"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.amount ?? left.toFixed(2)}
        errors={state.errors?.amount}
      />
      <SubmitButton className="justify-self-start">{texts.register}</SubmitButton>
    </form>
  );
}

export function CancelReturnForm({
  organizationId,
  returnId,
  amount,
}: {
  organizationId: string;
  returnId: string;
  /** Already formatted. */
  amount: string;
}) {
  const texts = useTexts(salesTexts);
  const [state, action] = useActionState(cancelReturnAction, {});
  return (
    <form
      action={action}
      onSubmit={askBeforeSubmit(texts.cancelReturnQuestion(amount))}
      className="grid gap-3"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="returnId" value={returnId} />
      <FormMessage>{state.message}</FormMessage>
      <SubmitButton
        variant="outline"
        size="sm"
        className="justify-self-start"
        aria-label={texts.cancelReturnOf(amount)}
      >
        {texts.cancelReturn}
      </SubmitButton>
    </form>
  );
}
