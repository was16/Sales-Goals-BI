"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFormat, useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { openLive, type SupabaseAddress } from "@/lib/live";
import { noticeAfter, visibleNotices } from "@/lib/notices";
import { answerStatus, type AnswerStatus } from "@/lib/tv-requests";
import { cn } from "@/lib/utils";
import type { AttemptNotices, Notice } from "@/server/notices/schema";
import { noticesTexts } from "@/texts/notices";

type Answer = { status: AnswerStatus; data: AttemptNotices | null };

const TIMEOUT = 10_000;
/** "See the audit" waits for the dismissal, but not longer than this. */
const DISMISS_TIMEOUT = 5000;

async function request(): Promise<Answer> {
  try {
    const response = await fetch("/notices", {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const status = answerStatus(response);
    return { status, data: status === "ok" ? ((await response.json()) as AttemptNotices) : null };
  } catch {
    return { status: answerStatus(null), data: null };
  }
}

/** Whether it was saved. */
async function sendDismissal({ organizationId, lastAttempt }: Notice) {
  try {
    const response = await fetch("/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId, lastAttempt }),
      // Followed, a redirect to the sign-in page would look like a success.
      redirect: "manual",
      signal: AbortSignal.timeout(DISMISS_TIMEOUT),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

/** Where the page starts. Focusable, so that the keyboard goes on from there. */
function focusMain() {
  const main = document.querySelector("main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
  main.focus({ preventScroll: true });
}

export function AttemptNoticesClient({
  supabase: { url, key },
  isTv,
}: {
  supabase: SupabaseAddress;
  isTv?: boolean;
}) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const askAgain = useRef<(() => void) | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const shownIds = useRef<string[]>([]);
  /** The organization of a notice that left the page with the focus. */
  const leftWithFocus = useRef<string | null>(null);
  const shown = visibleNotices(notices, dismissed);
  const texts = useTexts(noticesTexts);

  useEffect(() => {
    const live = openLive<Answer>({
      supabase: { url, key },
      request,
      onAnswer({ status, data }) {
        if (status === "failed") return null;
        setNotices(data?.notices ?? []);
        return data && data.channels.map((channel) => `attempts:${channel}`);
      },
      topics: [],
      asksAtOnce: true,
    });
    askAgain.current = live.ask;
    return () => {
      askAgain.current = null;
      live.close();
    };
  }, [key, url]);

  // After every change. The cleanup of the card that left runs before this.
  useLayoutEffect(() => {
    const before = shownIds.current;
    const left = leftWithFocus.current;
    shownIds.current = shown.map(({ organizationId }) => organizationId);
    leftWithFocus.current = null;
    if (left === null) return;
    const next = noticeAfter(left, before, shownIds.current);
    const button = next && list.current?.querySelector<HTMLElement>(`[data-dismiss="${next}"]`);
    if (button) button.focus();
    else focusMain();
  });

  async function dismiss(notice: Notice) {
    setDismissed((ids) => [...ids, notice.lastAttempt]);
    if (await sendDismissal(notice)) {
      // An answer from before it was saved also counts the dismissed attempts.
      askAgain.current?.();
      return;
    }
    setDismissed((ids) => ids.filter((id) => id !== notice.lastAttempt));
  }

  return (
    // Always present, so that screen readers notice a new card. Each one is read by itself.
    <div
      ref={list}
      role="status"
      aria-label={texts.title}
      aria-atomic="false"
      className={cn(
        "sticky bottom-0 z-10 mt-auto flex max-h-[50dvh] w-full flex-col gap-3 self-end overflow-y-auto p-4 empty:p-0 sm:max-w-sm",
        // There, the page has the height of the screen and does not scroll.
        isTv && "lg:fixed lg:right-0",
      )}
    >
      {shown.map((notice) => (
        <NoticeCard
          key={notice.organizationId}
          notice={notice}
          onDismiss={() => dismiss(notice)}
          onLeaveWithFocus={(organizationId) => {
            leftWithFocus.current = organizationId;
          }}
        />
      ))}
    </div>
  );
}

function NoticeCard({
  notice,
  onDismiss,
  onLeaveWithFocus,
}: {
  notice: Notice;
  onDismiss: () => Promise<void>;
  /** Called when the card leaves the page with the focus inside. */
  onLeaveWithFocus: (organizationId: string) => void;
}) {
  const { organizationId, organizationName, recorded, lastDay, lastTime, author, text } = notice;
  const router = useRouter();
  const texts = useTexts(noticesTexts);
  const format = useFormat();
  const card = useRef<HTMLDivElement>(null);
  const auditUrl = `/org/${organizationId}/audit?subject=attempts&period=all`;

  const leave = useRef(onLeaveWithFocus);
  useLayoutEffect(() => {
    const element = card.current;
    const onLeave = leave.current;
    return () => {
      // Still in the page here. Right after, the browser forgets where the focus was.
      if (element?.contains(document.activeElement)) onLeave(organizationId);
    };
  }, [organizationId]);

  return (
    <div
      ref={card}
      // globals.css leaves room for it when a field gets the focus.
      data-attempt-notice
      className="grid shrink-0 gap-3 rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
    >
      {/* Atomic, so that a change of the number or of the time is read with the organization. */}
      <div aria-atomic="true" className="grid gap-1 wrap-anywhere">
        <p>{texts.attempt(<strong>{organizationName}</strong>)}</p>
        <p>
          <strong>{author}</strong> · {text}
        </p>
        <p className="text-muted-foreground">
          {texts.recorded(recorded, format.count(recorded), format.day(lastDay), lastTime)}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link
            href={auditUrl}
            // Only for a normal click, and not when it opens in a new tab.
            onNavigate={(event) => {
              event.preventDefault();
              // First the answer, so that the next page does not show the notice again.
              const clickedOn = window.location.href;
              void onDismiss().then(() => {
                // Not for someone who opened another page while waiting.
                if (window.location.href === clickedOn) router.push(auditUrl);
              });
            }}
          >
            {texts.seeAudit}
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-dismiss={organizationId}
          aria-label={texts.dismissNotice(organizationName)}
          onClick={() => void onDismiss()}
        >
          {texts.dismiss}
        </Button>
      </div>
    </div>
  );
}
