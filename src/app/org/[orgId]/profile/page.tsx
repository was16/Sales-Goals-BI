import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { getProfile } from "@/server/profile/service";
import { profileTexts } from "@/texts/profile";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(profileTexts)).title };
}

export default async function ProfilePage({ params }: PageProps<"/org/[orgId]/profile">) {
  const { orgId } = await params;
  const { name, email, language } = await getProfile(orgId);
  const t = await getTexts(profileTexts);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-medium">{t.title}</h1>
        <p className="text-muted-foreground">{t.description}</p>
      </div>
      <Card>
        <CardContent>
          <ProfileForm
            // What was typed for one organization would stay in the field of the next one.
            key={orgId}
            organizationId={orgId}
            name={name}
            email={email}
            language={language}
          />
        </CardContent>
      </Card>
    </div>
  );
}
