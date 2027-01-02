"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
} from "@/components/ui/dialog";
import { InviteForm } from "./invite-form";

export function InviteDialog({ organizationId }: { organizationId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button type="button">Invite</Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isSaving}>
        <DialogTitle>Invite</DialogTitle>
        <DialogDescription>
          Create a link and send it yourself. It works once, for 7 days, and only for the email you
          enter.
        </DialogDescription>
        <InviteForm
          organizationId={organizationId}
          onPendingChange={setIsSaving}
          onDone={() => setIsOpen(false)}
        />
      </FormDialogContent>
    </Dialog>
  );
}
