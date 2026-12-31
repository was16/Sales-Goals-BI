"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CenteredCard } from "@/components/centered-card";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/day";
import type { Tv } from "@/server/tv/schema";
import { Celebrations } from "./celebration";
import { Company } from "./company";
import { FullScreenButton, MemberControls, type Member } from "./controls";
import { Ranking } from "./ranking";
import { useTvData, type SupabaseAddress, type TvAnswer } from "./use-tv-data";

/** Asks the browser to keep the screen on, while the page is visible. */
function useScreenOn() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let isOpen = true;

    async function keepOn() {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const newLock = await navigator.wakeLock.request("screen");
        if (isOpen) lock = newLock;
        else await newLock.release();
      } catch {
        // The browser can refuse, for example with a low battery.
      }
    }

    void keepOn();
    // The browser turns it off when the page is hidden.
    document.addEventListener("visibilitychange", keepOn);
    return () => {
      isOpen = false;
      document.removeEventListener("visibilitychange", keepOn);
      void lock?.release();
    };
  }, []);
}

/** TV mode, for the secret link and, with `member`, for someone signed in. */
export function TvScreen({
  first,
  dataUrl,
  supabase,
  member,
}: {
  first: TvAnswer;
  dataUrl: string;
  supabase: SupabaseAddress;
  member?: Member;
}) {
  const { status, data } = useTvData(first, dataUrl, supabase);
  useScreenOn();

  return (
    <>
      {data ? (
        <Numbers tv={data} isReconnecting={status === "failed"} member={member} />
      ) : (
        <NoNumbers isReconnecting={status === "failed"} isMember={member !== undefined} />
      )}
      <Celebrations data={data} />
    </>
  );
}

function NoNumbers({ isReconnecting, isMember }: { isReconnecting: boolean; isMember: boolean }) {
  if (isReconnecting) {
    return <CenteredCard showBrand={false} title="TV mode" description="Reconnecting" />;
  }
  if (!isMember) {
    return (
      <CenteredCard
        showBrand={false}
        title="TV mode"
        description="This TV link does not work anymore. Ask an owner or manager for a new one."
      />
    );
  }
  return (
    <CenteredCard
      showBrand={false}
      title="TV mode"
      description="You no longer have access to this page."
    >
      <Button asChild>
        <Link href="/">Go to the home page</Link>
      </Button>
    </CenteredCard>
  );
}

function Numbers({
  tv,
  isReconnecting,
  member,
}: {
  tv: Tv;
  isReconnecting: boolean;
  member?: Member;
}) {
  const hasBoth = tv.company !== null && tv.ranking !== null;

  return (
    // On large screens, everything fits the height of the screen and the text grows with it.
    <main className="flex flex-1 flex-col gap-[1em] p-[1em] lg:h-dvh lg:flex-none lg:overflow-hidden lg:text-[length:clamp(0.75rem,min(2.1vh,1.3vw),3rem)]">
      <header className="flex flex-wrap items-center justify-between gap-x-[1em] gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-[0.75em] lg:flex-nowrap">
          <h1 className="min-w-0 text-[1.5em] leading-tight wrap-anywhere lg:truncate">
            {tv.organization}
          </h1>
          <p className="shrink-0 text-muted-foreground">{formatDay(tv.day)}</p>
          <p role="status" className="shrink-0 font-medium empty:hidden">
            {isReconnecting && "Reconnecting"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {member && <MemberControls {...member} />}
          <FullScreenButton />
        </div>
      </header>
      <div
        className={`grid gap-[1em] lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] ${hasBoth ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : ""}`}
      >
        {tv.company && <Company numbers={tv.company} tv={tv} />}
        {tv.ranking && <Ranking sellers={tv.ranking} tv={tv} />}
      </div>
    </main>
  );
}
