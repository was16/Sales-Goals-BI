import { z } from "zod";
import { say } from "@/lib/say";
import { currencySchema, organizationIdSchema } from "@/server/organizations/schema";

export const PARTS_MESSAGE = say("Show the ranking, the company, or both.");

/** Must match the tv_order type in the database. */
const orderSchema = z.enum(["goal", "net", "sales"], say("Choose an order."));
export type TvOrder = z.infer<typeof orderSchema>;

// Browsers only send the checkboxes that are marked.
const checkbox = z
  .literal("on")
  .optional()
  .transform((mark) => mark === "on");

export const tvSettingsFormSchema = z
  .object({
    organizationId: organizationIdSchema,
    showRanking: checkbox,
    showCompany: checkbox,
    showAmounts: checkbox,
    order: orderSchema,
  })
  .refine(({ showRanking, showCompany }) => showRanking || showCompany, {
    path: ["parts"],
    error: PARTS_MESSAGE,
  });

export const tvLinkFormSchema = z.object({ organizationId: organizationIdSchema });

/** What createToken makes: 256 bits in base64url. */
export const tokenSchema = z.string().regex(/^[\w-]{43}$/);

/** What a member chooses, in the address of the page. Anything invalid is the default. */
export const viewSchema = z.object({
  order: orderSchema.catch("goal"),
  amounts: z
    .literal("1")
    .transform(() => true)
    .catch(false),
});
export type TvView = z.infer<typeof viewSchema>;

const goalSchema = z.object({
  /** With two decimals, never rounded up. */
  percent: z.number(),
  reached: z.boolean(),
});

const numbersSchema = z.object({
  /** Without the sales returned in full. */
  sale_count: z.number(),
  /** Null without a goal. */
  month: goalSchema.nullable(),
  /** Null when there is no goal for today. */
  day: goalSchema.nullable(),
  /** Missing when the amounts are hidden. */
  amounts: z
    .object({
      net: z.number(),
      goal: z.number().nullable(),
      day_net: z.number(),
      day_goal: z.number().nullable(),
    })
    .optional(),
});
export type TvNumbers = z.infer<typeof numbersSchema>;

/** What the tv function returns. A part is null when it is off, or when the user cannot see it. */
export const tvSchema = z.object({
  organization: z.string(),
  /** The name of the Realtime channel that announces changes. */
  channel: z.uuid(),
  ranking_order: orderSchema,
  amounts: z.boolean(),
  /** Null without amounts. */
  currency: currencySchema.nullable(),
  day: z.iso.date(),
  is_working_day: z.boolean(),
  company: numbersSchema.nullable(),
  ranking: z
    .array(
      numbersSchema.extend({
        /** Tells apart sellers with the same name. */
        key: z.string(),
        name: z.string(),
        /** Null for a seller without a goal, in the order by goal. */
        position: z.number().nullable(),
        /** If the result in the chosen order is, which decides who is on the podium. */
        above_zero: z.boolean(),
      }),
    )
    .nullable(),
});
export type Tv = z.infer<typeof tvSchema>;

/** What the tv_by_link function returns. */
export const tvByLinkSchema = z.discriminatedUnion("status", [
  tvSchema.extend({ status: z.literal("ok") }),
  z.object({ status: z.enum(["unknown", "refused"]) }),
]);
