"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { acceptInvitationAction } from "@/server/invitations/actions";

export function AcceptInvitationForm({ token }: { token: string }) {
  const [state, action] = useActionState(acceptInvitationAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label="Your display name"
        name="displayName"
        autoComplete="name"
        maxLength={80}
        defaultValue={state.values?.displayName}
        errors={state.errors?.displayName}
      />
      <SubmitButton>Join</SubmitButton>
    </form>
  );
}
