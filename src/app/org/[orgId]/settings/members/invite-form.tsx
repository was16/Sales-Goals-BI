"use client";

import { useActionState, useId } from "react";
import { CopyField } from "@/components/copy-field";
import { FieldError, FormMessage, SubmitButton, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { createInvitationAction } from "@/server/invitations/actions";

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
  const [state, action, pending] = useActionState(createInvitationAction, {});
  useReportPending(pending, onPendingChange);
  const roleId = useId();

  if (state.invited) return <InvitationLink {...state.invited} onDone={onDone} />;

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <FormMessage>{state.message}</FormMessage>
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={state.values?.email}
        errors={state.errors?.email}
      />
      <div className="grid gap-2">
        <Label htmlFor={roleId}>Role</Label>
        <NativeSelect
          id={roleId}
          name="role"
          className="w-full"
          defaultValue={state.values?.role ?? "seller"}
          aria-describedby={`${roleId}-error`}
        >
          <NativeSelectOption value="seller">Seller</NativeSelectOption>
          <NativeSelectOption value="manager">Manager</NativeSelectOption>
        </NativeSelect>
        <FieldError id={`${roleId}-error`} errors={state.errors?.role} />
      </div>
      <SubmitButton className="justify-self-start">Create link</SubmitButton>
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
  return (
    <div className="grid gap-4">
      <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
        <CopyField label={`Invitation link for ${email}`} value={link} />
        <p className="text-sm text-muted-foreground">Copy it now: it will not be shown again.</p>
      </div>
      <Button type="button" className="justify-self-start" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
