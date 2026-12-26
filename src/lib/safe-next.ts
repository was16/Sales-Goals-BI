const BASE = "http://internal.invalid";

/** Returns `value` only if it is a path inside this app; otherwise "/". Prevents open redirects. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.includes("\\")) return "/";
  try {
    // The URL parser sees what a browser sees, e.g. it drops tabs hidden inside "/<tab>/host".
    const url = new URL(value, BASE);
    return url.origin === BASE && !url.pathname.startsWith("//") ? value : "/";
  } catch {
    return "/";
  }
}

/** Builds a link to an auth page that returns to `next` afterwards. */
export function withNext(path: string, next: string): string {
  return next === "/" ? path : `${path}?${new URLSearchParams({ next })}`;
}
