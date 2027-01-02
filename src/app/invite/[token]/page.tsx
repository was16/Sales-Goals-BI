import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { CenteredCard } from "@/components/centered-card";
import { LanguageProvider } from "@/components/language";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";
import { organizationHome } from "@/lib/paths";
import { requireUser } from "@/server/auth/service";
import { previewInvitation } from "@/server/invitations/service";
import { getLanguage, getTexts } from "@/server/language";
import { organizationTexts } from "@/texts/organization";
import { AcceptInvitationForm } from "./accept-invitation-form";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getTexts(organizationTexts)).invitation,
    // The URL holds a secret, so it must not leak through the Referer header.
    referrer: "no-referrer",
  };
}

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  return (
    <LanguageProvider language={await getLanguage()} setsPage>
      {await invitationCard(token)}
      <Suspense>
        <AttemptNotices />
      </Suspense>
    </LanguageProvider>
  );
}

async function invitationCard(token: string) {
  const path = `/invite/${token}`;
  const user = await requireUser(path);
  const invitation = await previewInvitation(token);
  const texts = await getTexts(organizationTexts);

  if ("problem" in invitation) {
    if (invitation.problem === "already_member") {
      return (
        <CenteredCard title={texts.alreadyMember} description={texts.roleNotChanged}>
          <Button asChild>
            <Link href={organizationHome(invitation.organizationId)}>{texts.open}</Link>
          </Button>
        </CenteredCard>
      );
    }
    return (
      <CenteredCard title={texts.notAvailable} description={texts.notValid}>
        <p className="text-sm">
          {texts.signedInAs(<strong className="break-all">{user.email}</strong>)}
        </p>
        <SignOutButton next={path} />
      </CenteredCard>
    );
  }

  return (
    <CenteredCard
      title={texts.joinTitle(invitation.organizationName)}
      description={texts.invitedAs(texts.rolesInSentence[invitation.role])}
    >
      <AcceptInvitationForm token={token} />
    </CenteredCard>
  );
}
