"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { signInAction } from "@/server/auth/actions";
import { authTexts } from "@/texts/auth";

export function SignInForm({ next }: { next: string }) {
  const t = useTexts(authTexts);
  const [state, action] = useActionState(signInAction, {});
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
        label={t.password}
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state.errors?.password}
      />
      <SubmitButton>{t.signIn}</SubmitButton>
    </form>
  );
}
