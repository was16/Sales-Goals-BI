"use client";

import { useActionState } from "react";
import { SelectField, SubmitButton } from "@/components/form";
import { useTexts } from "@/components/language";
import { CURRENCIES, type Currency } from "@/lib/money";
import { setCurrencyAction, setTimeZoneAction } from "@/server/organizations/actions";
import { commonTexts } from "@/texts/common";
import { settingsTexts } from "@/texts/settings";

export function CurrencyForm({
  organizationId,
  currency,
  hasProducts,
}: {
  organizationId: string;
  currency: Currency;
  hasProducts: boolean;
}) {
  const texts = useTexts(settingsTexts);
  const common = useTexts(commonTexts);
  const [state, action] = useActionState(setCurrencyAction, {});
  return (
    <form action={action} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <SelectField
        label={texts.currency}
        name="currency"
        options={CURRENCIES}
        defaultValue={state.values?.currency ?? currency}
        errors={state.errors?.currency}
      />
      {hasProducts && (
        <p className="text-muted-foreground">{texts.pricesStay}</p>
      )}
      <SubmitButton className="justify-self-start" aria-label={texts.saveCurrency}>
        {common.save}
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
  const texts = useTexts(settingsTexts);
  const common = useTexts(commonTexts);
  const [state, action] = useActionState(setTimeZoneAction, {});
  return (
    <form action={action} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <SelectField
        label={texts.timeZone}
        name="timeZone"
        options={timeZones}
        defaultValue={state.values?.timeZone ?? timeZone}
        errors={state.errors?.timeZone}
      />
      <SubmitButton className="justify-self-start" aria-label={texts.saveTimeZone}>
        {common.save}
      </SubmitButton>
    </form>
  );
}
