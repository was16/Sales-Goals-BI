"use client";

import { useEffect, useState } from "react";
import { useTexts } from "@/components/language";
import { nextCelebrations, stillVisible, type Celebration } from "@/lib/celebrations";
import type { Tv } from "@/server/tv/schema";
import { tvTexts } from "@/texts/tv";

const DURATION = 8000;

function celebrationText({ name, period }: Celebration, texts: (typeof tvTexts)["en"]) {
  if (name === null) return period === "month" ? texts.companyReachedMonth : texts.companyReachedDay;
  return period === "month" ? texts.sellerReachedMonth(name) : texts.sellerReachedDay(name);
}

/** Shows the goals reached while the page is open, one at a time. `data` is null without access. */
export function Celebrations({ data }: { data: Tv | null }) {
  const texts = useTexts(tvTexts);
  const [state, setState] = useState(() => ({
    data,
    memory: nextCelebrations(null, data).memory,
    queue: [] as Celebration[],
    shownCount: 0,
  }));

  // New numbers arrived. React renders again with the new state before it shows anything.
  if (data !== state.data) {
    const { memory, celebrations } = nextCelebrations(state.memory, data);
    const waiting = stillVisible(state.queue, data);
    setState({
      data,
      memory,
      queue: [...waiting, ...celebrations],
      // The one on the screen may have left before its time.
      shownCount: state.shownCount + (waiting.at(0) === state.queue.at(0) ? 0 : 1),
    });
  }

  const current = state.queue.at(0);
  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => {
      setState((last) => ({
        ...last,
        queue: last.queue.filter((other) => other !== current),
        shownCount: last.shownCount + 1,
      }));
    }, DURATION);
    return () => window.clearTimeout(timer);
  }, [current]);

  return (
    // Always in the page, because screen readers only announce changes inside a region they know.
    <div
      role="status"
      className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center p-4"
    >
      {current && (
        <p
          // Each one is a new element, so that two equal texts in a row are both announced.
          key={state.shownCount}
          className="max-w-full rounded-2xl bg-primary px-8 py-10 text-center text-[clamp(1.75rem,5vw,5rem)] leading-tight font-semibold wrap-anywhere text-primary-foreground shadow-2xl motion-safe:animate-in motion-safe:duration-500 motion-safe:fade-in motion-safe:zoom-in-90"
        >
          {celebrationText(current, texts)}
        </p>
      )}
    </div>
  );
}
