import { z } from "zod";

export const dismissSchema = z.object({ organizationId: z.uuid(), lastAttempt: z.uuid() });

/** The attempts of one organization that the user has not seen. */
export type Notice = {
  organizationId: string;
  organizationName: string;
  /** At most one attempt a minute is recorded. */
  recorded: number;
  /** The id of the last one, up to which the notice is dismissed. */
  lastAttempt: string;
  /** In the time zone of the organization. */
  lastDay: string;
  /** For example, "14:05". */
  lastTime: string;
};

export type AttemptNotices = {
  /** The Realtime channels of every organization that the user owns or manages. */
  channels: string[];
  notices: Notice[];
};
