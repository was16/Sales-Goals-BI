import "server-only";

/**
 * Fills the time zone fields. Node.js leaves UTC out of its own list, and may lack zones that
 * Postgres knows, so this list never decides whether a time zone is valid.
 */
export const TIME_ZONES = [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])];
