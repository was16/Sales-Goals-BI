"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { PERMISSION_GROUPS, type Permission } from "@/lib/permissions";
import { savePermissionsAction } from "@/server/permissions/actions";

export function PermissionsForm({
  organizationId,
  sellerId,
  granted,
}: {
  organizationId: string;
  sellerId: string;
  granted: Permission[];
}) {
  const [state, action] = useActionState(savePermissionsAction, {});
  const [marked, setMarked] = useState<readonly Permission[]>(granted);

  function mark(permissions: Permission[], on: boolean) {
    const others = marked.filter((permission) => !permissions.includes(permission));
    setMarked(on ? [...others, ...permissions] : others);
  }

  // Not the form's action, because React resets the form after one, and that would undo the
  // checkboxes when an error comes back.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="sellerId" value={sellerId} />
      <FormMessage>{state.message}</FormMessage>
      {PERMISSION_GROUPS.map((group) => {
        const permissions = group.permissions.map(({ value }) => value);
        const markedCount = permissions.filter((value) => marked.includes(value)).length;
        const all = markedCount === permissions.length;
        return (
          <fieldset key={group.label} className="grid gap-3">
            <legend className="mb-3 font-medium">{group.label}</legend>
            {/* Without a name, so that it is not submitted. */}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={all}
                ref={(input) => {
                  if (input) input.indeterminate = markedCount > 0 && !all;
                }}
                onChange={(event) => mark(permissions, event.target.checked)}
              />
              Everything in {group.label}
            </label>
            {group.permissions.map(({ value, label }) => (
              <label key={value} className="ml-6 flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  name={value}
                  checked={marked.includes(value)}
                  onChange={(event) => mark([value], event.target.checked)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        );
      })}
      <SubmitButton className="justify-self-start">Save</SubmitButton>
    </form>
  );
}
