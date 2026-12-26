"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { signUpAction } from "@/server/auth/actions";

export function SignUpForm({ next }: { next: string }) {
  const [state, action] = useActionState(signUpAction, {});

  if (state.sentTo) {
    return (
      <p role="status" className="text-sm">
        Check your inbox. If <strong className="break-all">{state.sentTo}</strong> does not have an account
        yet, we sent it a confirmation link.
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={state.errors?.email}
      />
      <TextField
        label="Password (at least 8 characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        errors={state.errors?.password}
      />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}
