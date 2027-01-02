import { z } from "zod";
import { ALL_PERMISSIONS, ENDED_PERMISSIONS } from "@/lib/permissions";
import { currencySchema } from "@/server/organizations/schema";

/** The only list of the actions of each subject. */
export const ACTIONS_BY_SUBJECT = {
  sales: ["sale.recorded", "sale.canceled", "return.recorded", "return.canceled"],
  products: ["product.created", "product.updated", "product.archived", "product.restored"],
  goals: ["goal.created", "goal.updated", "goal.removed"],
  permissions: ["permissions.changed"],
  members: ["member.name_changed"],
  settings: [
    "organization.details_changed",
    "organization.currency_changed",
    "organization.time_zone_changed",
    "organization.work_week_changed",
    "calendar_date.added",
    "calendar_date.removed",
  ],
  integrations: ["token.created", "token.revoked"],
  tv: ["tv.settings_changed", "tv.link_created", "tv.link_ended"],
  // What was refused, of any subject.
  attempts: ["access.refused", "tv.amounts_refused"],
} as const;

export type Subject = keyof typeof ACTIONS_BY_SUBJECT;
export type Action = (typeof ACTIONS_BY_SUBJECT)[Subject][number];

const SUBJECTS = Object.keys(ACTIONS_BY_SUBJECT) as Subject[];

// What the page can be asked for, from an address that anyone can edit. Anything invalid is null.
export const subjectSchema = z.enum(SUBJECTS).nullable().catch(null);
export const beforeSchema = z.uuid().nullable().catch(null);

// The payloads, as the database writes them. The database gives the name of the seller.

const amountSchema = z.number();
const daySchema = z.iso.date();
const change = <Value extends z.ZodType>(value: Value) => z.object({ old: value, new: value });

/** What was sold, or what came back. Entries from before the app had products do not have it. */
const itemsSchema = z.array(z.object({ name: z.string() })).optional();

const saleSchema = z.object({
  number: z.number(),
  seller_id: z.string(),
  day: daySchema,
  currency: currencySchema,
  amount: amountSchema,
});

const returnSchema = saleSchema.omit({ number: true }).extend({ sale_number: z.number() });

const productSchema = z.object({ name: z.string(), code: z.string(), price: amountSchema });

const goalSchema = z.object({
  period: daySchema,
  /** Null for the company. */
  seller_id: z.string().nullable(),
  currency: currencySchema,
});

const calendarDateSchema = z.object({
  day: daySchema,
  name: z.string(),
  kind: z.enum(["day_off", "work_day"]),
  repeats: z.boolean(),
});

const tokenSchema = z.object({ label: z.string() });

const tvSettingsSchema = z.object({
  show_ranking: z.boolean(),
  show_company: z.boolean(),
  show_amounts: z.boolean(),
  ranking_order: z.enum(["goal", "net", "sales"]),
});

/** Only the details that changed. Null for one that was or became empty. */
const companyDetailsSchema = z
  .object({
    name: z.string().nullable(),
    legal_name: z.string().nullable(),
    tax_id: z.string().nullable(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    website: z.string().nullable(),
  })
  .partial();

const permissionSchema = z.enum([
  ...ALL_PERMISSIONS,
  // Entries from before they ended.
  ...ENDED_PERMISSIONS,
]);

export const PAYLOADS = {
  // Only the webhook sends an external_id.
  "sale.recorded": saleSchema.extend({
    external_id: z.string().optional(),
    items: itemsSchema,
  }),
  "sale.canceled": saleSchema,
  "return.recorded": returnSchema.extend({ items: itemsSchema, fee: amountSchema.optional() }),
  "return.canceled": returnSchema,
  "product.created": productSchema.extend({ currency: currencySchema }),
  "product.updated": change(productSchema).extend({ currency: currencySchema }),
  "product.archived": productSchema.omit({ price: true }),
  "product.restored": productSchema.omit({ price: true }),
  "goal.created": goalSchema.extend({ old_amount: z.null(), new_amount: amountSchema }),
  "goal.updated": goalSchema.extend({ old_amount: amountSchema, new_amount: amountSchema }),
  "goal.removed": goalSchema.extend({ old_amount: amountSchema, new_amount: z.null() }),
  "permissions.changed": change(z.array(permissionSchema)),
  "member.name_changed": change(z.string()),
  "organization.details_changed": change(companyDetailsSchema),
  "organization.currency_changed": change(currencySchema),
  "organization.time_zone_changed": change(z.string()),
  "organization.work_week_changed": change(z.array(z.int().min(1).max(7))),
  "calendar_date.added": calendarDateSchema,
  "calendar_date.removed": calendarDateSchema,
  "token.created": tokenSchema,
  "token.revoked": tokenSchema,
  "tv.settings_changed": change(tvSettingsSchema),
  "tv.link_created": z.object({ replaced: z.boolean() }),
  "tv.link_ended": z.object({}),
  /** The target is a function, or a table with what was tried straight in it. */
  "access.refused": z.object({
    target: z.string(),
    operation: z.enum(["insert", "update", "delete"]).optional(),
  }),
  "tv.amounts_refused": z.object({}),
} satisfies Record<Action, z.ZodType>;

export type Payloads = { [Name in Action]: z.infer<(typeof PAYLOADS)[Name]> };
