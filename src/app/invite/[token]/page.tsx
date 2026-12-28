import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { CenteredCard } from "@/components/centered-card";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { organizationHome } from "@/lib/paths";
import { requireUser } from "@/server/auth/service";
import { previewInvitation } from "@/server/invitations/service";
import { AcceptInvitationForm } from "./accept-invitation-form";

// The URL holds a secret, so it must not leak through the Referer header.
export const metadata: Metadata = { title: "Invitation", referrer: "no-referrer" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  return (
    <>
      {await invitationCard(token)}
      <Suspense>
        <AttemptNotices />
      </Suspense>
    </>
  );
}

async function invitationCard(token: string) {
  const path = `/invite/${token}`;
  const user = await requireUser(path);
  const invitation = await previewInvitation(token);

  if ("problem" in invitation) {
    if (invitation.problem === "already_member") {
      return (
        <CenteredCard title="You are already a member" description="Your role has not changed.">
          <Button asChild>
            <Link href={organizationHome(invitation.organizationId)}>Open the organization</Link>
          </Button>
        </CenteredCard>
      );
    }
    return (
      <CenteredCard
        title="Invitation not available"
        description="This invitation is not valid for your account."
      >
        <p className="text-sm">
          You are signed in as <strong className="break-all">{user.email}</strong>. If the invitation was sent
          to another address, sign out and use that account.
        </p>
        <SignOutButton next={path} />
      </CenteredCard>
    );
  }

  return (
    <CenteredCard
      title={`Join ${invitation.organizationName}`}
      description={`You were invited as a ${invitation.role}.`}
    >
      <AcceptInvitationForm token={token} />
    </CenteredCard>
  );
}
