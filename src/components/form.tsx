"use client";

import { useId, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

export function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {errors[0]}
    </p>
  );
}

export function TextField({
  label,
  hint,
  errors,
  ...props
}: ComponentProps<typeof Input> & {
  label: string;
  /** A short text under the field. */
  hint?: string;
  errors?: string[];
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        required
        aria-invalid={Boolean(errors?.length)}
        aria-describedby={describedBy.join(" ") || undefined}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground wrap-anywhere">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} errors={errors} />
    </div>
  );
}

export function SelectField({
  label,
  options,
  placeholder,
  hint,
  defaultValue,
  errors,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, "defaultValue" | "children"> & {
  label: string;
  /** Text only, when it is also the value. */
  options: readonly (
    | string
    | { value: string; label: string; disabled?: boolean; /** When it is not the one of the page. */ lang?: string }
  )[];
  /** Text of an extra empty option, for fields that start without a choice. */
  placeholder?: string;
  /** A short text under the field. */
  hint?: string;
  defaultValue: string;
  errors?: string[];
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        // React resets the form after its action. A new key makes the select start again from the
        // submitted value instead of the first one it had.
        key={defaultValue}
        id={id}
        required
        className="w-full"
        defaultValue={defaultValue}
        aria-invalid={Boolean(errors?.length)}
        aria-describedby={describedBy.join(" ") || undefined}
        {...props}
      >
        {/* Not disabled, because React would then select the next option. */}
        {placeholder && <NativeSelectOption value="">{placeholder}</NativeSelectOption>}
        {options.map((option) => {
          const { value, label, disabled, lang } =
            typeof option === "string"
              ? { value: option, label: option, disabled: undefined, lang: undefined }
              : option;
          return (
            <NativeSelectOption key={value} value={value} disabled={disabled} lang={lang}>
              {label}
            </NativeSelectOption>
          );
        })}
      </NativeSelect>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground wrap-anywhere">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} errors={errors} />
    </div>
  );
}

export function FormMessage({ children }: { children?: string }) {
  if (!children) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

export function SubmitButton(props: ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending} {...props} />;
}
