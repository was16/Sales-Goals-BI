/** Hidden from screen readers, because the text beside it has the number. */
export function ProgressBar({ percent }: { percent: number }) {
  return (
    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-chart-1/20">
      <div
        className="h-full rounded-full bg-chart-1"
        style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
      />
    </div>
  );
}
