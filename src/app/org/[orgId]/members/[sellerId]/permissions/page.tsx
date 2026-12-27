import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSellerPermissions } from "@/server/permissions/service";
import { PermissionsForm } from "./permissions-form";

export const metadata: Metadata = { title: "Permissions" };

export default async function PermissionsPage({
  params,
}: PageProps<"/org/[orgId]/members/[sellerId]/permissions">) {
  const { orgId, sellerId } = await params;
  const { name, permissions } = await getSellerPermissions(orgId, sellerId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="wrap-anywhere">
          <h1>Permissions of {name}</h1>
        </CardTitle>
        <CardDescription>Sellers can always see their own sales and returns.</CardDescription>
      </CardHeader>
      <CardContent>
        <PermissionsForm organizationId={orgId} sellerId={sellerId} granted={permissions} />
      </CardContent>
    </Card>
  );
}
