"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { formatMoney, type Currency } from "@/lib/money";
import { goalFormAction } from "@/server/goals/actions";

export function GoalForm({
  organizationId,
  month,
  sellerId,
  name,
  amount,
  currency,
}: {
  organizationId: string;
  month: string;
  /** Null for the company goal. */
  sellerId: string | null;
  name: string;
  /** Null when there is no goal. */
  amount: number | null;
  currency: Currency;
}) {
  const [state, action] = useActionState(goalFormAction, {});

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="sellerId" value={sellerId ?? ""} />
      <p className="flex flex-wrap justify-between gap-x-4">
        <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
        <span>{amount === null ? "No goal" : formatMoney(amount, currency)}</span>
      </p>
      <FormMessage>{state.message}</FormMessage>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {/* Not a number field, which would hide commas and invalid text from the server. */}
          <TextField
            label="Amount"
            aria-label={`Amount for ${name}`}
            name="amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={state.values?.amount ?? amount?.toFixed(2) ?? ""}
            errors={state.errors?.amount}
          />
        </div>
        {/* Save comes first, because Enter presses the first submit button. */}
        <SubmitButton
          name="intent"
          value="save"
          className="mt-5.5"
          aria-label={`Save the goal for ${name}`}
        >
          Save
        </SubmitButton>
        {amount !== null && (
          <SubmitButton
            name="intent"
            value="remove"
            variant="outline"
            formNoValidate
            className="mt-5.5"
            aria-label={`Remove the goal for ${name}`}
          >
            Remove
          </SubmitButton>
        )}
      </div>
    </form>
  );
}
