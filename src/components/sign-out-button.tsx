import { SubmitButton } from "@/components/form";
import { signOutAction } from "@/server/auth/actions";

export function SignOutButton({ next = "/" }: { next?: string }) {
  return (
    <form action={signOutAction}>
      <input type="hidden" name="next" value={next} />
      <SubmitButton variant="outline" size="sm">
        Sign out
      </SubmitButton>
    </form>
  );
}
