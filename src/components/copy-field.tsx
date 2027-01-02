"use client";

import { useId, useState } from "react";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { commonTexts } from "@/texts/common";

/** A read-only text with a button that copies it. */
export function CopyField({
  label,
  value,
  copyLabel,
}: {
  label: string;
  value: string;
  /** What the button copies, such as "the address", for screen readers, on pages with more than one of these. */
  copyLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const id = useId();
  const texts = useTexts(commonTexts);
  const buttonLabel = copied ? texts.copiedWhat : texts.copyWhat;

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
          aria-label={copyLabel && buttonLabel(copyLabel)}
        >
          {copied ? texts.copied : texts.copy}
        </Button>
      </div>
    </div>
  );
}
