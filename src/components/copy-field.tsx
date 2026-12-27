"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A read-only text with a button that copies it. */
export function CopyField({
  label,
  value,
  copyLabel,
}: {
  label: string;
  value: string;
  /** What the button copies, for screen readers, on pages with more than one of these. */
  copyLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const id = useId();
  const buttonText = copied ? "Copied" : "Copy";

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="break-all">
        {label}
      </Label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={value} onFocus={(event) => event.target.select()} />
        <Button
          type="button"
          onClick={copy}
          aria-label={copyLabel && `${buttonText} ${copyLabel}`}
        >
          {buttonText}
        </Button>
      </div>
    </div>
  );
}
