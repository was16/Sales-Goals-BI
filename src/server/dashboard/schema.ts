import { z } from "zod";

export const orderSchema = z.enum(["net", "goal", "sales"]).catch("net");
export const directionSchema = z.enum(["desc", "asc"]).catch("desc");

const totalsSchema = z.object({
  sold: z.number(),
  returned: z.number(),
  sale_count: z.number(),
  return_count: z.number(),
  goal: z.number().nullable(),
});

/** What the dashboard function returns. A part is null when the user cannot see it. */
export const dashboardSchema = z.object({
  today: z.iso.date(),
  /** The first day of the month. */
  month: z.iso.date(),
  own: totalsSchema.nullable(),
  company: totalsSchema.nullable(),
  ranking: z
    .array(totalsSchema.extend({ name: z.string(), full_return_count: z.number() }))
    .nullable(),
  charts: z
    .object({
      goal: z.number().nullable(),
      days: z.array(z.object({ day: z.iso.date(), net: z.number() })),
    })
    .nullable(),
});
