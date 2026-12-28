"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { endTvLinkAction } from "@/server/tv/actions";

export function EndTvLinkForm({ organizationId }: { organizationId: string }) {
  const [ended, end] = useActionState(endTvLinkAction, {});

  return (
    <form
      action={end}
      onSubmit={(event) => {
        const question = "Turn off the link? It stops working on every TV.";
        if (!window.confirm(question)) event.preventDefault();
      }}
      className="grid justify-items-start gap-2"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{ended.message}</FormMessage>
      <SubmitButton variant="outline" aria-label="Turn off the TV link">
        Turn off
      </SubmitButton>
    </form>
  );
}
