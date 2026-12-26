import { redirect } from "next/navigation";
import { listMyOrganizations } from "@/server/organizations/service";

export default async function HomePage() {
  const [oldest] = await listMyOrganizations();
  redirect(oldest ? `/org/${oldest.id}/members` : "/onboarding");
}
