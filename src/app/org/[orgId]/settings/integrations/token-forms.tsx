"use client";

import { useActionState } from "react";
import { CopyField } from "@/components/copy-field";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { addCreatedToken, type CreatedToken } from "@/lib/created-tokens";
import type { FormState } from "@/lib/form-state";
import { createTokenAction, revokeTokenAction } from "@/server/integrations/actions";

export function CreateTokenForm({
  organizationId,
  onPendingChange,
}: {
  organizationId: string;
  onPendingChange?: OnPendingChange;
}) {
  const [state, action, pending] = useActionState(
    async (previous: FormState & { tokens: readonly CreatedToken[] }, formData: FormData) => {
      // Without the previous state, which would send the tokens back to the server.
      const { created, ...result } = await createTokenAction({}, formData);
      return { ...result, tokens: addCreatedToken(previous.tokens, created) };
    },
    { tokens: [] },
  );
  useReportPending(pending, onPendingChange);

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
      {state.tokens.map(({ label, token }) => (
        <div
          key={token}
          role="status"
          className="grid gap-2 rounded-lg border bg-muted/50 p-4"
        >
          <CopyField
            label={`New token for ${label}`}
            value={token}
            copyLabel={`the new token for ${label}`}
          />
          <p className="text-muted-foreground">Copy it now: it will not be shown again.</p>
        </div>
      ))}
    </div>
  );
}

export function RevokeTokenForm({
  organizationId,
  tokenId,
  label,
  onPendingChange,
}: {
  organizationId: string;
  tokenId: string;
  label: string;
  onPendingChange?: OnPendingChange;
}) {
  const [state, action, pending] = useActionState(revokeTokenAction, {});
  useReportPending(pending, onPendingChange);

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
