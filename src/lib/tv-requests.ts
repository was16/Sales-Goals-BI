// When an open TV mode asks the server for new numbers, and what each answer means.

/** `no_access` removes the numbers from the screen; `failed` keeps them until the next answer. */
export type AnswerStatus = "ok" | "no_access" | "failed";

/** `response` is null after a network error or a timeout. */
export function answerStatus(response: Pick<Response, "status" | "type"> | null): AnswerStatus {
  if (!response) return "failed";
  if (response.status === 200) return "ok";
  // The only redirect is to the sign-in page. Browsers hide its status.
  const isRedirect =
    response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400);
  return response.status === 404 || isRedirect ? "no_access" : "failed";
}

/** Between the start of two requests, in milliseconds. */
export const MIN_INTERVAL = 2000;

export type Requests = {
  /** When the last one started, in milliseconds. */
  startedAt: number;
  isRunning: boolean;
  /** Something changed after the last one started. */
  isWanted: boolean;
};

export const NO_REQUESTS: Requests = { startedAt: -Infinity, isRunning: false, isWanted: false };

export const want = (requests: Requests): Requests => ({ ...requests, isWanted: true });

export const start = (now: number): Requests => ({
  startedAt: now,
  isRunning: true,
  isWanted: false,
});

export const finish = (requests: Requests): Requests => ({ ...requests, isRunning: false });

/** How long to wait for the next request, or null when none can or needs to start. */
export function nextDelay({ startedAt, isRunning, isWanted }: Requests, now: number) {
  if (isRunning || !isWanted) return null;
  return Math.max(0, startedAt + MIN_INTERVAL - now);
}
