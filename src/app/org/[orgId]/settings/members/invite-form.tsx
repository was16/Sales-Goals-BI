"use client";

import { useActionState, useId } from "react";
import { CopyField } from "@/components/copy-field";
import { FieldError, FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { createInvitationAction } from "@/server/invitations/actions";
import { commonTexts } from "@/texts/common";
import { membersTexts } from "@/texts/members";
import { organizationTexts } from "@/texts/organization";

export function InviteForm({
  organizationId,
  onPendingChange,
  onDone,
}: {
  organizationId: string;
  onPendingChange?: OnPendingChange;
  /** After copying the link. */
  onDone: () => void;
}) {
  const texts = useTexts(membersTexts);
  const { roles } = useTexts(organizationTexts);
  const [state, action, pending] = useActionState(createInvitationAction, {});
  useReportPending(pending, onPendingChange);
  const roleId = useId();

  if (state.invited) return <InvitationLink {...state.invited} onDone={onDone} />;

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label={texts.email}
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={state.values?.email}
        errors={state.errors?.email}
      />
      <div className="grid gap-2">
        <Label htmlFor={roleId}>{texts.role}</Label>
        <NativeSelect
          id={roleId}
          name="role"
          className="w-full"
          defaultValue={state.values?.role ?? "seller"}
          aria-describedby={`${roleId}-error`}
        >
          <NativeSelectOption value="seller">{roles.seller}</NativeSelectOption>
          <NativeSelectOption value="manager">{roles.manager}</NativeSelectOption>
        </NativeSelect>
        <FieldError id={`${roleId}-error`} errors={state.errors?.role} />
      </div>
      <SubmitButton className="justify-self-start">{texts.createLink}</SubmitButton>
    </form>
  );
}

function InvitationLink({
  email,
  link,
  onDone,
}: {
  email: string;
  link: string;
  onDone: () => void;
}) {
  const texts = useTexts(membersTexts);
  const common = useTexts(commonTexts);
  return (
    <div className="grid gap-4">
      <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
        <CopyField label={texts.linkFor(email)} value={link} />
        <p className="text-sm text-muted-foreground">{common.copyNow}</p>
      </div>
      <Button type="button" className="justify-self-start" onClick={onDone}>
        {texts.done}
      </Button>
    </div>
  );
}
