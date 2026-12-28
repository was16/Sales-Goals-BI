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
