"use client";

import type { ComponentProps } from "react";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useBusyCount,
} from "@/components/ui/dialog";
import { integrationsTexts } from "@/texts/integrations";
import { TvLinkForms, TvSettingsForm } from "./tv-forms";

export function TvDialog({
  name,
  organizationId,
  linkCreatedOn,
  ...settings
}: Omit<ComponentProps<typeof TvSettingsForm>, "onPendingChange"> & {
  name: string;
  /** Null without a link. */
  linkCreatedOn: string | null;
}) {
  const texts = useTexts(integrationsTexts);
  const { isBusy, onPendingChange } = useBusyCount();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" aria-label={texts.configureWhat(name)}>
          {texts.configure}
        </Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isBusy}>
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>{texts.tvDetails}</DialogDescription>
        <div className="grid gap-6">
          <TvSettingsForm
            organizationId={organizationId}
            {...settings}
            onPendingChange={onPendingChange}
          />
          <section className="grid gap-3">
            <h3 className="font-medium">{texts.link}</h3>
            <TvLinkForms
              organizationId={organizationId}
              createdOn={linkCreatedOn}
              onPendingChange={onPendingChange}
            />
          </section>
        </div>
      </FormDialogContent>
    </Dialog>
  );
}
