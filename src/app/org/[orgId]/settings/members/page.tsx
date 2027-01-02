import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { requireManager } from "@/server/organizations/service";
import { getMembers } from "@/server/permissions/service";
import { membersTexts } from "@/texts/members";
import { InvitationList } from "./invitation-list";
import { MemberList } from "./member-list";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(membersTexts)).title };
}

export default async function MembersPage({ params }: PageProps<"/org/[orgId]/settings/members">) {
  const { orgId } = await params;
  const organization = await requireManager(orgId);
  const members = await getMembers(orgId);
  const texts = await getTexts(membersTexts);
  const canInvite = organization.role === "owner";

  return (
    <>
      <MemberList
        organizationId={orgId}
        organizationName={organization.name}
        members={members}
        canInvite={canInvite}
      />
      {canInvite && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>{texts.pending}</h2>
            </CardTitle>
            <CardDescription>{texts.pendingDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <InvitationList organizationId={orgId} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
