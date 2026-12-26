"use client";

import { useActionState, useId, useState } from "react";
import { FieldError, FormMessage, SubmitButton, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [copied, setCopied] = useState(false);
  const id = useId();

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  return (
    <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
      <Label htmlFor={id} className="break-all">
        Invitation link for {email}
      </Label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={link} onFocus={(event) => event.target.select()} />
        <Button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">Copy it now: it will not be shown again.</p>
    </div>
  );
}
