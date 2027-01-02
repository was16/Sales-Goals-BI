"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import type { FormState } from "@/lib/form-state";
import {
  findConflicts,
  PERMISSION_GROUPS,
  resolveConflicts,
  type Permission,
  type PermissionConflict,
} from "@/lib/permissions";
import { savePermissionsAction } from "@/server/permissions/actions";
import { commonTexts } from "@/texts/common";
import { permissionsTexts } from "@/texts/permissions";

/** Only some of them have a note. */
const noteOf = (notes: Partial<Record<Permission, string>>, permission: Permission) =>
  notes[permission];

export function PermissionsForm({
  organizationId,
  sellerId,
  granted,
  onPendingChange,
  onSaved,
}: {
  organizationId: string;
  sellerId: string;
  granted: Permission[];
  onPendingChange?: OnPendingChange;
  onSaved: () => void;
}) {
  const texts = useTexts(permissionsTexts);
  const common = useTexts(commonTexts);
  const [state, action, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await savePermissionsAction(previous, formData);
      if (result.success) onSaved();
      return result;
    },
    {},
  );
  useReportPending(pending, onPendingChange);
  const [marked, setMarked] = useState<readonly Permission[]>(granted);
  const [warningOpen, setWarningOpen] = useState(false);
  // Kept after closing, so that the text does not disappear during the animation.
  const [warning, setWarning] = useState<{ conflicts: PermissionConflict[]; turnedOn: boolean }>({
    conflicts: [],
    turnedOn: false,
  });
  const changedCheckbox = useRef<HTMLInputElement>(null);
  const conflicts = findConflicts(marked);

  function mark(permissions: Permission[], checkbox: HTMLInputElement) {
    const turnedOn = checkbox.checked;
    const others = marked.filter((permission) => !permissions.includes(permission));
    const changed = turnedOn ? [...others, ...permissions] : others;
    setMarked(changed);

    const created = findConflicts(changed).filter(
      ({ page, hidden }) =>
        !conflicts.some((conflict) => conflict.page === page && conflict.hidden === hidden),
    );
    if (created.length > 0) {
      changedCheckbox.current = checkbox;
      setWarning({ conflicts: created, turnedOn });
      setWarningOpen(true);
    }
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
      <div className="grid items-start gap-6 sm:grid-cols-2">
        {PERMISSION_GROUPS.map((group) => {
          const permissions = group.permissions.map(({ value }) => value);
          const markedCount = permissions.filter((value) => marked.includes(value)).length;
          const all = markedCount === permissions.length;
          return (
            <fieldset key={group.value} className="grid gap-3">
              <legend className="mb-3 font-medium">{texts.groups[group.value]}</legend>
              {/* Without a name, so that it is not submitted. */}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-chart-1"
                  checked={all}
                  ref={(input) => {
                    if (input) input.indeterminate = markedCount > 0 && !all;
                  }}
                  onChange={(event) => mark(permissions, event.target)}
                />
                {texts.everythingIn[group.value]}
              </label>
              {permissions.map((value) => {
                const note = noteOf(texts.notes, value);
                return (
                  <div key={value} className="ml-6 grid gap-1">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-chart-1"
                        name={value}
                        checked={marked.includes(value)}
                        onChange={(event) => mark([value], event.target)}
                        aria-describedby={note ? `${value}-note` : undefined}
                      />
                      {texts.labels[value]}
                    </label>
                    {note && (
                      <p id={`${value}-note`} className="ml-6 text-muted-foreground">
                        {note}
                      </p>
                    )}
                  </div>
                );
              })}
            </fieldset>
          );
        })}
      </div>
      {conflicts.length > 0 && (
        <ul className="grid gap-1 rounded-lg border p-3">
          {conflicts.map(({ page }) => (
            <li key={page}>{texts.conflicts[page]}</li>
          ))}
        </ul>
      )}
      <SubmitButton className="justify-self-start" disabled={pending}>
        {common.save}
      </SubmitButton>
      <ConflictDialog
        open={warningOpen}
        onOpenChange={setWarningOpen}
        {...warning}
        onAccept={() => setMarked(resolveConflicts(marked, warning.conflicts, warning.turnedOn))}
        onClosed={() => changedCheckbox.current?.focus()}
      />
    </form>
  );
}

function ConflictDialog({
  open,
  onOpenChange,
  conflicts,
  turnedOn,
  onAccept,
  onClosed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflicts: PermissionConflict[];
  turnedOn: boolean;
  onAccept: () => void;
  onClosed: () => void;
}) {
  const texts = useTexts(permissionsTexts);
  const format = useFormat();
  const pages = conflicts.map(({ page }) => page);
  const hidden = [...new Set(conflicts.map((conflict) => conflict.hidden))];
  const onlyTotal = hidden.every((permission) => permission === "view_company_progress");
  const listLabels = (permissions: Permission[]) =>
    format.list(permissions.map((permission) => texts.labels[permission]));

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="grid-cols-[minmax(0,1fr)] data-[size=default]:sm:max-w-md"
        onCloseAutoFocus={(event) => {
          // Radix only gives the focus back to a trigger, and here there is none.
          event.preventDefault();
          onClosed();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{texts.warningTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {pages.map((page) => `${texts.warnings[page]} `)}
            {onlyTotal
              ? texts.stillSeesTotal(listLabels(hidden))
              : texts.stillSeesNumbers(hidden.length, listLabels(hidden))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogCancel>{texts.keep}</AlertDialogCancel>
          {/* Long lists of names wrap on small screens. */}
          <AlertDialogAction
            className="h-auto! min-h-8 shrink! py-1 whitespace-normal!"
            onClick={onAccept}
          >
            {turnedOn ? texts.turnOn(listLabels(hidden)) : texts.turnOff(listLabels(pages))}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
