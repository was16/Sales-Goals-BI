import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCalendar } from "@/server/calendar/service";
import { getTexts } from "@/server/language";
import { calendarTexts } from "@/texts/calendar";
import { DatesSection, WorkWeekForm } from "./calendar-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(calendarTexts)).title };
}

export default async function CalendarPage({
  params,
}: PageProps<"/org/[orgId]/settings/company/calendar">) {
  const { orgId } = await params;
  const { weekdays, dates } = await getCalendar(orgId);
  const texts = await getTexts(calendarTexts);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.title}</h2>
        </CardTitle>
        <CardDescription>{texts.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <WorkWeekForm organizationId={orgId} weekdays={weekdays} />
        <DatesSection organizationId={orgId} dates={dates} />
      </CardContent>
    </Card>
  );
}
