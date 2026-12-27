import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { canManage, listMembers, requireOrganization } from "@/server/organizations/service";
import { InvitationList } from "./invitation-list";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: PageProps<"/org/[orgId]/members">) {
  const { orgId } = await params;
  const organization = await requireOrganization(orgId);
  const members = await listMembers(orgId);
  const showPermissions = canManage(organization.role);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Members</h1>
          </CardTitle>
          <CardDescription>People with access to {organization.name}.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                {showPermissions && <TableHead>Access</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map(({ id, display_name, role }) => (
                <TableRow key={id}>
                  <TableCell className="whitespace-normal wrap-anywhere">{display_name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="capitalize">
                      {role}
                    </Badge>
                  </TableCell>
                  {showPermissions && (
                    <TableCell>
                      {role === "seller" && (
                        <Link
                          href={`/org/${orgId}/members/${id}/permissions`}
                          aria-label={`Permissions of ${display_name}`}
                          className="underline underline-offset-4"
                        >
                          Permissions
                        </Link>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {organization.role === "owner" && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Invitations</h2>
            </CardTitle>
            <CardDescription>
              Create a link and send it yourself. It works once, for 7 days, and only for the email you enter.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <InviteForm organizationId={orgId} />
            <InvitationList organizationId={orgId} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
