"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import { setCompanyDetailsAction } from "@/server/organizations/actions";
import { settingsTexts } from "@/texts/settings";

const FIELDS = [
  { name: "name", type: "text", required: true },
  { name: "legalName", type: "text" },
  { name: "taxId", type: "text" },
  { name: "email", type: "email" },
  { name: "phone", type: "tel" },
  { name: "website", type: "url", placeholder: "https://" },
] as const;

export function DetailsForm({
  organizationId,
  details,
}: {
  organizationId: string;
  details: Record<(typeof FIELDS)[number]["name"], string | null>;
}) {
  const texts = useTexts(settingsTexts);
  const [state, action] = useActionState(setCompanyDetailsAction, {});

  return (
    // The server says what is wrong with each field, in the language of the app.
    <form action={action} noValidate className="grid gap-4">
      <input type="hidden" name="organizationId" value={organizationId} />
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium empty:hidden">
        {state.success}
      </p>
      <FormMessage>{state.message}</FormMessage>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {FIELDS.map(({ name, ...field }) => (
          <TextField
            key={name}
            name={name}
            label={texts.details[name]}
            required={false}
            autoComplete="off"
            {...field}
            defaultValue={state.values?.[name] ?? details[name] ?? ""}
            errors={state.errors?.[name]}
          />
        ))}
      </div>
      <SubmitButton className="justify-self-start">{texts.saveDetails}</SubmitButton>
    </form>
  );
}
