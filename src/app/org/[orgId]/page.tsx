import { redirect } from "next/navigation";
import { landingPage } from "@/lib/paths";
import { requireOrganization } from "@/server/organizations/service";

export default async function OrganizationPage({ params }: PageProps<"/org/[orgId]">) {
  const { orgId } = await params;
  const { permissions } = await requireOrganization(orgId);
  redirect(landingPage(orgId, permissions));
}
