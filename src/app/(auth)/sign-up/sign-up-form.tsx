"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { signUpAction } from "@/server/auth/actions";
import { authTexts } from "@/texts/auth";

export function SignUpForm({ next }: { next: string }) {
  const t = useTexts(authTexts);
  const [state, action] = useActionState(signUpAction, {});

  if (state.sentTo) {
    return (
      <p role="status" className="text-sm">
        {t.checkInbox(<strong className="break-all">{state.sentTo}</strong>)}
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={t.email}
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={state.errors?.email}
      />
      <TextField
        label={t.newPassword}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        errors={state.errors?.password}
      />
      <SubmitButton>{t.createAccount}</SubmitButton>
    </form>
  );
}
