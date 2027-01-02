import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireManager } from "@/server/organizations/service";
import { getMembers } from "@/server/permissions/service";
import { InvitationList } from "./invitation-list";
import { MemberList } from "./member-list";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: PageProps<"/org/[orgId]/settings/members">) {
  const { orgId } = await params;
  const organization = await requireManager(orgId);
  const members = await getMembers(orgId);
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
              <h2>Pending invitations</h2>
            </CardTitle>
            <CardDescription>A link works once, for 7 days, and only for its email.</CardDescription>
          </CardHeader>
          <CardContent>
            <InvitationList organizationId={orgId} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
