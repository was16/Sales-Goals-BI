import { TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** src/app/icon.svg has the same drawing. */
export function Brand({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5 font-heading text-lg font-medium text-heading", className)}>
      <span className="grid size-6.5 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
        <TrendingUp aria-hidden className="size-4" />
      </span>
      Sales Goals BI
    </div>
  );
}
