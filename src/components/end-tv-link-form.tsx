"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { useTexts } from "@/components/language";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { endTvLinkAction } from "@/server/tv/actions";
import { integrationsTexts } from "@/texts/integrations";

export function EndTvLinkForm({
  organizationId,
  onPendingChange,
}: {
  organizationId: string;
  onPendingChange?: OnPendingChange;
}) {
  const texts = useTexts(integrationsTexts);
  const [ended, end, pending] = useActionState(endTvLinkAction, {});
  useReportPending(pending, onPendingChange);

  return (
    <form
      action={end}
      onSubmit={(event) => {
        if (!window.confirm(texts.turnOffQuestion)) event.preventDefault();
      }}
      className="grid justify-items-start gap-2"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{ended.message}</FormMessage>
      <SubmitButton variant="outline" aria-label={texts.turnOffLink}>
        {texts.turnOff}
      </SubmitButton>
    </form>
  );
}
