"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, TextField } from "@/components/form";
import { setCompanyDetailsAction } from "@/server/organizations/actions";

const FIELDS = [
  { name: "name", label: "Company name", type: "text", required: true },
  { name: "legalName", label: "Legal name", type: "text" },
  { name: "taxId", label: "Tax ID", type: "text" },
  { name: "email", label: "Contact email", type: "email" },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "website", label: "Website", type: "url", placeholder: "https://" },
] as const;

export function DetailsForm({
  organizationId,
  details,
}: {
  organizationId: string;
  details: Record<(typeof FIELDS)[number]["name"], string | null>;
}) {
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
            required={false}
            autoComplete="off"
            {...field}
            defaultValue={state.values?.[name] ?? details[name] ?? ""}
            errors={state.errors?.[name]}
          />
        ))}
      </div>
      <SubmitButton className="justify-self-start">Save details</SubmitButton>
    </form>
  );
}
