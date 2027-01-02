"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { useFormat, useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { shiftMonth } from "@/lib/month";
import {
  chosenPeriod,
  FIRST_DAY,
  isDay,
  lastOfMonth,
  PERIOD_OPTIONS,
  periodDays,
  periodQuery,
  periodText,
  shiftDay,
  type Period,
} from "@/lib/period";
import { cn } from "@/lib/utils";
import { commonTexts } from "@/texts/common";
import { periodTexts } from "@/texts/period";

const ARROWS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

const monthOf = (day: string) => day.slice(0, "YYYY-MM".length);

function daysOf(month: string) {
  const count = Number(lastOfMonth(month).slice(-2));
  return Array.from({ length: count }, (_, index) => shiftDay(`${month}-01`, index));
}

/** From 1, for Monday, to 7. */
const columnOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/** A button with the period, which opens a panel. The form only searches with its own button. */
export function PeriodField({
  period,
  today,
}: {
  /** What the address says. */
  period: Period;
  /** In the time zone of the organization, so not the one of this browser. */
  today: string;
}) {
  const texts = useTexts(periodTexts);
  const format = useFormat();
  const [chosen, setChosen] = useState(period);
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();

  function choose(next: Period) {
    setChosen(next);
    setIsOpen(false);
  }

  return (
    <div className="grid gap-2">
      <Label id={`${id}-label`} htmlFor={id}>
        {texts.period}
      </Label>
      {Object.entries(periodQuery(chosen)).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-labelledby={`${id}-label ${id}`}
            className="w-full justify-start font-normal"
          >
            <CalendarDays aria-hidden />
            <span className="truncate">{periodText(chosen, texts, format)}</span>
          </Button>
        </PopoverTrigger>
        {/* Starts again each time it opens, from the chosen period. */}
        <PopoverContent aria-label={texts.period} className="w-max p-4">
          <PeriodPanel
            period={chosen}
            today={today}
            onChoose={choose}
            onCancel={() => setIsOpen(false)}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function PeriodPanel({
  period,
  today,
  onChoose,
  onCancel,
}: {
  period: Period;
  today: string;
  onChoose: (period: Period) => void;
  onCancel: () => void;
}) {
  const texts = useTexts(periodTexts);
  const common = useTexts(commonTexts);
  // What the two fields have. Empty for all time.
  const [from, setFrom] = useState(period.from ?? "");
  const [to, setTo] = useState(period.to ?? "");
  const [hasError, setHasError] = useState(false);
  const [month, setMonth] = useState(monthOf(period.to ?? today));
  const fromField = useRef<HTMLInputElement>(null);
  const toField = useRef<HTMLInputElement>(null);
  const errorId = useId();

  function change(nextFrom: string, nextTo: string) {
    setFrom(nextFrom);
    setTo(nextTo);
    setHasError(false);
  }

  /** The month follows a day that is typed. */
  function show(day: string) {
    if (isDay(day) && day <= today) setMonth(monthOf(day));
  }

  /** The first click starts, the second ends, and a third starts again. */
  function pick(day: string) {
    if (from !== "" && to === "") change(from, day);
    else change(day, "");
  }

  function apply() {
    // An incomplete date has the value of an empty one.
    const isIncomplete = [fromField, toField].some((field) => field.current?.validity.badInput);
    const chosen = isIncomplete ? null : chosenPeriod(from, to, today);
    if (chosen) return onChoose(chosen);
    setHasError(true);
    fromField.current?.focus();
  }

  const field: ComponentProps<typeof Input> = {
    type: "date",
    min: FIRST_DAY,
    max: today,
    "aria-invalid": hasError,
    "aria-describedby": hasError ? errorId : undefined,
    onKeyDown(event) {
      if (event.key !== "Enter") return;
      event.preventDefault();
      apply();
    },
  };

  return (
    <div className="grid gap-4 sm:grid-cols-[auto_auto]">
      <div
        role="group"
        aria-label={texts.readyPeriods}
        className="grid grid-cols-2 content-start gap-1 sm:grid-cols-1 sm:border-r sm:pr-4"
      >
        {PERIOD_OPTIONS.map((value) => {
          const isChosen = period.option === value;
          return (
            <Button
              key={value}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={isChosen}
              className={cn(
                "justify-start",
                isChosen && "bg-tint text-link ring-1 ring-tint-border ring-inset",
              )}
              onClick={() => onChoose({ option: value, ...periodDays(value, today) })}
            >
              {texts.options[value]}
            </Button>
          );
        })}
      </div>
      <div className="grid content-start gap-3 sm:w-72">
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`${errorId}-from`}>{texts.from}</Label>
            <Input
              {...field}
              ref={fromField}
              id={`${errorId}-from`}
              value={from}
              onChange={(event) => {
                change(event.target.value, to);
                show(event.target.value);
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${errorId}-to`}>{texts.to}</Label>
            <Input
              {...field}
              ref={toField}
              id={`${errorId}-to`}
              value={to}
              onChange={(event) => {
                change(from, event.target.value);
                show(event.target.value);
              }}
            />
          </div>
        </div>
        {hasError && (
          <p id={errorId} role="alert" className="text-destructive">
            {texts.invalid}
          </p>
        )}
        <MonthGrid
          month={month}
          onMonthChange={setMonth}
          chosen={chosenPeriod(from, to, today)}
          today={today}
          onPick={pick}
        />
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={apply}>
            {texts.apply}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            {common.cancel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function MonthGrid({
  month,
  onMonthChange,
  chosen,
  today,
  onPick,
}: {
  month: string;
  onMonthChange: (month: string) => void;
  /** Null without a valid day. */
  chosen: Period | null;
  today: string;
  onPick: (day: string) => void;
}) {
  const texts = useTexts(periodTexts);
  const common = useTexts(commonTexts);
  const format = useFormat();
  const days = daysOf(month);
  /** Where the arrows are. */
  const [active, setActive] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const movesFocus = useRef(false);

  const isPressed = (day: string) =>
    chosen !== null && chosen.from !== null && day >= chosen.from && day <= chosen.to;

  // Only one day is in the tab order.
  const entry =
    days.find((day) => day === active) ??
    days.find(isPressed) ??
    days.find((day) => day === today) ??
    days[0];

  useEffect(() => {
    if (!movesFocus.current) return;
    movesFocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${active}"]`)?.focus();
  }, [active]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const by = ARROWS[event.key];
    const from = event.target instanceof HTMLElement && event.target.dataset.day;
    if (!by || !from) return;
    event.preventDefault();
    const next = shiftDay(from, by);
    if (next < FIRST_DAY || next > today) return;
    movesFocus.current = true;
    setActive(next);
    if (monthOf(next) !== month) onMonthChange(monthOf(next));
  }

  const previous = shiftMonth(month, -1);
  const next = month < monthOf(today) ? shiftMonth(month, 1) : null;
  const monthButton = (target: string | null, label: string, Icon: typeof ChevronLeft) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      // Not disabled, which would lose the focus at the last month.
      aria-disabled={target === null}
      className="aria-disabled:opacity-50"
      onClick={() => target && onMonthChange(target)}
    >
      <Icon aria-hidden />
    </Button>
  );

  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between">
        {monthButton(previous, common.previousMonth, ChevronLeft)}
        <p aria-live="polite" className="font-medium first-letter:uppercase">
          {format.month(month)}
        </p>
        {monthButton(next, common.nextMonth, ChevronRight)}
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted-foreground">
        {texts.shortWeekdays.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div
        ref={grid}
        role="group"
        aria-label={format.month(month)}
        onKeyDown={onKeyDown}
        className="grid grid-cols-7 gap-y-0.5"
      >
        {days.map((day) => (
          <button
            key={day}
            type="button"
            data-day={day}
            aria-label={format.longDay(day)}
            aria-pressed={isPressed(day)}
            disabled={day > today}
            tabIndex={day === entry ? 0 : -1}
            style={day === days[0] ? { gridColumnStart: columnOf(day) } : undefined}
            onClick={() => {
              setActive(day);
              onPick(day);
            }}
            className="h-8 rounded-md text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-foreground"
          >
            {Number(day.slice(-2))}
          </button>
        ))}
      </div>
    </div>
  );
}
