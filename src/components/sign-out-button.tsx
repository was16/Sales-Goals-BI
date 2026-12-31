import { LogOut } from "lucide-react";
import { SubmitButton } from "@/components/form";
import { signOutAction } from "@/server/auth/actions";

export function SignOutButton({ next = "/", iconOnly }: { next?: string; iconOnly?: boolean }) {
  return (
    <form action={signOutAction}>
      <input type="hidden" name="next" value={next} />
      {iconOnly ? (
        <SubmitButton variant="ghost" size="icon-sm" aria-label="Sign out">
          <LogOut aria-hidden />
        </SubmitButton>
      ) : (
        <SubmitButton variant="outline" size="sm">
          Sign out
        </SubmitButton>
      )}
    </form>
  );
}
