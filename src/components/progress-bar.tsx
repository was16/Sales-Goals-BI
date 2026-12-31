const within = (percent: number) => Math.min(Math.max(percent, 0), 100);

/** Hidden from screen readers, because the text beside it has the number. */
export function ProgressBar({
  percent,
  mark,
}: {
  percent: number;
  /** Where to draw a line over the bar, as a percentage. */
  mark?: number;
}) {
  return (
    <span aria-hidden className="relative block">
      <span className="block h-2 overflow-hidden rounded-full bg-track">
        <span
          className="block h-full rounded-full bg-chart-1"
          style={{ width: `${within(percent)}%` }}
        />
      </span>
      {mark !== undefined && (
        // The color of the card on both sides keeps the line visible over the bar.
        <span
          className="absolute -inset-y-[3px] w-1.5 -translate-x-1/2 border-x-2 border-card bg-foreground"
          style={{ left: `${within(mark)}%` }}
        />
      )}
    </span>
  );
}
