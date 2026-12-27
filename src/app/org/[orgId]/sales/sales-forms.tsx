"use client";

import { useActionState } from "react";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { findSaleAction, recordSaleAction } from "@/server/sales/actions";

export function RecordSaleForm({
  organizationId,
  sellers,
}: {
  organizationId: string;
  /** Null for sellers, who always record for themselves. */
  sellers: { id: string; display_name: string }[] | null;
}) {
  const [state, action] = useActionState(recordSaleAction, {});

  return (
    <form action={action} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{state.message}</FormMessage>
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      {sellers && (
        <SelectField
          label="Seller"
          name="sellerId"
          placeholder="Choose a seller"
          options={sellers.map(({ id, display_name }) => ({ value: id, label: display_name }))}
          defaultValue={state.values?.sellerId ?? ""}
          errors={state.errors?.sellerId}
        />
      )}
      <TextField
        label="Amount"
        name="amount"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={state.values?.amount ?? ""}
        errors={state.errors?.amount}
      />
      <SubmitButton className="justify-self-start">Record sale</SubmitButton>
    </form>
  );
}

export function FindSaleForm({ organizationId }: { organizationId: string }) {
  const [state, action] = useActionState(findSaleAction, {});

  return (
    <form action={action} className="flex items-start gap-2 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <div className="min-w-0 flex-1">
        <TextField
          label="Sale number"
          name="number"
          type="text"
          autoComplete="off"
          defaultValue={state.values?.number ?? ""}
          errors={state.errors?.number}
        />
      </div>
      <SubmitButton variant="outline" className="mt-5.5">
        Find
      </SubmitButton>
    </form>
  );
}
