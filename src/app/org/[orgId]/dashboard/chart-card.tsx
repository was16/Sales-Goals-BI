"use client";

import { useState } from "react";
import { useFormat, useTexts } from "@/components/language";
import { Segmented } from "@/components/segmented";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Currency } from "@/lib/money";
import type { Day } from "@/server/dashboard/view";
import { dashboardTexts } from "@/texts/dashboard";
import { AccumulatedChart, CHART_HEIGHT, DailyChart } from "./charts";

const VIEWS = ["daily", "accumulated", "table"] as const;
type View = (typeof VIEWS)[number];

/** The days of the month, one way at a time. */
export function ChartCard({ days, currency }: { days: Day[]; currency: Currency }) {
  const texts = useTexts(dashboardTexts);
  const [view, setView] = useState<View>("daily");

  return (
    <Card className="gap-3 [--card-spacing:--spacing(4)] xl:flex-[1_0_auto]">
      <CardHeader>
        <CardTitle className="self-center">
          <h2>{view === "accumulated" ? texts.accumulated : texts.salesPerDay}</h2>
        </CardTitle>
        <CardAction>
          <Segmented
            legend={texts.whatChartShows}
            options={VIEWS.map((value) => ({ value, label: texts.views[value] }))}
            value={view}
            onChange={setView}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col xl:flex-1">
        {view === "daily" && <DailyChart days={days} currency={currency} />}
        {view === "accumulated" && <AccumulatedChart days={days} currency={currency} />}
        {view === "table" && <DaysTable days={days} currency={currency} />}
      </CardContent>
    </Card>
  );
}

/** The numbers of both charts. Scrolls inside the card. */
function DaysTable({ days, currency }: { days: Day[]; currency: Currency }) {
  const texts = useTexts(dashboardTexts);
  const format = useFormat();
  const amount = (value: number | null) => (value === null ? "–" : format.money(value, currency));
  const goalText = ({ isWorkingDay, dailyGoal }: Day) => {
    if (!isWorkingDay) return texts.dayOff;
    return dailyGoal === 0 ? texts.reached : amount(dailyGoal);
  };

  return (
    <div className={CHART_HEIGHT}>
      <div
        role="region"
        aria-label={texts.numbersOfDays}
        // So that the keyboard can scroll it.
        tabIndex={0}
        className="absolute inset-0 overflow-auto rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Table className="tabular-nums">
          <TableHeader>
            <TableRow>
              <TableHead>{texts.day}</TableHead>
              <TableHead className="text-right">{texts.netAmount}</TableHead>
              <TableHead className="text-right">{texts.dailyGoal}</TableHead>
              <TableHead className="text-right">{texts.accumulated}</TableHead>
              <TableHead className="text-right">{texts.evenPace}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {days.map((day) => (
              <TableRow key={day.day}>
                <TableCell>{format.day(day.day)}</TableCell>
                <TableCell className="text-right">{amount(day.net)}</TableCell>
                <TableCell className="text-right">{goalText(day)}</TableCell>
                <TableCell className="text-right">{amount(day.accumulated)}</TableCell>
                <TableCell className="text-right">{amount(day.pace)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
