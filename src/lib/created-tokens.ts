export type CreatedToken = { label: string; token: string };

/**
 * The tokens that a dialog shows, the newest first. Only their hashes are saved, so an answer
 * without a token, such as an error, cannot take away the ones that somebody has not copied yet.
 */
export function addCreatedToken(
  shown: readonly CreatedToken[],
  created: CreatedToken | undefined,
): readonly CreatedToken[] {
  return created ? [created, ...shown] : shown;
}
