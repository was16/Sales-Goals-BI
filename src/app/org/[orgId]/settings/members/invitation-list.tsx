import { SubmitButton } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { revokeInvitationAction } from "@/server/invitations/actions";
import { listOpenInvitations } from "@/server/invitations/service";
import { getFormat, getTexts } from "@/server/language";
import { membersTexts } from "@/texts/members";
import { organizationTexts } from "@/texts/organization";

/** The day of an instant in UTC. */
const toDay = (instant: string) => new Date(instant).toISOString().slice(0, "YYYY-MM-DD".length);

export async function InvitationList({ organizationId }: { organizationId: string }) {
  const invitations = await listOpenInvitations(organizationId);
  const [texts, { roles }, format] = await Promise.all([
    getTexts(membersTexts),
    getTexts(organizationTexts),
    getFormat(),
  ]);
  if (invitations.length === 0) {
    return <p className="text-sm text-muted-foreground">{texts.nonePending}</p>;
  }

  return (
    <ul className="divide-y">
      {invitations.map(({ id, email, role, expired, expiresAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium break-all">{email}</p>
            <p className="text-sm text-muted-foreground">
              {roles[role]} ·{" "}
              {expired ? (
                <Badge variant="destructive">{texts.expired}</Badge>
              ) : (
                texts.expires(format.day(toDay(expiresAt)))
              )}
            </p>
          </div>
          <form action={revokeInvitationAction}>
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="invitationId" value={id} />
            <SubmitButton variant="outline" size="sm" aria-label={texts.revokeInvitation(email)}>
              {texts.revoke}
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
