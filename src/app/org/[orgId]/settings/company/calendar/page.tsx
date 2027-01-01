import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCalendar } from "@/server/calendar/service";
import { DatesSection, WorkWeekForm } from "./calendar-forms";

export const metadata: Metadata = { title: "Working calendar" };

export default async function CalendarPage({
  params,
}: PageProps<"/org/[orgId]/settings/company/calendar">) {
  const { orgId } = await params;
  const { weekdays, dates } = await getCalendar(orgId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Working calendar</h2>
        </CardTitle>
        <CardDescription>
          Working days share the monthly goal. Changes apply from today on; past days keep their
          goals.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <WorkWeekForm organizationId={orgId} weekdays={weekdays} />
        <DatesSection organizationId={orgId} dates={dates} />
      </CardContent>
    </Card>
  );
}
