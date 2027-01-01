"use client";

import { startTransition, useActionState, useRef, useState, type FormEvent } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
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

const LABELS = new Map<Permission, string>(
  PERMISSION_GROUPS.flatMap(({ permissions }) => permissions.map(({ value, label }) => [value, label])),
);

/** What a hidden permission would show, inside a sentence. */
const HIDDEN_DATA: Partial<Record<Permission, string>> = {
  view_own_progress: "their own numbers",
  view_company_progress: "the company total",
};

/** Permissions whose label is in the plural. */
const PLURAL: readonly Permission[] = ["view_charts", "view_top_products"];

const listFormat = new Intl.ListFormat("en-GB");
const listLabels = (permissions: Permission[]) =>
  listFormat.format([...new Set(permissions)].map((permission) => LABELS.get(permission) ?? ""));

/** For each page, a text like "Ranking shows their own numbers". */
function describeConflicts(conflicts: PermissionConflict[]) {
  return [...new Set(conflicts.map(({ page }) => page))].map((page) => {
    const hidden = conflicts.filter((conflict) => conflict.page === page).map(({ hidden }) => hidden);
    return {
      page,
      hidden,
      text: `${LABELS.get(page)} ${PLURAL.includes(page) ? "show" : "shows"} ${listFormat.format(hidden.map((value) => HIDDEN_DATA[value] ?? ""))}`,
    };
  });
}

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
            <fieldset key={group.label} className="grid gap-3">
              <legend className="mb-3 font-medium">{group.label}</legend>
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
                Everything in {group.label}
              </label>
              {group.permissions.map((permission) => {
                const { value, label } = permission;
                const note = "note" in permission ? permission.note : null;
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
                      {label}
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
          {describeConflicts(conflicts).map(({ page, hidden, text }) => (
            <li key={page}>
              {text}, although {listLabels(hidden)} {hidden.length > 1 ? "are" : "is"} off.
            </li>
          ))}
        </ul>
      )}
      <SubmitButton className="justify-self-start" disabled={pending}>
        Save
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
  const pages = conflicts.map(({ page }) => page);
  const hidden = conflicts.map((conflict) => conflict.hidden);
  const onlyTotal = hidden.every((permission) => permission === "view_company_progress");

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
          <AlertDialogTitle>This seller will still see hidden information</AlertDialogTitle>
          <AlertDialogDescription>
            {describeConflicts(conflicts).map(({ text }) => `${text}. `)}
            This seller will see {onlyTotal ? "it" : "them"} there, even with {listLabels(hidden)} off.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogCancel>Keep as it is</AlertDialogCancel>
          {/* Long lists of names wrap on small screens. */}
          <AlertDialogAction
            className="h-auto! min-h-8 shrink! py-1 whitespace-normal!"
            onClick={onAccept}
          >
            {turnedOn ? `Turn on ${listLabels(hidden)} too` : `Turn off ${listLabels(pages)} too`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
