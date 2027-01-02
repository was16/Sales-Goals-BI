"use client";

import { LogOut } from "lucide-react";
import { SubmitButton } from "@/components/form";
import { useTexts } from "@/components/language";
import { signOutAction } from "@/server/auth/actions";
import { commonTexts } from "@/texts/common";

export function SignOutButton({ next = "/", iconOnly }: { next?: string; iconOnly?: boolean }) {
  const t = useTexts(commonTexts);
  return (
    <form action={signOutAction}>
      <input type="hidden" name="next" value={next} />
      {iconOnly ? (
        <SubmitButton variant="ghost" size="icon-sm" aria-label={t.signOut}>
          <LogOut aria-hidden />
        </SubmitButton>
      ) : (
        <SubmitButton variant="outline" size="sm">
          {t.signOut}
        </SubmitButton>
      )}
    </form>
  );
}
