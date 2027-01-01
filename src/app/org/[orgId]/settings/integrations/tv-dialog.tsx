"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useBusyCount,
} from "@/components/ui/dialog";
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
  const { isBusy, onPendingChange } = useBusyCount();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" aria-label={`Configure ${name}`}>
          Configure
        </Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isBusy}>
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>
          A full-screen page for the TV of the sales room, which opens it with a secret link and
          without an account.
        </DialogDescription>
        <div className="grid gap-6">
          <TvSettingsForm
            organizationId={organizationId}
            {...settings}
            onPendingChange={onPendingChange}
          />
          <section className="grid gap-3">
            <h3 className="font-medium">Link</h3>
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
