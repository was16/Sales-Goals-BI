import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCalendar } from "@/server/calendar/service";
import { getSettings } from "@/server/organizations/service";
import { TIME_ZONES } from "@/server/organizations/time-zones";
import { getTvSettings } from "@/server/tv/service";
import { AddDateForm, DateList, WorkWeekForm } from "./calendar-forms";
import { CurrencyForm, TimeZoneForm } from "./settings-forms";
import { TvLinkForms, TvSettingsForm } from "./tv-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: PageProps<"/org/[orgId]/settings">) {
  const { orgId } = await params;
  const [
    { currency, timeZone, currencyLocked, hasProducts },
    { weekdays, dates },
    { linkCreatedOn, ...tvSettings },
  ] = await Promise.all([getSettings(orgId), getCalendar(orgId), getTvSettings(orgId)]);
  // Postgres knows some time zones that Node.js does not list.
  const timeZones = TIME_ZONES.includes(timeZone) ? TIME_ZONES : [timeZone, ...TIME_ZONES];

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Settings</h1>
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

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Products and services</h2>
          </CardTitle>
          <CardDescription>What the team sells, with a price and a code for each one.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href={`/org/${orgId}/settings/products`} className="underline underline-offset-4">
            Open the list of products
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Working days</h2>
          </CardTitle>
          <CardDescription>
            Working days share the monthly goal. Changes apply from today on; past days keep their
            goals.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <WorkWeekForm organizationId={orgId} weekdays={weekdays} />
          <section className="grid gap-3">
            <h3 className="font-medium">Days off and extra working days</h3>
            <DateList organizationId={orgId} dates={dates} />
          </section>
          <AddDateForm organizationId={orgId} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>TV mode</h2>
          </CardTitle>
          <CardDescription>
            A full-screen page for the TV of the sales room, which opens it with a secret link and
            without an account.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <TvSettingsForm organizationId={orgId} {...tvSettings} />
          <section className="grid gap-3">
            <h3 className="font-medium">Link</h3>
            <TvLinkForms organizationId={orgId} createdOn={linkCreatedOn} />
          </section>
        </CardContent>
      </Card>
    </>
  );
}
