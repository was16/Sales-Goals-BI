import type { z } from "zod";
import { formatDay } from "@/lib/day";
import { formatMoney, type Currency } from "@/lib/money";
import { formatMonth } from "@/lib/month";
import { shiftDay } from "@/lib/period";
import { ENDED_PERMISSIONS, PERMISSION_GROUPS } from "@/lib/permissions";
import { TV_ORDERS } from "@/lib/tv-orders";
import { WEEKDAYS } from "@/lib/weekdays";
import { ACTIONS_BY_SUBJECT, PAYLOADS, type Action, type Payloads, type Subject } from "./schema";

/** What audit_entries returns. The generated types do not say what can be null. */
export type EntryRow = {
  id: string;
  action: string;
  payload: unknown;
  day: string;
  time: string;
  author_kind: string;
  author_name: string | null;
  seller_name: string | null;
  token_label: string | null;
};

type Change = { label: string; before: string; after: string };
type Description = { text: string; changes?: Change[] };

export type Entry = {
  id: string;
  /** Null for an action that the app does not know. */
  subject: Subject | null;
  /** An attempt that the app refused. */
  isBlocked: boolean;
  /** In the time zone of the organization. */
  day: string;
  /** For example, "14:05". */
  time: string;
  author: string;
  text: string;
  changes: Change[];
};

const UNKNOWN_PERSON = "Unknown person";
const NONE = "None";

type AnyPermission = Payloads["permissions.changed"]["old"][number];
const permissions: readonly { value: AnyPermission; label: string }[] = [
  ...PERMISSION_GROUPS.flatMap((group) => [...group.permissions]),
  ...ENDED_PERMISSIONS,
];

const COMPANY_DETAILS = [
  ["name", "Company name"],
  ["legal_name", "Legal name"],
  ["tax_id", "Tax ID"],
  ["email", "Contact email"],
  ["phone", "Phone"],
  ["website", "Website"],
] as const;

/** The labels of the chosen options, in the order of the options. */
function labels<Value>(options: readonly { value: Value; label: string }[], chosen: readonly Value[]) {
  const names = options.filter(({ value }) => chosen.includes(value)).map(({ label }) => label);
  return names.length === 0 ? NONE : names.join(", ");
}

const onOff = (isOn: boolean) => (isOn ? "On" : "Off");
const goalText = (amount: number | null, currency: Currency) =>
  amount === null ? NONE : formatMoney(amount, currency);

/** For example, " Products: Installation; Home consultation." */
const itemsText = (items: Payloads["sale.recorded"]["items"]) =>
  items ? ` Products: ${items.map(({ name }) => name).join("; ")}.` : "";

function describeGoal(
  verb: string,
  goal: Payloads["goal.created" | "goal.updated" | "goal.removed"],
  seller: string,
): Description {
  const owner = goal.seller_id === null ? "the company" : seller;
  return {
    text: `${verb} the goal of ${owner} for ${formatMonth(goal.period.slice(0, "YYYY-MM".length))}.`,
    changes: [
      {
        label: "Goal",
        before: goalText(goal.old_amount, goal.currency),
        after: goalText(goal.new_amount, goal.currency),
      },
    ],
  };
}

function describeDate(
  verb: "Added" | "Removed",
  { name, day, kind, repeats }: Payloads["calendar_date.added"],
): Description {
  const preposition = verb === "Added" ? "to" : "from";
  const when = `${formatDay(day)}${repeats ? ", every year" : ""}`;
  const type = kind === "day_off" ? "day off" : "working day";
  return { text: `${verb} ${name} ${preposition} the calendar, on ${when}: ${type}.` };
}

const DESCRIPTIONS: {
  [Name in Action]: (payload: Payloads[Name], seller: string) => Description;
} = {
  "sale.recorded": ({ number, amount, currency, external_id, items }, seller) => {
    const text = `Recorded sale #${number} of ${seller}: ${formatMoney(amount, currency)}.${itemsText(items)}`;
    if (external_id === undefined) return { text };
    return { text: `${text} Number in the other system: ${external_id}.` };
  },
  "sale.canceled": ({ number, day, amount, currency }, seller) => ({
    text: `Canceled sale #${number} of ${seller}, from ${formatDay(day)}: ${formatMoney(amount, currency)}.`,
  }),
  "return.recorded": ({ sale_number, amount, currency, items, fee }, seller) => {
    const text = `Recorded a return of sale #${sale_number} of ${seller}: ${formatMoney(amount, currency)}.${itemsText(items)}`;
    return { text: fee ? `${text} Fee: ${formatMoney(fee, currency)}.` : text };
  },
  "return.canceled": ({ sale_number, day, amount, currency }, seller) => ({
    text: `Canceled a return of sale #${sale_number} of ${seller}, from ${formatDay(day)}: ${formatMoney(amount, currency)}.`,
  }),
  "product.created": ({ name, code, price, currency }) => ({
    text: `Created the product ${name}, code ${code}: ${formatMoney(price, currency)}.`,
  }),
  "product.updated": (payload) => {
    const { old, new: after, currency } = payload;
    return {
      text: `Changed the product ${old.name}.`,
      changes: [
        { label: "Name", before: old.name, after: after.name },
        { label: "Code", before: old.code, after: after.code },
        {
          label: "Price",
          before: formatMoney(old.price, currency),
          after: formatMoney(after.price, currency),
        },
      ].filter((change) => change.before !== change.after),
    };
  },
  "product.archived": ({ name }) => ({ text: `Archived the product ${name}.` }),
  "product.restored": ({ name }) => ({ text: `Restored the product ${name}.` }),
  "goal.created": (goal, seller) => describeGoal("Set", goal, seller),
  "goal.updated": (goal, seller) => describeGoal("Changed", goal, seller),
  "goal.removed": (goal, seller) => describeGoal("Removed", goal, seller),
  "permissions.changed": (payload, seller) => ({
    text: `Changed the permissions of ${seller}.`,
    changes: [
      {
        label: "Permissions",
        before: labels(permissions, payload.old),
        after: labels(permissions, payload.new),
      },
    ],
  }),
  "organization.details_changed": (payload) => ({
    text: "Changed the company details.",
    changes: COMPANY_DETAILS.filter(([name]) => name in payload.old || name in payload.new).map(
      ([name, label]) => ({
        label,
        before: payload.old[name] ?? NONE,
        after: payload.new[name] ?? NONE,
      }),
    ),
  }),
  "organization.currency_changed": (payload) => ({
    text: "Changed the currency.",
    changes: [{ label: "Currency", before: payload.old, after: payload.new }],
  }),
  "organization.time_zone_changed": (payload) => ({
    text: "Changed the time zone.",
    changes: [{ label: "Time zone", before: payload.old, after: payload.new }],
  }),
  "organization.work_week_changed": (payload) => ({
    text: "Changed the working days of the week.",
    changes: [
      {
        label: "Working days",
        before: labels(WEEKDAYS, payload.old),
        after: labels(WEEKDAYS, payload.new),
      },
    ],
  }),
  "calendar_date.added": (date) => describeDate("Added", date),
  "calendar_date.removed": (date) => describeDate("Removed", date),
  "token.created": ({ label }) => ({ text: `Created the webhook token ${label}.` }),
  "token.revoked": ({ label }) => ({ text: `Revoked the webhook token ${label}.` }),
  "tv.settings_changed": (payload) => {
    const read = (settings: typeof payload.old) => [
      ["Ranking", onOff(settings.show_ranking)],
      ["Company", onOff(settings.show_company)],
      ["Amounts", onOff(settings.show_amounts)],
      ["Order", labels(TV_ORDERS, [settings.ranking_order])],
    ];
    const after = read(payload.new);
    return {
      text: "Changed what the TV link shows.",
      changes: read(payload.old)
        .map(([label, before], index) => ({ label, before, after: after[index][1] }))
        .filter((change) => change.before !== change.after),
    };
  },
  "tv.link_created": ({ replaced }) => ({
    text: replaced
      ? "Created a new TV link, which replaced the previous one."
      : "Created a TV link.",
  }),
  "tv.link_ended": () => ({ text: "Turned off the TV link." }),
  "tv.amounts_refused": () => ({
    text: "Tried to see the hidden amounts with the TV link. It was blocked.",
  }),
};

const isAction = (action: string): action is Action => Object.hasOwn(PAYLOADS, action);

function subjectOf(action: string): Subject | null {
  const subjects = Object.keys(ACTIONS_BY_SUBJECT) as Subject[];
  return (
    subjects.find((subject) =>
      ACTIONS_BY_SUBJECT[subject].some((known: string) => known === action),
    ) ?? null
  );
}

/** Null if the payload does not match the action. */
function describe<Name extends Action>(action: Name, payload: unknown, seller: string) {
  const schemas: { [Key in Action]: z.ZodType<Payloads[Key]> } = PAYLOADS;
  const parsed = schemas[action].safeParse(payload);
  return parsed.success ? DESCRIPTIONS[action](parsed.data, seller) : null;
}

function toAuthor({ author_kind, author_name, token_label }: EntryRow) {
  switch (author_kind) {
    case "member":
      return author_name ?? UNKNOWN_PERSON;
    case "webhook":
      return token_label === null ? "Webhook" : `Webhook (${token_label})`;
    case "tv":
      return "TV link";
    case "outsider":
      return "Someone outside the organization";
    default:
      return UNKNOWN_PERSON;
  }
}

/** Nothing is left out: what the page cannot explain has the technical name of its action. */
export function toEntry(row: EntryRow): Entry {
  const { id, action, payload, day, time } = row;
  const description = isAction(action)
    ? describe(action, payload, row.seller_name ?? UNKNOWN_PERSON)
    : null;
  return {
    id,
    subject: subjectOf(action),
    isBlocked: action === "tv.amounts_refused",
    day,
    time,
    author: toAuthor(row),
    text: description?.text ?? action,
    changes: description?.changes ?? [],
  };
}

/** The entries under the title of their day, in the order that they came. */
export function groupByDay(entries: Entry[], today: string) {
  const days: { day: string; title: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.day === entry.day) last.entries.push(entry);
    else days.push({ day: entry.day, title: dayTitle(entry.day, today), entries: [entry] });
  }
  return days.map(({ title, entries }) => ({ title, entries }));
}

function dayTitle(day: string, today: string) {
  if (day === today) return "Today";
  return day === shiftDay(today, -1) ? "Yesterday" : formatDay(day);
}
