"use client";

import { useState } from "react";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
} from "@/components/ui/dialog";
import { membersTexts } from "@/texts/members";
import { InviteForm } from "./invite-form";

export function InviteDialog({ organizationId }: { organizationId: string }) {
  const texts = useTexts(membersTexts);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button type="button">{texts.invite}</Button>
      </DialogTrigger>
      <FormDialogContent isBusy={isSaving}>
        <DialogTitle>{texts.invite}</DialogTitle>
        <DialogDescription>{texts.inviteDescription}</DialogDescription>
        <InviteForm
          organizationId={organizationId}
          onPendingChange={setIsSaving}
          onDone={() => setIsOpen(false)}
        />
      </FormDialogContent>
    </Dialog>
  );
}
