import { z } from "zod";

export const dismissSchema = z.object({ organizationId: z.uuid(), lastAttempt: z.uuid() });

/** The attempts of one organization that the user has not seen. */
export type Notice = {
  organizationId: string;
  organizationName: string;
  /** One for each person and action in a minute, and up to 10 for each person. */
  recorded: number;
  /** The id of the last one, up to which the notice is dismissed. */
  lastAttempt: string;
  /** In the time zone of the organization. */
  lastDay: string;
  /** For example, "14:05". */
  lastTime: string;
  /** Who made the last one, in the language of the person. */
  author: string;
  /** What the last one was, as in the audit. */
  text: string;
};

export type AttemptNotices = {
  /** The Realtime channels of every organization that the user owns or manages. */
  channels: string[];
  notices: Notice[];
};
