import { SubmitButton } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { revokeInvitationAction } from "@/server/invitations/actions";
import { listOpenInvitations } from "@/server/invitations/service";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export async function InvitationList({ organizationId }: { organizationId: string }) {
  const invitations = await listOpenInvitations(organizationId);
  if (invitations.length === 0) {
    return <p className="text-sm text-muted-foreground">No pending invitations.</p>;
  }

  return (
    <ul className="divide-y">
      {invitations.map(({ id, email, role, expired, expiresAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium break-all">{email}</p>
            <p className="text-sm text-muted-foreground">
              <span className="capitalize">{role}</span> ·{" "}
              {expired ? (
                <Badge variant="destructive">Expired</Badge>
              ) : (
                `Expires ${dateFormat.format(new Date(expiresAt))}`
              )}
            </p>
          </div>
          <form action={revokeInvitationAction}>
            <input type="hidden" name="organizationId" value={organizationId} />
            <input type="hidden" name="invitationId" value={id} />
            <SubmitButton variant="outline" size="sm" aria-label={`Revoke the invitation for ${email}`}>
              Revoke
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
