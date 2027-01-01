import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCompanyDetails } from "@/server/organizations/service";
import { DetailsForm } from "./details-form";

export const metadata: Metadata = { title: "Company details" };

export default async function CompanyPage({ params }: PageProps<"/org/[orgId]/settings/company">) {
  const { orgId } = await params;
  const details = await getCompanyDetails(orgId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Company details</h2>
        </CardTitle>
        <CardDescription>
          The name appears in the menu, in invitations and on the TV. Only owners and managers see
          the other details.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DetailsForm organizationId={orgId} details={details} />
      </CardContent>
    </Card>
  );
}
