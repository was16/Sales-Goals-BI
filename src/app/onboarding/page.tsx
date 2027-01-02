import type { Metadata } from "next";
import { Suspense } from "react";
import { AttemptNotices } from "@/components/attempt-notices";
import { CenteredCard } from "@/components/centered-card";
import { LanguageProvider } from "@/components/language";
import { SignOutButton } from "@/components/sign-out-button";
import { requireUser } from "@/server/auth/service";
import { getLanguage, getTexts } from "@/server/language";
import { TIME_ZONES } from "@/server/organizations/time-zones";
import { organizationTexts } from "@/texts/organization";
import { CreateOrganizationForm } from "./create-organization-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(organizationTexts)).createTitle };
}

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  const texts = await getTexts(organizationTexts);
  return (
    <LanguageProvider language={await getLanguage()} setsPage>
      <CenteredCard title={texts.createTitle} description={texts.createDescription}>
        <CreateOrganizationForm timeZones={TIME_ZONES} />
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span className="min-w-0 truncate">{user.email}</span>
          <SignOutButton />
        </div>
      </CenteredCard>
      <Suspense>
        <AttemptNotices />
      </Suspense>
    </LanguageProvider>
  );
}
