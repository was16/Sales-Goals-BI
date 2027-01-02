import { getTexts } from "@/server/language";
import { requireManager } from "@/server/organizations/service";
import { settingsTexts } from "@/texts/settings";
import { SettingsTabs } from "./tabs";

/** Only presents: Next.js does not run it again between tabs, so each page checks the access. */
export default async function SettingsLayout({
  children,
  params,
}: LayoutProps<"/org/[orgId]/settings">) {
  const { orgId } = await params;
  await requireManager(orgId);
  const texts = await getTexts(settingsTexts);

  return (
    <div data-medium className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-3">
        <h1 className="text-xl font-medium">{texts.title}</h1>
        <SettingsTabs organizationId={orgId} />
      </div>
      {children}
    </div>
  );
}
