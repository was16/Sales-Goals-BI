"use client";

import { useActionState } from "react";
import { SelectField, SubmitButton } from "@/components/form";
import { CURRENCIES, type Currency } from "@/lib/money";
import { setCurrencyAction, setTimeZoneAction } from "@/server/organizations/actions";

export function CurrencyForm({
  organizationId,
  currency,
  hasProducts,
}: {
  organizationId: string;
  currency: Currency;
  hasProducts: boolean;
}) {
  const [state, action] = useActionState(setCurrencyAction, {});
  return (
    <form action={action} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <SelectField
        label="Currency"
        name="currency"
        options={CURRENCIES}
        defaultValue={state.values?.currency ?? currency}
        errors={state.errors?.currency}
      />
      {hasProducts && (
        <p className="text-muted-foreground">The prices of the products keep their numbers.</p>
      )}
      <SubmitButton className="justify-self-start" aria-label="Save the currency">
        Save
      </SubmitButton>
    </form>
  );
}

export function TimeZoneForm({
  organizationId,
  timeZone,
  timeZones,
}: {
  organizationId: string;
  timeZone: string;
  timeZones: string[];
}) {
  const [state, action] = useActionState(setTimeZoneAction, {});
  return (
    <form action={action} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <SelectField
        label="Time zone"
        name="timeZone"
        options={timeZones}
        defaultValue={state.values?.timeZone ?? timeZone}
        errors={state.errors?.timeZone}
      />
      <SubmitButton className="justify-self-start" aria-label="Save the time zone">
        Save
      </SubmitButton>
    </form>
  );
}
