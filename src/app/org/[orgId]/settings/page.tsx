import { redirect } from "next/navigation";
import { requireManager } from "@/server/organizations/service";

export default async function SettingsPage({ params }: PageProps<"/org/[orgId]/settings">) {
  const { orgId } = await params;
  await requireManager(orgId);
  redirect(`/org/${orgId}/settings/company`);
}
