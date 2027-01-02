import type { z } from "zod";
import { createFormat, type Format } from "@/lib/format";
import type { Language } from "@/lib/language";
import { shiftDay } from "@/lib/period";
import { ALL_PERMISSIONS, ENDED_PERMISSIONS } from "@/lib/permissions";
import { WEEKDAYS } from "@/lib/weekdays";
import { auditTexts } from "@/texts/audit";
import { calendarTexts } from "@/texts/calendar";
import { commonTexts } from "@/texts/common";
import { permissionsTexts } from "@/texts/permissions";
import { settingsTexts } from "@/texts/settings";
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

/** What the sentences need, in the language of the person. */
type Context = {
  texts: (typeof auditTexts)[Language];
  format: Format;
  language: Language;
  seller: string;
};

const COMPANY_DETAILS = [
  ["name", "name"],
  ["legal_name", "legalName"],
  ["tax_id", "taxId"],
  ["email", "email"],
  ["phone", "phone"],
  ["website", "website"],
] as const;

/** The labels of the chosen options, in the order of the options. */
function labels<Value extends PropertyKey>(
  options: readonly Value[],
  chosen: readonly Value[],
  names: Record<Value, string>,
  none: string,
) {
  const chosenNames = options.filter((value) => chosen.includes(value)).map((value) => names[value]);
  return chosenNames.length === 0 ? none : chosenNames.join(", ");
}

const isDifferent = ({ before, after }: Change) => before !== after;

/** For example, "Installation; Home consultation". */
const itemsText = (items: Payloads["sale.recorded"]["items"]) =>
  items?.map(({ name }) => name).join("; ");

function describeGoal(
  action: "goal.created" | "goal.updated" | "goal.removed",
  goal: Payloads["goal.created" | "goal.updated" | "goal.removed"],
  { texts, format, seller }: Context,
): Description {
  const goalText = (amount: number | null) =>
    amount === null ? texts.noGoal : format.money(amount, goal.currency);
  return {
    text: texts.sentences[action]({
      seller: goal.seller_id === null ? null : seller,
      month: format.month(goal.period.slice(0, "YYYY-MM".length)),
    }),
    changes: [
      {
        label: texts.changes.goal,
        before: goalText(goal.old_amount),
        after: goalText(goal.new_amount),
      },
    ],
  };
}

const DESCRIPTIONS: {
  [Name in Action]: (payload: Payloads[Name], context: Context) => Description;
} = {
  "sale.recorded": (sale, { texts, format, seller }) => ({
    text: texts.sentences["sale.recorded"]({
      number: String(sale.number),
      seller,
      amount: format.money(sale.amount, sale.currency),
      items: itemsText(sale.items),
      externalId: sale.external_id,
    }),
  }),
  "sale.canceled": (sale, { texts, format, seller }) => ({
    text: texts.sentences["sale.canceled"]({
      number: String(sale.number),
      seller,
      day: format.day(sale.day),
      amount: format.money(sale.amount, sale.currency),
    }),
  }),
  "return.recorded": (saleReturn, { texts, format, seller }) => ({
    text: texts.sentences["return.recorded"]({
      number: String(saleReturn.sale_number),
      seller,
      amount: format.money(saleReturn.amount, saleReturn.currency),
      items: itemsText(saleReturn.items),
      fee: saleReturn.fee ? format.money(saleReturn.fee, saleReturn.currency) : undefined,
    }),
  }),
  "return.canceled": (saleReturn, { texts, format, seller }) => ({
    text: texts.sentences["return.canceled"]({
      number: String(saleReturn.sale_number),
      seller,
      day: format.day(saleReturn.day),
      amount: format.money(saleReturn.amount, saleReturn.currency),
    }),
  }),
  "product.created": ({ name, code, price, currency }, { texts, format }) => ({
    text: texts.sentences["product.created"]({ name, code, price: format.money(price, currency) }),
  }),
  "product.updated": ({ old, new: after, currency }, { texts, format }) => {
    const price = (amount: number) => format.money(amount, currency);
    return {
      text: texts.sentences["product.updated"](old),
      changes: [
        { label: texts.changes.name, before: old.name, after: after.name },
        { label: texts.changes.code, before: old.code, after: after.code },
        { label: texts.changes.price, before: price(old.price), after: price(after.price) },
      ].filter(isDifferent),
    };
  },
  "product.archived": (product, { texts }) => ({
    text: texts.sentences["product.archived"](product),
  }),
  "product.restored": (product, { texts }) => ({
    text: texts.sentences["product.restored"](product),
  }),
  "goal.created": (goal, context) => describeGoal("goal.created", goal, context),
  "goal.updated": (goal, context) => describeGoal("goal.updated", goal, context),
  "goal.removed": (goal, context) => describeGoal("goal.removed", goal, context),
  "permissions.changed": (payload, { texts, language, seller }) => {
    const names = { ...permissionsTexts[language].labels, ...texts.endedPermissions };
    const read = (chosen: typeof payload.old) =>
      labels([...ALL_PERMISSIONS, ...ENDED_PERMISSIONS], chosen, names, texts.noPermissions);
    return {
      text: texts.sentences["permissions.changed"]({ seller }),
      changes: [
        { label: texts.changes.permissions, before: read(payload.old), after: read(payload.new) },
      ],
    };
  },
  "member.name_changed": (payload, { texts }) => ({
    text: texts.sentences["member.name_changed"](),
    changes: [{ label: texts.changes.name, before: payload.old, after: payload.new }],
  }),
  "organization.details_changed": (payload, { texts, language }) => ({
    text: texts.sentences["organization.details_changed"](),
    changes: COMPANY_DETAILS.filter(([name]) => name in payload.old || name in payload.new).map(
      ([name, label]) => ({
        label: settingsTexts[language].details[label],
        before: payload.old[name] ?? texts.noDetail,
        after: payload.new[name] ?? texts.noDetail,
      }),
    ),
  }),
  "organization.currency_changed": (payload, { texts }) => ({
    text: texts.sentences["organization.currency_changed"](),
    changes: [{ label: texts.changes.currency, before: payload.old, after: payload.new }],
  }),
  "organization.time_zone_changed": (payload, { texts }) => ({
    text: texts.sentences["organization.time_zone_changed"](),
    changes: [{ label: texts.changes.timeZone, before: payload.old, after: payload.new }],
  }),
  "organization.work_week_changed": (payload, { texts, language }) => {
    const names: Record<number, string> = calendarTexts[language].weekdays;
    const read = (days: number[]) => labels<number>(WEEKDAYS, days, names, texts.noDays);
    return {
      text: texts.sentences["organization.work_week_changed"](),
      changes: [
        { label: texts.changes.workingDays, before: read(payload.old), after: read(payload.new) },
      ],
    };
  },
  "calendar_date.added": (date, context) => describeDate("calendar_date.added", date, context),
  "calendar_date.removed": (date, context) => describeDate("calendar_date.removed", date, context),
  "token.created": (token, { texts }) => ({ text: texts.sentences["token.created"](token) }),
  "token.revoked": (token, { texts }) => ({ text: texts.sentences["token.revoked"](token) }),
  "tv.settings_changed": (payload, { texts, language }) => {
    const onOff = (isOn: boolean) => (isOn ? texts.on : texts.off);
    const read = (settings: typeof payload.old) => [
      [texts.changes.ranking, onOff(settings.show_ranking)],
      [texts.changes.company, onOff(settings.show_company)],
      [texts.changes.amounts, onOff(settings.show_amounts)],
      [texts.changes.order, commonTexts[language].orders[settings.ranking_order]],
    ];
    const after = read(payload.new);
    return {
      text: texts.sentences["tv.settings_changed"](),
      changes: read(payload.old)
        .map(([label, before], index) => ({ label, before, after: after[index][1] }))
        .filter(isDifferent),
    };
  },
  "tv.link_created": (link, { texts }) => ({ text: texts.sentences["tv.link_created"](link) }),
  "tv.link_ended": (_, { texts }) => ({ text: texts.sentences["tv.link_ended"]() }),
  "access.refused": (attempt, { texts }) => ({ text: refusedText(attempt, texts.refused) }),
  "tv.amounts_refused": (_, { texts }) => ({ text: texts.sentences["tv.amounts_refused"]() }),
};

function describeDate(
  action: "calendar_date.added" | "calendar_date.removed",
  { name, day, kind, repeats }: Payloads["calendar_date.added"],
  { texts, format }: Context,
): Description {
  const date = { name, day: format.day(day), isDayOff: kind === "day_off", repeats };
  return { text: texts.sentences[action](date) };
}

/** A target that the app does not know has its technical name. */
function refusedText(
  { target, operation }: Payloads["access.refused"],
  texts: Context["texts"]["refused"],
) {
  const nameIn = (names: Record<string, string>) =>
    Object.hasOwn(names, target) ? names[target] : undefined;
  if (operation === undefined) return nameIn(texts.calls) ?? texts.call(target);
  return texts.writes[operation](nameIn(texts.tables) ?? target);
}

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
function describe<Name extends Action>(action: Name, payload: unknown, context: Context) {
  const schemas: { [Key in Action]: z.ZodType<Payloads[Key]> } = PAYLOADS;
  const parsed = schemas[action].safeParse(payload);
  return parsed.success ? DESCRIPTIONS[action](parsed.data, context) : null;
}

function toAuthor(
  { author_kind, author_name, token_label }: EntryRow,
  { texts }: Pick<Context, "texts">,
) {
  switch (author_kind) {
    case "member":
      return author_name ?? texts.unknownPerson;
    case "webhook":
      return token_label === null ? texts.webhook : texts.webhookToken(token_label);
    case "tv":
      return texts.tvLink;
    case "outsider":
      return texts.outsider;
    default:
      return texts.unknownPerson;
  }
}

/** Nothing is left out: what the page cannot explain has the technical name of its action. */
export function toEntry(row: EntryRow, language: Language): Entry {
  const { id, action, payload, day, time } = row;
  const texts = auditTexts[language];
  const context: Context = {
    texts,
    format: createFormat(language),
    language,
    seller: row.seller_name ?? texts.unknownPerson,
  };
  const description = isAction(action) ? describe(action, payload, context) : null;
  return {
    id,
    subject: subjectOf(action),
    isBlocked: ACTIONS_BY_SUBJECT.attempts.some((blocked: string) => blocked === action),
    day,
    time,
    author: toAuthor(row, context),
    text: description?.text ?? action,
    changes: description?.changes ?? [],
  };
}

/** The entries under the title of their day, in the order that they came. */
export function groupByDay(entries: Entry[], today: string, language: Language) {
  const days: { day: string; title: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.day === entry.day) last.entries.push(entry);
    else days.push({ day: entry.day, title: dayTitle(entry.day, today, language), entries: [entry] });
  }
  return days.map(({ title, entries }) => ({ title, entries }));
}

function dayTitle(day: string, today: string, language: Language) {
  const texts = auditTexts[language];
  if (day === today) return texts.today;
  return day === shiftDay(today, -1) ? texts.yesterday : createFormat(language).day(day);
}
