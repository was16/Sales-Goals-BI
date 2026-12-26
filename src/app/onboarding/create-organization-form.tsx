"use client";

import { useActionState, useSyncExternalStore } from "react";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { CURRENCIES } from "@/lib/money";
import { createOrganizationAction } from "@/server/organizations/actions";

const subscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function CreateOrganizationForm({ timeZones }: { timeZones: string[] }) {
  const [state, action] = useActionState(createOrganizationAction, {});
  // Empty on the server, which does not know the browser's time zone.
  const detected = useSyncExternalStore(subscribe, browserTimeZone, () => "");
  const suggested = timeZones.includes(detected) ? detected : "";

  return (
    <form action={action} className="grid gap-4">
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label="Organization name"
        name="name"
        autoComplete="organization"
        maxLength={80}
        defaultValue={state.values?.name}
        errors={state.errors?.name}
      />
      <TextField
        label="Your display name"
        name="displayName"
        autoComplete="name"
        maxLength={80}
        defaultValue={state.values?.displayName}
        errors={state.errors?.displayName}
      />
      <SelectField
        label="Currency"
        name="currency"
        placeholder="Choose a currency"
        options={CURRENCIES}
        defaultValue={state.values?.currency ?? ""}
        errors={state.errors?.currency}
      />
      <SelectField
        label="Time zone"
        name="timeZone"
        placeholder="Choose a time zone"
        options={timeZones}
        defaultValue={state.values?.timeZone ?? suggested}
        errors={state.errors?.timeZone}
      />
      <SubmitButton>Create organization</SubmitButton>
    </form>
  );
}
