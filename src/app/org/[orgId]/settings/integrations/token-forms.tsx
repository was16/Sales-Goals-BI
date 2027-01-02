"use client";

import { useActionState } from "react";
import { CopyField } from "@/components/copy-field";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { addCreatedToken, type CreatedToken } from "@/lib/created-tokens";
import type { FormState } from "@/lib/form-state";
import { createTokenAction, revokeTokenAction } from "@/server/integrations/actions";
import { commonTexts } from "@/texts/common";
import { integrationsTexts } from "@/texts/integrations";

export function CreateTokenForm({
  organizationId,
  onPendingChange,
}: {
  organizationId: string;
  onPendingChange?: OnPendingChange;
}) {
  const texts = useTexts(integrationsTexts);
  const common = useTexts(commonTexts);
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
          label={texts.label}
          name="label"
          type="text"
          autoComplete="off"
          placeholder={texts.labelExample}
          defaultValue={state.values?.label ?? ""}
          errors={state.errors?.label}
        />
        <SubmitButton className="justify-self-start">{texts.createToken}</SubmitButton>
      </form>
      {state.tokens.map(({ label, token }) => (
        <div
          key={token}
          role="status"
          className="grid gap-2 rounded-lg border bg-muted/50 p-4"
        >
          <CopyField
            label={texts.newToken(label)}
            value={token}
            copyLabel={texts.theNewToken(label)}
          />
          <p className="text-muted-foreground">{common.copyNow}</p>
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
  const texts = useTexts(integrationsTexts);
  const [state, action, pending] = useActionState(revokeTokenAction, {});
  useReportPending(pending, onPendingChange);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(texts.revokeQuestion(label))) event.preventDefault();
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
        aria-label={texts.revokeToken(label)}
      >
        {texts.revoke}
      </SubmitButton>
    </form>
  );
}
