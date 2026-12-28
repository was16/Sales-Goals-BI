"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { TV_ORDERS } from "@/app/tv/controls";
import { CopyField } from "@/components/copy-field";
import { FieldError, FormMessage, SelectField, SubmitButton } from "@/components/form";
import { formatDay } from "@/lib/day";
import { createTvLinkAction, endTvLinkAction, saveTvSettingsAction } from "@/server/tv/actions";
import type { TvOrder } from "@/server/tv/schema";

const CHECKBOXES = [
  { name: "showRanking", label: "Ranking" },
  { name: "showCompany", label: "Company progress" },
  {
    name: "showAmounts",
    label: "Show amounts of money",
    note: "Off, the link gets only percentages.",
  },
] as const;

type Marks = Record<(typeof CHECKBOXES)[number]["name"], boolean>;

export function TvSettingsForm({
  organizationId,
  order,
  ...saved
}: Marks & { organizationId: string; order: TvOrder }) {
  const [state, action, pending] = useActionState(saveTvSettingsAction, {});
  const [marks, setMarks] = useState<Marks>(saved);
  const errorId = useId();
  const errors = state.errors?.parts;

  return (
    <form
      // Not the form's action, for the same reason as in calendar-forms.tsx.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      <fieldset aria-describedby={errors ? errorId : undefined}>
        <legend className="mb-3 font-medium">What the TV of the link shows</legend>
        <div className="grid gap-3">
          {CHECKBOXES.map(({ name, label, ...rest }) => (
            <div key={name}>
              <label className="flex w-fit items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  name={name}
                  checked={marks[name]}
                  aria-describedby={"note" in rest ? `${errorId}-${name}` : undefined}
                  onChange={(event) => setMarks({ ...marks, [name]: event.target.checked })}
                />
                {label}
              </label>
              {"note" in rest && (
                <p id={`${errorId}-${name}`} className="pl-6 text-muted-foreground">
                  {rest.note}
                </p>
              )}
            </div>
          ))}
          <FieldError id={errorId} errors={errors} />
        </div>
      </fieldset>
      <div className="sm:max-w-sm">
        <SelectField
          label="Order of the ranking"
          name="order"
          options={TV_ORDERS}
          defaultValue={order}
          errors={state.errors?.order}
        />
      </div>
      <SubmitButton className="justify-self-start" disabled={pending} aria-label="Save the TV settings">
        Save
      </SubmitButton>
    </form>
  );
}

export function TvLinkForms({
  organizationId,
  createdOn,
}: {
  organizationId: string;
  /** Null without a link. */
  createdOn: string | null;
}) {
  const [created, create] = useActionState(createTvLinkAction, {});
  const [ended, end] = useActionState(endTvLinkAction, {});
  const hasLink = createdOn !== null;

  return (
    <div className="grid gap-4">
      <p>{hasLink ? `Link created on ${formatDay(createdOn)} (UTC).` : "There is no link."}</p>
      {hasLink && created.link && (
        <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
          <CopyField
            key={created.link}
            label="New TV link"
            value={created.link}
            copyLabel="the new TV link"
          />
          <p className="text-muted-foreground">
            Copy it now: it will not be shown again. Anyone with it can open the TV.
          </p>
        </div>
      )}
      <FormMessage>{created.message ?? ended.message}</FormMessage>
      <div className="flex flex-wrap gap-2">
        <form
          action={create}
          onSubmit={(event) => {
            const question = "Create a new link? The current one stops working on every TV.";
            if (hasLink && !window.confirm(question)) event.preventDefault();
          }}
        >
          <input type="hidden" name="organizationId" value={organizationId} />
          <SubmitButton variant={hasLink ? "outline" : "default"}>
            {hasLink ? "Create a new link" : "Create link"}
          </SubmitButton>
        </form>
        {hasLink && (
          <form
            action={end}
            onSubmit={(event) => {
              const question = "Turn off the link? It stops working on every TV.";
              if (!window.confirm(question)) event.preventDefault();
            }}
          >
            <input type="hidden" name="organizationId" value={organizationId} />
            <SubmitButton variant="outline" aria-label="Turn off the TV link">
              Turn off
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
