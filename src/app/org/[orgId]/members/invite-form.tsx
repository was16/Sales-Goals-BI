"use client";

import { useActionState, useId } from "react";
import { CopyField } from "@/components/copy-field";
import { FieldError, FormMessage, SubmitButton, TextField } from "@/components/form";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { createInvitationAction } from "@/server/invitations/actions";

export function InviteForm({ organizationId }: { organizationId: string }) {
  const [state, action] = useActionState(createInvitationAction, {});
  const roleId = useId();

  return (
    <div className="grid gap-4">
      <form action={action} className="grid items-start gap-4 sm:grid-cols-[1fr_auto_auto]">
        <input type="hidden" name="organizationId" value={organizationId} />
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
        <SubmitButton className="sm:mt-5.5">Create link</SubmitButton>
      </form>
      <FormMessage>{state.message}</FormMessage>
      {state.invited && <InvitationLink key={state.invited.link} {...state.invited} />}
    </div>
  );
}

function InvitationLink({ email, link }: { email: string; link: string }) {
  return (
    <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
      <CopyField label={`Invitation link for ${email}`} value={link} />
      <p className="text-sm text-muted-foreground">Copy it now: it will not be shown again.</p>
    </div>
  );
}
