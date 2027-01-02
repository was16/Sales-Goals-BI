/**
 * The notices that were not dismissed on this page. The last attempt identifies a notice, so a later
 * attempt of the same organization shows it again.
 */
export function visibleNotices<Notice extends { lastAttempt: string }>(
  notices: readonly Notice[],
  /** The last attempts of the dismissed notices. */
  dismissed: readonly string[],
) {
  return notices.filter(({ lastAttempt }) => !dismissed.includes(lastAttempt));
}

/** The first notice after the one that left, among the ones that are still there, or null. */
export function noticeAfter(left: string, before: readonly string[], now: readonly string[]) {
  return before.slice(before.indexOf(left) + 1).find((id) => now.includes(id)) ?? null;
}
