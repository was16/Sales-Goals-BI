import { z } from "zod";
import { calendarSchema } from "@/server/calendar/schema";

export const orderSchema = z.enum(["net", "goal", "sales"]).catch("net");
export const directionSchema = z.enum(["desc", "asc"]).catch("desc");

const totalsSchema = z.object({
  sold: z.number(),
  returned: z.number(),
  sale_count: z.number(),
  return_count: z.number(),
  /** Sales whose last missing part was returned in the month, also when they are from an earlier one. */
  full_return_count: z.number(),
  goal: z.number().nullable(),
});

const progressSchema = totalsSchema.extend({
  /** The net of the days of the month before today. */
  net_before_today: z.number(),
});

/** What the dashboard function returns. A part is null when the user cannot see it. */
export const dashboardSchema = z.object({
  today: z.iso.date(),
  /** The first day of the month. */
  month: z.iso.date(),
  /** Null when no visible part uses it. */
  calendar: calendarSchema.nullable(),
  own: progressSchema.nullable(),
  company: progressSchema.nullable(),
  ranking: z.array(totalsSchema.extend({ name: z.string() })).nullable(),
  charts: z
    .object({
      /** The versions of the company goal, oldest first. The amount is null after a removal. */
      goals: z.array(z.object({ from: z.iso.date(), amount: z.number().nullable() })),
      days: z.array(z.object({ day: z.iso.date(), net: z.number() })),
    })
    .nullable(),
  /** The products above zero in at least one of the two numbers, without what came back. */
  products: z
    .array(z.object({ name: z.string(), sale_count: z.number(), amount: z.number() }))
    .nullable(),
});
