"use client";

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDay } from "@/lib/day";
import { formatMoney, formatShortMoney, type Currency } from "@/lib/money";
import type { Day } from "@/server/dashboard/view";

type ChartProps = { days: Day[]; currency: Currency };

const ACCUMULATED_LINE = { stroke: "var(--chart-1)", strokeWidth: 2 };
const PACE_LINE = { stroke: "var(--muted-foreground)", strokeWidth: 1.5, strokeDasharray: "6 4" };

const TICK = { fill: "var(--muted-foreground)", fontSize: 12 };
const X_AXIS = {
  dataKey: "day",
  tickFormatter: (day: string) => String(Number(day.slice(-2))),
  tick: TICK,
  tickLine: false,
  axisLine: { stroke: "var(--border)" },
  interval: "equidistantPreserveStart",
  minTickGap: 12,
} as const;
const Y_AXIS = { tick: TICK, tickLine: false, axisLine: false, width: "auto" } as const;
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };

/** Fixed height, so that the page does not move when the chart loads. */
function ChartFrame({ children }: { children: ReactNode }) {
  return (
    <div className="h-64 text-xs [&_svg]:rounded-md [&_svg]:outline-none [&_svg:focus-visible]:ring-3 [&_svg:focus-visible]:ring-ring/50">
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  );
}

function ChartTooltip({ day, children }: { day: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-sm">
      <p className="text-muted-foreground">{formatDay(day)}</p>
      {children}
    </div>
  );
}

/** A sample of a line, for the legend and the tooltip. */
function LineSample({ line }: { line: { stroke: string; strokeWidth: number } }) {
  return (
    <svg aria-hidden width="24" height="8" className="shrink-0">
      <line x1="0" y1="4" x2="24" y2="4" {...line} />
    </svg>
  );
}

export function DailyChart({ days, currency }: ChartProps) {
  return (
    <ChartFrame>
      <BarChart data={days} margin={MARGIN} title="Sales per day, net amount">
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis {...X_AXIS} />
        <YAxis {...Y_AXIS} tickFormatter={(amount: number) => formatShortMoney(amount, currency)} />
        <Tooltip
          isAnimationActive={false}
          cursor={{ fill: "var(--muted)" }}
          content={({ active, payload }) => {
            const day: Day | undefined = payload[0]?.payload;
            if (!active || !day || day.net === null) return null;
            return (
              <ChartTooltip day={day.day}>
                <p className="font-medium">{formatMoney(day.net, currency)}</p>
              </ChartTooltip>
            );
          }}
        />
        <Bar
          dataKey="net"
          fill="var(--chart-1)"
          maxBarSize={24}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
        <ReferenceLine y={0} stroke="var(--muted-foreground)" />
      </BarChart>
    </ChartFrame>
  );
}

export function AccumulatedChart({ days, currency }: ChartProps) {
  const last = days.findLast(({ accumulated }) => accumulated !== null);
  const hasGoal = days.some(({ pace }) => pace !== null);

  return (
    <div className="grid gap-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        <li className="flex items-center gap-2">
          <LineSample line={ACCUMULATED_LINE} />
          Accumulated
        </li>
        {hasGoal && (
          <li className="flex items-center gap-2">
            <LineSample line={PACE_LINE} />
            Even pace to the goal
          </li>
        )}
      </ul>
      <ChartFrame>
        <LineChart data={days} margin={MARGIN} title="Accumulated net amount">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis {...X_AXIS} />
          <YAxis {...Y_AXIS} tickFormatter={(amount: number) => formatShortMoney(amount, currency)} />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: "var(--border)" }}
            content={({ active, payload }) => {
              const day: Day | undefined = payload[0]?.payload;
              if (!active || !day) return null;
              return (
                <ChartTooltip day={day.day}>
                  {day.accumulated !== null && (
                    <p className="flex items-center gap-2">
                      <LineSample line={ACCUMULATED_LINE} />
                      <span className="font-medium">{formatMoney(day.accumulated, currency)}</span>
                      <span className="text-muted-foreground">Accumulated</span>
                    </p>
                  )}
                  {day.pace !== null && (
                    <p className="flex items-center gap-2">
                      <LineSample line={PACE_LINE} />
                      <span className="font-medium">{formatMoney(day.pace, currency)}</span>
                      <span className="text-muted-foreground">Even pace</span>
                    </p>
                  )}
                </ChartTooltip>
              );
            }}
          />
          {hasGoal && (
            <Line dataKey="pace" {...PACE_LINE} dot={false} activeDot={false} isAnimationActive={false} />
          )}
          <Line dataKey="accumulated" {...ACCUMULATED_LINE} dot={false} isAnimationActive={false} />
          {last && last.accumulated !== null && (
            <ReferenceDot
              x={last.day}
              y={last.accumulated}
              r={4}
              fill="var(--chart-1)"
              stroke="var(--card)"
              strokeWidth={2}
            />
          )}
        </LineChart>
      </ChartFrame>
    </div>
  );
}
