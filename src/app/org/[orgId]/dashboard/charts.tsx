"use client";

import type { ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  usePlotArea,
} from "recharts";
import { useFormat, useTexts } from "@/components/language";
import type { Currency } from "@/lib/money";
import type { Day } from "@/server/dashboard/view";
import { commonTexts } from "@/texts/common";
import { dashboardTexts } from "@/texts/dashboard";

type ChartProps = { days: Day[]; currency: Currency };

const ACCUMULATED_LINE = { stroke: "var(--chart-1)", strokeWidth: 2 };
const PACE_LINE = { stroke: "var(--muted-foreground)", strokeWidth: 1.5, strokeDasharray: "6 4" };

const GOAL_MARK = { stroke: "var(--foreground)", strokeWidth: 2 };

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

/** On wide screens, what the card has left. Its content is absolute, so that it does not make the card grow. */
export const CHART_HEIGHT = "relative h-64 xl:h-auto xl:min-h-40 xl:flex-1";

function ChartFrame({ children }: { children: ReactNode }) {
  return (
    <div className={CHART_HEIGHT}>
      <div className="absolute inset-0 text-xs [&_svg]:rounded-md [&_svg]:outline-none [&_svg:focus-visible]:ring-3 [&_svg:focus-visible]:ring-ring">
        <ResponsiveContainer>{children}</ResponsiveContainer>
      </div>
    </div>
  );
}

function ChartTooltip({ day, children }: { day: string; children: ReactNode }) {
  const format = useFormat();
  return (
    <div className="grid gap-1 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-sm">
      <p className="text-muted-foreground">{format.day(day)}</p>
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

/** A sample of a bar, as wide as the one of a line. */
function BarSample() {
  return (
    <svg aria-hidden width="24" height="12" className="shrink-0">
      <rect x="7" width="10" height="12" rx="2" fill="var(--chart-1)" />
    </svg>
  );
}

/** A short line over a day, at the height of its goal. */
function GoalMark({ x, y, dayCount }: { x: number; y: number; dayCount: number }) {
  const plotArea = usePlotArea();
  if (!plotArea) return null;
  const halfWidth = ((plotArea.width / dayCount) * 0.8) / 2;
  return <line x1={x - halfWidth} x2={x + halfWidth} y1={y} y2={y} {...GOAL_MARK} />;
}

export function DailyChart({ days, currency }: ChartProps) {
  const texts = useTexts(dashboardTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const hasGoal = days.some(({ dailyGoal }) => dailyGoal !== null);

  /** Null when there is nothing to say about the goal of the day. */
  function goalText({ isWorkingDay, dailyGoal }: Day) {
    if (!hasGoal) return null;
    if (!isWorkingDay) return texts.dayOff;
    if (dailyGoal === null) return null;
    return dailyGoal === 0 ? common.goalReached : format.money(dailyGoal, currency);
  }

  return (
    <div className="flex flex-1 flex-col gap-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <li className="flex items-center gap-2">
          <BarSample />
          {texts.netLegend}
        </li>
        {hasGoal && (
          <li className="flex items-center gap-2">
            <LineSample line={GOAL_MARK} />
            {texts.dailyGoal}
          </li>
        )}
      </ul>
      <ChartFrame>
        <ComposedChart data={days} margin={MARGIN} title={texts.dailyChart}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis {...X_AXIS} />
          <YAxis {...Y_AXIS} tickFormatter={(amount: number) => format.shortMoney(amount, currency)} />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: "var(--border)" }}
            // It also opens on a coming day off, where every value is null.
            filterNull={false}
            content={({ active, payload }) => {
              const day: Day | undefined = payload[0]?.payload;
              if (!active || !day) return null;
              const goal = goalText(day);
              if (day.net === null && goal === null) return null;
              return (
                <ChartTooltip day={day.day}>
                  {day.net !== null && (
                    <p className="flex items-center gap-2">
                      {hasGoal && <BarSample />}
                      <span className="font-medium">{format.money(day.net, currency)}</span>
                      {hasGoal && <span className="text-muted-foreground">{texts.netAmount}</span>}
                    </p>
                  )}
                  {goal !== null && (
                    <p className="flex items-center gap-2">
                      {day.dailyGoal ? (
                        <>
                          <LineSample line={GOAL_MARK} />
                          <span className="font-medium">{goal}</span>
                          <span className="text-muted-foreground">{texts.dailyGoal}</span>
                        </>
                      ) : (
                        goal
                      )}
                    </p>
                  )}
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
          {/* Only its marks are visible. */}
          <Line
            dataKey="dailyGoal"
            stroke="none"
            activeDot={false}
            isAnimationActive={false}
            dot={({ index, cx, cy, payload }) =>
              payload.dailyGoal && cx !== undefined && cy !== undefined ? (
                <GoalMark key={index} x={Number(cx)} y={Number(cy)} dayCount={days.length} />
              ) : null
            }
          />
        </ComposedChart>
      </ChartFrame>
    </div>
  );
}

export function AccumulatedChart({ days, currency }: ChartProps) {
  const texts = useTexts(dashboardTexts);
  const format = useFormat();
  const last = days.findLast(({ accumulated }) => accumulated !== null);
  const hasGoal = days.some(({ pace }) => pace !== null);

  return (
    <div className="flex flex-1 flex-col gap-2">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <li className="flex items-center gap-2">
          <LineSample line={ACCUMULATED_LINE} />
          {texts.accumulated}
        </li>
        {hasGoal && (
          <li className="flex items-center gap-2">
            <LineSample line={PACE_LINE} />
            {texts.paceLegend}
          </li>
        )}
      </ul>
      <ChartFrame>
        <LineChart data={days} margin={MARGIN} title={texts.accumulatedChart}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis {...X_AXIS} />
          <YAxis {...Y_AXIS} tickFormatter={(amount: number) => format.shortMoney(amount, currency)} />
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
                      <span className="font-medium">{format.money(day.accumulated, currency)}</span>
                      <span className="text-muted-foreground">{texts.accumulated}</span>
                    </p>
                  )}
                  {day.pace !== null && (
                    <p className="flex items-center gap-2">
                      <LineSample line={PACE_LINE} />
                      <span className="font-medium">{format.money(day.pace, currency)}</span>
                      <span className="text-muted-foreground">{texts.evenPace}</span>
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
