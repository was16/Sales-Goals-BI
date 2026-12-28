import type { Metadata } from "next";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { CenteredCard } from "@/components/centered-card";
import { SignOutButton } from "@/components/sign-out-button";
import { requireUser } from "@/server/auth/service";
import { TIME_ZONES } from "@/server/organizations/time-zones";
import { CreateOrganizationForm } from "./create-organization-form";

export const metadata: Metadata = { title: "Create an organization" };

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  return (
    <>
      <CenteredCard
        title="Create an organization"
        description="You will be its owner. If your team already has one, ask its owner for an invitation link."
      >
        <CreateOrganizationForm timeZones={TIME_ZONES} />
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span className="min-w-0 truncate">{user.email}</span>
          <SignOutButton />
        </div>
      </CenteredCard>
      <Suspense>
        <AttemptNotices />
      </Suspense>
    </>
  );
}
