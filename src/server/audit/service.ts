import "server-only";
import type { Language } from "@/lib/language";
import { readPeriod } from "@/lib/period";
import { listMembers, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { ACTIONS_BY_SUBJECT, beforeSchema, subjectSchema } from "./schema";
import { groupByDay, toEntry } from "./view";

const PAGE_SIZE = 50;

/** From the address of the page, so each value can be anything. */
type Requested = {
  subject?: unknown;
  person?: unknown;
  period?: unknown;
  from?: unknown;
  to?: unknown;
  /** Of addresses from before the audit had periods. */
  month?: unknown;
  before?: unknown;
};

/** The audit log, the newest first. Invalid filters are the same as none. */
export async function getAudit(organizationId: string, requested: Requested, language: Language) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const [current, members] = await Promise.all([
    supabase.rpc("current_day", { organization_id: organizationId }),
    listMembers(organizationId),
  ]);
  if (current.error) throw current.error;

  const today = current.data;
  const people = members
    .map(({ id, display_name }) => ({ id, name: display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  const subject = subjectSchema.parse(requested.subject);
  const period = readPeriod(requested, today);
  const person =
    ["webhook", "tv", "outsider", ...people.map(({ id }) => id)].find(
      (id) => id === requested.person,
    ) ?? null;
  const before = beforeSchema.parse(requested.before);

  const { data, error } = await supabase.rpc("audit_entries", {
    organization_id: organizationId,
    // The last one only tells whether there are older ones.
    max_entries: PAGE_SIZE + 1,
    actions: subject ? [...ACTIONS_BY_SUBJECT[subject]] : undefined,
    from_day: period.from ?? undefined,
    to_day: period.to ?? undefined,
    done_by: person ?? undefined,
    before: before ?? undefined,
  });
  if (error) throw error;

  const rows = data.slice(0, PAGE_SIZE);
  return {
    /** Null for all subjects. */
    subject,
    /** The days that were searched, in the time zone of the organization. */
    period,
    /** "webhook", "tv", "outsider" or the id of a member. Null for everyone. */
    person,
    today,
    people,
    days: groupByDay(
      rows.map((row) => toEntry(row, language)),
      today,
      language,
    ),
    /** What `before` is on the next page, or null on the last one. */
    older: data.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].id : null,
    isFirstPage: before === null,
  };
}
