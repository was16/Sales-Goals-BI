"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { FieldError, SelectField, SubmitButton, TextField } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { formatDay } from "@/lib/day";
import type { FormState } from "@/lib/form-state";
import { addDateAction, removeDateAction, setWorkWeekAction } from "@/server/calendar/actions";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
].map((label, index) => ({ label, value: index + 1 }));

const KINDS = [
  { value: "day_off", label: "Day off" },
  { value: "work_day", label: "Work day" },
];

type CalendarDate = {
  id: string;
  name: string;
  kind: "day_off" | "work_day";
  repeats: boolean;
  next: string;
};

/**
 * Not the form's action, because React resets the form after one, and that would undo the
 * checkboxes when an error comes back.
 */
function submitWith(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}

export function WorkWeekForm({
  organizationId,
  weekdays,
}: {
  organizationId: string;
  weekdays: number[];
}) {
  const [state, action, pending] = useActionState(setWorkWeekAction, {});
  const [marked, setMarked] = useState(weekdays);
  const errorId = useId();
  const errors = state.errors?.weekdays;

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      <fieldset aria-describedby={errors ? errorId : undefined}>
        <legend className="mb-3 font-medium">Days of the week</legend>
        <div className="grid gap-3">
          {WEEKDAYS.map(({ label, value }) => (
            <label key={value} className="flex w-fit items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                name={`day${value}`}
                checked={marked.includes(value)}
                onChange={(event) =>
                  setMarked(
                    event.target.checked
                      ? [...marked, value]
                      : marked.filter((other) => other !== value),
                  )
                }
              />
              {label}
            </label>
          ))}
          <FieldError id={errorId} errors={errors} />
        </div>
      </fieldset>
      <SubmitButton
        className="justify-self-start"
        disabled={pending}
        aria-label="Save the working days"
      >
        Save
      </SubmitButton>
    </form>
  );
}

export function DateList({
  organizationId,
  dates,
}: {
  organizationId: string;
  dates: CalendarDate[];
}) {
  if (dates.length === 0) return <p className="text-muted-foreground">No dates yet.</p>;
  return (
    <ul className="divide-y">
      {dates.map(({ id, name, kind, repeats, next }) => (
        <li
          key={id}
          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="grid min-w-0 gap-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
              <Badge variant={kind === "day_off" ? "secondary" : "outline"}>
                {kind === "day_off" ? "Day off" : "Work day"}
              </Badge>
            </p>
            <p className="text-muted-foreground">
              {formatDay(next)}
              {repeats && ", every year"}
            </p>
          </div>
          <RemoveDateForm
            organizationId={organizationId}
            dateId={id}
            label={`Remove ${name}, ${formatDay(next)}`}
          />
        </li>
      ))}
    </ul>
  );
}

function RemoveDateForm({
  organizationId,
  dateId,
  label,
}: {
  organizationId: string;
  dateId: string;
  label: string;
}) {
  const [, action] = useActionState(removeDateAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="dateId" value={dateId} />
      <SubmitButton variant="outline" size="sm" aria-label={label}>
        Remove
      </SubmitButton>
    </form>
  );
}

export function AddDateForm({ organizationId }: { organizationId: string }) {
  // Counts the added dates, so that the fields start again, empty, after each one.
  const [addedCount, setAddedCount] = useState(0);
  const [state, action, pending] = useActionState(async (previous: FormState, formData: FormData) => {
    const result = await addDateAction(previous, formData);
    if (result.success) setAddedCount((count) => count + 1);
    return result;
  }, {});

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <h3 className="font-medium">Add a date</h3>
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      <DateFields key={addedCount} errors={state.errors} />
      <SubmitButton className="justify-self-start" disabled={pending}>
        Add date
      </SubmitButton>
    </form>
  );
}

function DateFields({ errors }: { errors: FormState["errors"] }) {
  const [isDayOff, setIsDayOff] = useState(true);
  const [repeats, setRepeats] = useState(false);
  const errorId = useId();

  return (
    <>
      <TextField label="Date" name="day" type="date" errors={errors?.day} />
      <TextField label="Name" name="name" type="text" autoComplete="off" errors={errors?.name} />
      <SelectField
        label="Type"
        name="kind"
        options={KINDS}
        defaultValue="day_off"
        errors={errors?.kind}
        onChange={(event) => {
          setIsDayOff(event.target.value === "day_off");
          setRepeats(false);
        }}
      />
      <div className="grid gap-2">
        <label className="flex w-fit items-center gap-2 has-disabled:text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-primary"
            name="repeats"
            checked={repeats}
            disabled={!isDayOff}
            onChange={(event) => setRepeats(event.target.checked)}
            aria-describedby={errors?.repeats ? errorId : undefined}
          />
          Repeat every year
        </label>
        <FieldError id={errorId} errors={errors?.repeats} />
      </div>
    </>
  );
}
