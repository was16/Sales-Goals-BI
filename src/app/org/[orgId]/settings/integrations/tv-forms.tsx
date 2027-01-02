"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { CopyField } from "@/components/copy-field";
import { EndTvLinkForm } from "@/components/end-tv-link-form";
import { FieldError, FormMessage, SelectField, SubmitButton } from "@/components/form";
import { useFormat, useTexts } from "@/components/language";
import { useReportPending, type OnPendingChange } from "@/components/ui/dialog";
import { TV_ORDERS } from "@/lib/tv-orders";
import {
  createTvLinkAction,
  saveTvSettingsAction,
  type TvLinkFormState,
} from "@/server/tv/actions";
import type { TvOrder } from "@/server/tv/schema";
import { commonTexts } from "@/texts/common";
import { integrationsTexts } from "@/texts/integrations";

const PARTS = ["showRanking", "showCompany", "showAmounts"] as const;

type Marks = Record<(typeof PARTS)[number], boolean>;

export function TvSettingsForm({
  organizationId,
  order,
  onPendingChange,
  ...saved
}: Marks & { organizationId: string; order: TvOrder; onPendingChange?: OnPendingChange }) {
  const texts = useTexts(integrationsTexts);
  const common = useTexts(commonTexts);
  const [state, action, pending] = useActionState(saveTvSettingsAction, {});
  useReportPending(pending, onPendingChange);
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
        <legend className="mb-3 font-medium">{texts.whatTvShows}</legend>
        <div className="grid gap-3">
          {PARTS.map((name) => (
            <div key={name}>
              <label className="flex w-fit items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-chart-1"
                  name={name}
                  checked={marks[name]}
                  aria-describedby={name === "showAmounts" ? `${errorId}-${name}` : undefined}
                  onChange={(event) => setMarks({ ...marks, [name]: event.target.checked })}
                />
                {texts.parts[name]}
              </label>
              {name === "showAmounts" && (
                <p id={`${errorId}-${name}`} className="pl-6 text-muted-foreground">
                  {texts.amountsNote}
                </p>
              )}
            </div>
          ))}
          <FieldError id={errorId} errors={errors} />
        </div>
      </fieldset>
      <div className="sm:max-w-sm">
        <SelectField
          label={texts.orderOfRanking}
          name="order"
          options={TV_ORDERS.map((value) => ({ value, label: common.orders[value] }))}
          defaultValue={order}
          errors={state.errors?.order}
        />
      </div>
      <SubmitButton
        className="justify-self-start"
        disabled={pending}
        aria-label={texts.saveTvSettings}
      >
        {common.save}
      </SubmitButton>
    </form>
  );
}

export function TvLinkForms({
  organizationId,
  createdOn,
  onPendingChange,
}: {
  organizationId: string;
  /** Null without a link. */
  createdOn: string | null;
  onPendingChange?: OnPendingChange;
}) {
  const texts = useTexts(integrationsTexts);
  const format = useFormat();
  const [created, create, pending] = useActionState(
    async (previous: TvLinkFormState, formData: FormData): Promise<TvLinkFormState> => {
      // Without the previous state, which would send the link back to the server.
      const result = await createTvLinkAction({}, formData);
      // An error creates nothing, so the link of before still works.
      return { ...result, link: result.link ?? previous.link };
    },
    {},
  );
  useReportPending(pending, onPendingChange);
  const hasLink = createdOn !== null;

  return (
    <div className="grid gap-4">
      <p>{hasLink ? texts.linkCreatedOn(format.day(createdOn)) : texts.thereIsNoLink}</p>
      {hasLink && created.link && (
        <div role="status" className="grid gap-2 rounded-lg border bg-muted/50 p-4">
          <CopyField
            key={created.link}
            label={texts.newTvLink}
            value={created.link}
            copyLabel={texts.theNewTvLink}
          />
          <p className="text-muted-foreground">{texts.copyLinkNow}</p>
        </div>
      )}
      <FormMessage>{created.message}</FormMessage>
      <div className="flex flex-wrap gap-2">
        <form
          action={create}
          onSubmit={(event) => {
            if (hasLink && !window.confirm(texts.replaceQuestion)) event.preventDefault();
          }}
        >
          <input type="hidden" name="organizationId" value={organizationId} />
          <SubmitButton variant={hasLink ? "outline" : "default"}>
            {hasLink ? texts.replaceLink : texts.createLink}
          </SubmitButton>
        </form>
        {hasLink && (
          <EndTvLinkForm organizationId={organizationId} onPendingChange={onPendingChange} />
        )}
      </div>
    </div>
  );
}
