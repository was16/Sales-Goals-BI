"use client";

import { useEffect, useState } from "react";
import { openLive, type SupabaseAddress } from "@/lib/live";
import { answerStatus, type AnswerStatus } from "@/lib/tv-requests";
import type { Tv } from "@/server/tv/schema";

export type { SupabaseAddress };

/** After "failed", the numbers are the ones of an earlier answer, if there was one. */
export type TvAnswer = { status: AnswerStatus; data: Tv | null };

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

  useEffect(
    () =>
      openLive<TvAnswer>({
        supabase: { url, key },
        request: () => request(dataUrl),
        onAnswer(next) {
          setAnswer((last) => (next.status === "failed" ? { ...next, data: last.data } : next));
          return next.data && [`tv:${next.data.channel}`];
        },
        topics: firstChannel ? [`tv:${firstChannel}`] : [],
      }).close,
    [dataUrl, firstChannel, key, url],
  );

  return answer;
}
