import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSettings } from "@/server/organizations/service";
import { TIME_ZONES } from "@/server/organizations/time-zones";
import { CurrencyForm, TimeZoneForm } from "./settings-forms";

export const metadata: Metadata = { title: "Region" };

export default async function RegionPage({
  params,
}: PageProps<"/org/[orgId]/settings/company/region">) {
  const { orgId } = await params;
  const { currency, timeZone, currencyLocked, hasProducts } = await getSettings(orgId);
  // Postgres knows some time zones that Node.js does not list.
  const timeZones = TIME_ZONES.includes(timeZone) ? TIME_ZONES : [timeZone, ...TIME_ZONES];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Region</h2>
        </CardTitle>
        <CardDescription>
          Goals and sales use this currency. The time zone decides when each month starts and ends.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {currencyLocked ? (
          <div className="grid gap-1">
            <p className="font-medium">Currency</p>
            <p>{currency}</p>
            <p className="text-muted-foreground">
              The currency cannot change once there are goals or sales.
            </p>
          </div>
        ) : (
          <CurrencyForm organizationId={orgId} currency={currency} hasProducts={hasProducts} />
        )}
        <TimeZoneForm organizationId={orgId} timeZone={timeZone} timeZones={timeZones} />
      </CardContent>
    </Card>
  );
}
