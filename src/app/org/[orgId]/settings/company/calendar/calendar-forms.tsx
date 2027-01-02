"use client";

import { useActionState, useId, useState } from "react";
import { FieldError, SelectField, SubmitButton, TextField } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useReportPending,
  type OnPendingChange,
} from "@/components/ui/dialog";
import type { FormState } from "@/lib/form-state";
import { submitWith } from "@/lib/submit-with";
import { WEEKDAYS } from "@/lib/weekdays";
import { addDateAction, removeDateAction, setWorkWeekAction } from "@/server/calendar/actions";
import { calendarTexts } from "@/texts/calendar";
import { commonTexts } from "@/texts/common";

const KINDS = ["day_off", "work_day"] as const;

type CalendarDate = {
  id: string;
  name: string;
  kind: "day_off" | "work_day";
  repeats: boolean;
  next: string;
};

export function WorkWeekForm({
  organizationId,
  weekdays,
}: {
  organizationId: string;
  weekdays: number[];
}) {
  const texts = useTexts(calendarTexts);
  const common = useTexts(commonTexts);
  const [state, action, pending] = useActionState(setWorkWeekAction, {});
  const [marked, setMarked] = useState<readonly number[]>(weekdays);
  const errorId = useId();
  const errors = state.errors?.weekdays;

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      <fieldset aria-describedby={errors ? errorId : undefined}>
        <legend className="mb-3 font-medium">{texts.daysOfWeek}</legend>
        <div className="grid gap-3">
          {WEEKDAYS.map((value) => (
            <label key={value} className="flex w-fit items-center gap-2">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-chart-1"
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
              {texts.weekdays[value]}
            </label>
          ))}
          <FieldError id={errorId} errors={errors} />
        </div>
      </fieldset>
      <SubmitButton
        className="justify-self-start"
        disabled={pending}
        aria-label={texts.saveWorkingDays}
      >
        {common.save}
      </SubmitButton>
    </form>
  );
}

/** The dates, with the button and the dialog that add one. */
export function DatesSection({
  organizationId,
  dates,
}: {
  organizationId: string;
  dates: CalendarDate[];
}) {
  const texts = useTexts(calendarTexts);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState("");

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-medium">{texts.dates}</h3>
        <Dialog
          open={isOpen}
          onOpenChange={(open) => {
            setIsOpen(open);
            if (open) setSuccess("");
          }}
        >
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              {texts.addDate}
            </Button>
          </DialogTrigger>
          <FormDialogContent isBusy={isSaving}>
            <DialogTitle>{texts.addDateTitle}</DialogTitle>
            <DialogDescription>{texts.addDateDescription}</DialogDescription>
            <AddDateForm
              organizationId={organizationId}
              onPendingChange={setIsSaving}
              onAdded={(message) => {
                setIsOpen(false);
                setSuccess(message);
              }}
            />
          </FormDialogContent>
        </Dialog>
      </div>
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium empty:hidden">
        {success}
      </p>
      <DateList organizationId={organizationId} dates={dates} />
    </section>
  );
}

function DateList({
  organizationId,
  dates,
}: {
  organizationId: string;
  dates: CalendarDate[];
}) {
  const texts = useTexts(calendarTexts);
  const format = useFormat();
  if (dates.length === 0) return <p className="text-muted-foreground">{texts.noDates}</p>;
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
                {texts.kinds[kind]}
              </Badge>
            </p>
            <p className="text-muted-foreground">
              {repeats ? texts.everyYear(format.day(next)) : format.day(next)}
            </p>
          </div>
          <RemoveDateForm
            organizationId={organizationId}
            dateId={id}
            label={texts.removeDate(name, format.day(next))}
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
  const texts = useTexts(calendarTexts);
  const [, action] = useActionState(removeDateAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="dateId" value={dateId} />
      <SubmitButton variant="outline" size="sm" aria-label={label}>
        {texts.remove}
      </SubmitButton>
    </form>
  );
}

function AddDateForm({
  organizationId,
  onPendingChange,
  onAdded,
}: {
  organizationId: string;
  onPendingChange?: OnPendingChange;
  /** With the message of the action. */
  onAdded: (message: string) => void;
}) {
  const texts = useTexts(calendarTexts);
  const [state, action, pending] = useActionState(async (previous: FormState, formData: FormData) => {
    const result = await addDateAction(previous, formData);
    if (result.success) onAdded(result.success);
    return result;
  }, {});
  useReportPending(pending, onPendingChange);

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      <DateFields errors={state.errors} />
      <SubmitButton className="justify-self-start" disabled={pending}>
        {texts.addDate}
      </SubmitButton>
    </form>
  );
}

function DateFields({ errors }: { errors: FormState["errors"] }) {
  const texts = useTexts(calendarTexts);
  const [isDayOff, setIsDayOff] = useState(true);
  const [repeats, setRepeats] = useState(false);
  const errorId = useId();

  return (
    <>
      <TextField label={texts.date} name="day" type="date" errors={errors?.day} />
      <TextField label={texts.name} name="name" type="text" autoComplete="off" errors={errors?.name} />
      <SelectField
        label={texts.type}
        name="kind"
        options={KINDS.map((value) => ({ value, label: texts.kinds[value] }))}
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
            className="size-4 shrink-0 accent-chart-1"
            name="repeats"
            checked={repeats}
            disabled={!isDayOff}
            onChange={(event) => setRepeats(event.target.checked)}
            aria-describedby={errors?.repeats ? errorId : undefined}
          />
          {texts.repeat}
        </label>
        <FieldError id={errorId} errors={errors?.repeats} />
      </div>
    </>
  );
}
