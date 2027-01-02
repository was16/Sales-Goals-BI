import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTexts } from "@/server/language";
import { getSettings } from "@/server/organizations/service";
import { TIME_ZONES } from "@/server/organizations/time-zones";
import { settingsTexts } from "@/texts/settings";
import { CurrencyForm, TimeZoneForm } from "./settings-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(settingsTexts)).parts.region };
}

export default async function RegionPage({
  params,
}: PageProps<"/org/[orgId]/settings/company/region">) {
  const { orgId } = await params;
  const { currency, timeZone, currencyLocked, hasProducts } = await getSettings(orgId);
  // Postgres knows some time zones that Node.js does not list.
  const timeZones = TIME_ZONES.includes(timeZone) ? TIME_ZONES : [timeZone, ...TIME_ZONES];
  const texts = await getTexts(settingsTexts);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.parts.region}</h2>
        </CardTitle>
        <CardDescription>{texts.regionDescription}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {currencyLocked ? (
          <div className="grid gap-1">
            <p className="font-medium">{texts.currency}</p>
            <p>{currency}</p>
            <p className="text-muted-foreground">{texts.currencyLocked}</p>
          </div>
        ) : (
          <CurrencyForm organizationId={orgId} currency={currency} hasProducts={hasProducts} />
        )}
        <TimeZoneForm organizationId={orgId} timeZone={timeZone} timeZones={timeZones} />
      </CardContent>
    </Card>
  );
}
