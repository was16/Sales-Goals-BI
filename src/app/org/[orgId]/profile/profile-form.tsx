"use client";

import { useActionState, useState } from "react";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/form";
import { useTexts } from "@/components/language";
import type { Language } from "@/lib/language";
import { submitWith } from "@/lib/submit-with";
import { saveProfileAction, type ProfileFormState } from "@/server/profile/actions";
import { profileTexts } from "@/texts/profile";

/** Each one in its own language, for who does not read the one of the page. */
const LANGUAGE_NAMES: { value: Language; label: string; lang: Language }[] = [
  { value: "en", label: "English", lang: "en" },
  { value: "pt-BR", label: "Português (Brasil)", lang: "pt-BR" },
];

export function ProfileForm({
  organizationId,
  name,
  email,
  language,
}: {
  organizationId: string;
  name: string;
  email: string;
  language: Language;
}) {
  const t = useTexts(profileTexts);
  // Both start once. The page can come again with a name from another tab, and what the person sees
  // in the field is always what is compared.
  const [typedName, setTypedName] = useState(name);
  const [shownName, setShownName] = useState(name);
  const [state, action, pending] = useActionState(
    async (previous: ProfileFormState, formData: FormData) => {
      const result = await saveProfileAction(previous, formData);
      if (result.savedName !== undefined) setShownName(result.savedName);
      return result;
    },
    {},
  );

  return (
    <form onSubmit={submitWith(action)} className="grid gap-4 sm:max-w-sm">
      <input type="hidden" name="organizationId" value={organizationId} />
      <input type="hidden" name="shownName" value={shownName} />
      {/* Always present, so that screen readers notice when its text changes. */}
      <p role="status" className="font-medium empty:hidden">
        {pending ? undefined : state.success}
      </p>
      <FormMessage>{pending ? undefined : state.message}</FormMessage>
      <TextField
        label={t.name}
        name="name"
        type="text"
        autoComplete="name"
        maxLength={80}
        hint={t.nameHint}
        value={typedName}
        onChange={(event) => setTypedName(event.target.value)}
        errors={state.errors?.name}
      />
      <TextField label={t.email} type="email" readOnly required={false} value={email} />
      <SelectField
        label={t.language}
        name="language"
        hint={t.languageHint}
        options={LANGUAGE_NAMES}
        defaultValue={language}
        errors={state.errors?.language}
      />
      <SubmitButton className="justify-self-start" disabled={pending}>
        {t.save}
      </SubmitButton>
    </form>
  );
}
