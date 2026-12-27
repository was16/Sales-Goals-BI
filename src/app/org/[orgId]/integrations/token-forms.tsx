"use client";

import { useActionState } from "react";
import { CopyField } from "@/components/copy-field";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { createTokenAction, revokeTokenAction } from "@/server/integrations/actions";

export function CreateTokenForm({ organizationId }: { organizationId: string }) {
  const [state, action] = useActionState(createTokenAction, {});

  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-4 sm:max-w-sm">
        <input type="hidden" name="organizationId" value={organizationId} />
        <TextField
          label="Label"
          name="label"
          type="text"
          autoComplete="off"
          placeholder="Store system"
          defaultValue={state.values?.label ?? ""}
          errors={state.errors?.label}
        />
        <SubmitButton className="justify-self-start">Create token</SubmitButton>
      </form>
      {state.created && (
        <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
          <CopyField
            key={state.created.token}
            label={`New token for ${state.created.label}`}
            value={state.created.token}
            copyLabel="the new token"
          />
          <p className="text-muted-foreground">Copy it now: it will not be shown again.</p>
        </div>
      )}
    </div>
  );
}

export function RevokeTokenForm({
  organizationId,
  tokenId,
  label,
}: {
  organizationId: string;
  tokenId: string;
  label: string;
}) {
  const [state, action] = useActionState(revokeTokenAction, {});
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const question = `Revoke the token ${label}? Calls with it will be refused. This cannot be undone.`;
        if (!window.confirm(question)) event.preventDefault();
      }}
      className="grid gap-3"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="tokenId" value={tokenId} />
      <FormMessage>{state.message}</FormMessage>
      <SubmitButton
        variant="outline"
        size="sm"
        className="justify-self-start"
        aria-label={`Revoke the token ${label}`}
      >
        Revoke
      </SubmitButton>
    </form>
  );
}
