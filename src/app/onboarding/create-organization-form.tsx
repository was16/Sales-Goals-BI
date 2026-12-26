"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { createOrganizationAction } from "@/server/organizations/actions";

export function CreateOrganizationForm() {
  const [state, action] = useActionState(createOrganizationAction, {});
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
      <SubmitButton>Create organization</SubmitButton>
    </form>
  );
}
