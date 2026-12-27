import { redirect } from "next/navigation";
import { organizationHome } from "@/lib/paths";
import { listMyOrganizations } from "@/server/organizations/service";

export default async function HomePage() {
  const [oldest] = await listMyOrganizations();
  redirect(oldest ? organizationHome(oldest.id) : "/onboarding");
}
