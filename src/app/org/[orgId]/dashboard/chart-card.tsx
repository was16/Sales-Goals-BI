"use client";

import { useState } from "react";
import { Segmented } from "@/components/segmented";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/day";
import { formatMoney, type Currency } from "@/lib/money";
import type { Day } from "@/server/dashboard/view";
import { AccumulatedChart, CHART_HEIGHT, DailyChart } from "./charts";

const VIEWS = [
  { value: "daily", label: "Daily" },
  { value: "accumulated", label: "Accumulated" },
  { value: "table", label: "Table" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** The days of the month, one way at a time. */
export function ChartCard({ days, currency }: { days: Day[]; currency: Currency }) {
  const [view, setView] = useState<View>("daily");

  return (
    <Card className="gap-3 [--card-spacing:--spacing(4)] xl:flex-[1_0_auto]">
      <CardHeader>
        <CardTitle className="self-center">
          <h2>{view === "accumulated" ? "Accumulated" : "Sales per day"}</h2>
        </CardTitle>
        <CardAction>
          <Segmented legend="What the chart shows" options={VIEWS} value={view} onChange={setView} />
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
  const amount = (value: number | null) => (value === null ? "–" : formatMoney(value, currency));
  const goalText = ({ isWorkingDay, dailyGoal }: Day) => {
    if (!isWorkingDay) return "Day off";
    return dailyGoal === 0 ? "Reached" : amount(dailyGoal);
  };

  return (
    <div className={CHART_HEIGHT}>
      <div
        role="region"
        aria-label="Numbers of each day"
        // So that the keyboard can scroll it.
        tabIndex={0}
        className="absolute inset-0 overflow-auto rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Table className="tabular-nums">
          <TableHeader>
            <TableRow>
              <TableHead>Day</TableHead>
              <TableHead className="text-right">Net amount</TableHead>
              <TableHead className="text-right">Daily goal</TableHead>
              <TableHead className="text-right">Accumulated</TableHead>
              <TableHead className="text-right">Even pace</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {days.map((day) => (
              <TableRow key={day.day}>
                <TableCell>{formatDay(day.day)}</TableCell>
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
