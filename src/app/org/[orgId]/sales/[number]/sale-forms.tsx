"use client";

import { useActionState, type FormEvent } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { cancelReturnAction, cancelSaleAction, returnSaleAction } from "@/server/sales/actions";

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
  const [state, action] = useActionState(cancelSaleAction, {});
  return (
    <form
      action={action}
      onSubmit={askBeforeSubmit(`Cancel sale #${number}? This cannot be undone.`)}
      className="grid gap-3"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="saleId" value={saleId} />
      <FormMessage>{state.message}</FormMessage>
      <SubmitButton variant="destructive" className="justify-self-start">
        Cancel sale
      </SubmitButton>
    </form>
  );
}

export function ReturnSaleForm({
  organizationId,
  saleId,
  left,
}: {
  organizationId: string;
  saleId: string;
  left: number;
}) {
  const [state, action] = useActionState(returnSaleAction, {});
  return (
    <form action={action} className="grid gap-3 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="saleId" value={saleId} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label="Amount to return"
        name="amount"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.amount ?? left.toFixed(2)}
        errors={state.errors?.amount}
      />
      <SubmitButton className="justify-self-start">Register return</SubmitButton>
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
  const [state, action] = useActionState(cancelReturnAction, {});
  return (
    <form
      action={action}
      onSubmit={askBeforeSubmit(`Cancel the return of ${amount}? This cannot be undone.`)}
      className="grid gap-3"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="returnId" value={returnId} />
      <FormMessage>{state.message}</FormMessage>
      <SubmitButton
        variant="outline"
        size="sm"
        className="justify-self-start"
        aria-label={`Cancel return of ${amount}`}
      >
        Cancel return
      </SubmitButton>
    </form>
  );
}
