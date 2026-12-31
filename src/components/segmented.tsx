"use client";

import { useId } from "react";

/** A choice between a few options, side by side. The arrows of the keyboard change it. */
export function Segmented<Value extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  /** Only for screen readers. */
  legend: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  const name = useId();
  return (
    <fieldset className="shrink-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex gap-0.5 rounded-lg bg-muted p-0.5 text-[13px] font-medium">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex h-7 cursor-pointer items-center rounded-md border border-transparent px-2.5 text-muted-foreground hover:text-foreground has-checked:border-border-strong has-checked:bg-background has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
