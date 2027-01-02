"use client";

import { useActionState, useSyncExternalStore } from "react";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { CURRENCIES } from "@/lib/money";
import { createOrganizationAction } from "@/server/organizations/actions";
import { organizationTexts } from "@/texts/organization";

const subscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function CreateOrganizationForm({ timeZones }: { timeZones: string[] }) {
  const texts = useTexts(organizationTexts);
  const [state, action] = useActionState(createOrganizationAction, {});
  // Empty on the server, which does not know the browser's time zone.
  const detected = useSyncExternalStore(subscribe, browserTimeZone, () => "");
  const suggested = timeZones.includes(detected) ? detected : "";

  return (
    <form action={action} className="grid gap-4">
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={texts.name}
        name="name"
        autoComplete="organization"
        maxLength={80}
        defaultValue={state.values?.name}
        errors={state.errors?.name}
      />
      <TextField
        label={texts.displayName}
        name="displayName"
        autoComplete="name"
        maxLength={80}
        defaultValue={state.values?.displayName}
        errors={state.errors?.displayName}
      />
      <SelectField
        label={texts.currency}
        name="currency"
        placeholder={texts.chooseCurrency}
        options={CURRENCIES}
        defaultValue={state.values?.currency ?? ""}
        errors={state.errors?.currency}
      />
      <SelectField
        label={texts.timeZone}
        name="timeZone"
        placeholder={texts.chooseTimeZone}
        options={timeZones}
        defaultValue={state.values?.timeZone ?? suggested}
        errors={state.errors?.timeZone}
      />
      <SubmitButton>{texts.create}</SubmitButton>
    </form>
  );
}
