import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { finish, nextDelay, NO_REQUESTS, start, want } from "@/lib/tv-requests";

export type SupabaseAddress = { url: string; key: string };

const EVERY_MINUTE = 60_000;

let clientCount = 0;

/** Asks again after an announcement on a topic, when the connection or the tab returns, and every minute. */
export function openLive<Answer>({
  supabase: { url, key },
  request,
  onAnswer,
  topics,
  asksAtOnce = false,
}: {
  supabase: SupabaseAddress;
  /** Must not reject. */
  request: () => Promise<Answer>;
  /** Returns the topics to hear from now on, or null to keep the current ones. */
  onAnswer: (answer: Answer) => string[] | null;
  /** Heard from the start. */
  topics: string[];
  /** Asks when it opens. Without it, the first question waits for a topic or for the minute. */
  asksAtOnce?: boolean;
}): { ask: () => void; close: () => void } {
  let isOpen = true;
  let requests = NO_REQUESTS;
  let timer: number | undefined;
  const channels = new Map<string, RealtimeChannel>();

  const client = createClient(url, key, {
    auth: {
      // It never has a session, also when someone is signed in on this browser.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      // Supabase warns about clients that share a key. Not a random id, which needs HTTPS.
      storageKey: `live-${++clientCount}`,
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
    const answer = await request();
    if (!isOpen) return;
    requests = finish(requests);
    const nextTopics = onAnswer(answer);
    if (nextTopics) listen(nextTopics);
    schedule();
  }

  function listen(nextTopics: string[]) {
    const left = [...channels].filter(([topic]) => !nextTopics.includes(topic));
    for (const topic of nextTopics) {
      if (!channels.has(topic)) channels.set(topic, join(topic));
    }
    for (const [topic, channel] of left) {
      channels.delete(topic);
      void client.removeChannel(channel);
    }
  }

  function join(topic: string) {
    return (
      client
        .channel(topic)
        .on("broadcast", { event: "changed" }, ask)
        // Also after a lost connection, when announcements may have been missed.
        .subscribe((status) => {
          if (status === "SUBSCRIBED") ask();
        })
    );
  }

  function askWhenVisible() {
    if (document.visibilityState === "visible") ask();
  }

  listen(topics);
  // For the turn of the day, and for when there is no connection to a channel.
  const interval = window.setInterval(ask, EVERY_MINUTE);
  document.addEventListener("visibilitychange", askWhenVisible);
  if (asksAtOnce) ask();

  return {
    ask,
    close() {
      isOpen = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", askWhenVisible);
      void client.realtime.disconnect();
    },
  };
}
