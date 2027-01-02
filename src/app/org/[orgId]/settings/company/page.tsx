import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { getCompanyDetails } from "@/server/organizations/service";
import { settingsTexts } from "@/texts/settings";
import { DetailsForm } from "./details-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(settingsTexts)).parts.details };
}

export default async function CompanyPage({ params }: PageProps<"/org/[orgId]/settings/company">) {
  const { orgId } = await params;
  const details = await getCompanyDetails(orgId);
  const texts = await getTexts(settingsTexts);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.parts.details}</h2>
        </CardTitle>
        <CardDescription>{texts.detailsDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <DetailsForm organizationId={orgId} details={details} />
      </CardContent>
    </Card>
  );
}
