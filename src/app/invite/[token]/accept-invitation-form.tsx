"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { acceptInvitationAction } from "@/server/invitations/actions";
import { organizationTexts } from "@/texts/organization";

export function AcceptInvitationForm({ token }: { token: string }) {
  const texts = useTexts(organizationTexts);
  const [state, action] = useActionState(acceptInvitationAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={texts.displayName}
        name="displayName"
        autoComplete="name"
        maxLength={80}
        defaultValue={state.values?.displayName}
        errors={state.errors?.displayName}
      />
      <SubmitButton>{texts.join}</SubmitButton>
    </form>
  );
}
