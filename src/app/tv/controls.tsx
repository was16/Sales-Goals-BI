"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { TV_ORDERS } from "@/lib/tv-orders";
import type { TvView } from "@/server/tv/schema";
import { commonTexts } from "@/texts/common";
import { tvTexts } from "@/texts/tv";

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
  const texts = useTexts(tvTexts);
  const common = useTexts(commonTexts);
  return (
    <>
      <nav aria-label={common.order} className="flex flex-wrap gap-2">
        {TV_ORDERS.map((order) => (
          <Button key={order} asChild size="sm" variant={order === view.order ? "default" : "outline"}>
            <Link
              href={viewUrl(organizationId, { ...view, order })}
              aria-current={order === view.order ? "true" : undefined}
            >
              {common.orders[order]}
            </Link>
          </Button>
        ))}
      </nav>
      <Button asChild size="sm" variant="outline">
        <Link href={viewUrl(organizationId, { ...view, amounts: !view.amounts })}>
          {view.amounts ? texts.hideAmounts : texts.showAmounts}
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link href={`/org/${organizationId}/dashboard`}>{texts.backToDashboard}</Link>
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
  const texts = useTexts(tvTexts);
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
      {texts.fullScreen}
    </Button>
  );
}
