"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import type { TvOrder, TvView } from "@/server/tv/schema";

export const TV_ORDERS: { value: TvOrder; label: string }[] = [
  { value: "goal", label: "% of goal" },
  { value: "net", label: "Net amount" },
  { value: "sales", label: "Number of sales" },
];

/** What a member sees, and where. */
export type Member = { organizationId: string; view: TvView };

/** The address of a view, without the parameters that have the default value. */
function viewUrl(organizationId: string, { order, amounts }: TvView) {
  const query = new URLSearchParams({
    ...(order !== "goal" && { order }),
    ...(amounts && { amounts: "1" }),
  }).toString();
  return query ? `/tv/${organizationId}?${query}` : `/tv/${organizationId}`;
}

export function MemberControls({ organizationId, view }: Member) {
  return (
    <>
      <nav aria-label="Order" className="flex flex-wrap gap-2">
        {TV_ORDERS.map(({ value, label }) => (
          <Button key={value} asChild size="sm" variant={value === view.order ? "default" : "outline"}>
            <Link
              href={viewUrl(organizationId, { ...view, order: value })}
              aria-current={value === view.order ? "true" : undefined}
            >
              {label}
            </Link>
          </Button>
        ))}
      </nav>
      <Button asChild size="sm" variant="outline">
        <Link href={viewUrl(organizationId, { ...view, amounts: !view.amounts })}>
          {view.amounts ? "Hide amounts" : "Show amounts"}
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link href={`/org/${organizationId}/dashboard`}>Back to the dashboard</Link>
      </Button>
    </>
  );
}

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/** Hidden in full screen, and in browsers without one. */
export function FullScreenButton() {
  const isAvailable = useSyncExternalStore(
    subscribe,
    () => Boolean(document.fullscreenEnabled) && document.fullscreenElement === null,
    () => false,
  );
  if (!isAvailable) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      // The browser can refuse, and then nothing changes.
      onClick={() => document.documentElement.requestFullscreen().catch(() => {})}
    >
      Full screen
    </Button>
  );
}
