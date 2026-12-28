"use client";

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import {
  answerStatus,
  finish,
  nextDelay,
  NO_REQUESTS,
  start,
  want,
  type AnswerStatus,
} from "@/lib/tv-requests";
import type { Tv } from "@/server/tv/schema";

/** After "failed", the numbers are the ones of an earlier answer, if there was one. */
export type TvAnswer = { status: AnswerStatus; data: Tv | null };

export type SupabaseAddress = { url: string; key: string };

const EVERY_MINUTE = 60_000;
const TIMEOUT = 10_000;

async function request(dataUrl: string): Promise<TvAnswer> {
  try {
    const response = await fetch(dataUrl, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const status = answerStatus(response);
    return { status, data: status === "ok" ? ((await response.json()) as Tv) : null };
  } catch {
    return { status: answerStatus(null), data: null };
  }
}

/** The last answer. Asks for a new one when the database announces a change, and every minute. */
export function useTvData(first: TvAnswer, dataUrl: string, { url, key }: SupabaseAddress) {
  const [answer, setAnswer] = useState(first);
  const firstChannel = first.data?.channel;

  useEffect(() => {
    let isOpen = true;
    let requests = NO_REQUESTS;
    let timer: number | undefined;
    let channel: { name: string; joined: RealtimeChannel } | undefined;

    const client = createClient(url, key, {
      auth: {
        // It never has a session, also when someone is signed in on this browser.
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        // Supabase warns about clients that share a key, and each view of the page has its own.
        storageKey: `tv-${performance.now()}`,
      },
    });

    function ask() {
      requests = want(requests);
      schedule();
    }

    function schedule() {
      const delay = nextDelay(requests, performance.now());
      if (delay === null) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    }

    async function run() {
      requests = start(performance.now());
      const next = await request(dataUrl);
      if (!isOpen) return;
      requests = finish(requests);
      setAnswer((last) => (next.status === "failed" ? { ...next, data: last.data } : next));
      if (next.data) join(next.data.channel);
      schedule();
    }

    function join(name: string) {
      if (channel?.name === name) return;
      const left = channel?.joined;
      const joined = client
        .channel(`tv:${name}`)
        .on("broadcast", { event: "changed" }, ask)
        // Also after a lost connection, when announcements may have been missed.
        .subscribe((status) => {
          if (status === "SUBSCRIBED") ask();
        });
      channel = { name, joined };
      if (left) void client.removeChannel(left);
    }

    function askWhenVisible() {
      if (document.visibilityState === "visible") ask();
    }

    if (firstChannel) join(firstChannel);
    // For the turn of the day, and for when there is no connection to the channel.
    const interval = window.setInterval(ask, EVERY_MINUTE);
    document.addEventListener("visibilitychange", askWhenVisible);

    return () => {
      isOpen = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", askWhenVisible);
      void client.realtime.disconnect();
    };
  }, [dataUrl, firstChannel, key, url]);

  return answer;
}
