import "server-only";
import { isMonth } from "@/lib/month";
import { listMembers, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";
import { ACTIONS_BY_SUBJECT, beforeSchema, subjectSchema } from "./schema";
import { toEntry } from "./view";

const PAGE_SIZE = 50;

/** From the address of the page, so each value can be anything. */
type Requested = { subject?: unknown; month?: unknown; person?: unknown; before?: unknown };

/** The audit log, the newest first. Invalid filters are the same as none. */
export async function getAudit(organizationId: string, requested: Requested) {
  await requireManager(organizationId);
  const supabase = await createClient();
  const [current, members] = await Promise.all([
    supabase.rpc("current_month", { organization_id: organizationId }),
    listMembers(organizationId),
  ]);
  if (current.error) throw current.error;

  const currentMonth = current.data.slice(0, "YYYY-MM".length);
  const people = members
    .map(({ id, display_name }) => ({ id, name: display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  const subject = subjectSchema.parse(requested.subject);
  const month = normalizeMonth(requested.month, currentMonth);
  const person =
    ["webhook", "tv", ...people.map(({ id }) => id)].find((id) => id === requested.person) ?? null;
  const before = beforeSchema.parse(requested.before);

  const { data, error } = await supabase.rpc("audit_entries", {
    organization_id: organizationId,
    // The last one only tells whether there are older ones.
    max_entries: PAGE_SIZE + 1,
    actions: subject ? [...ACTIONS_BY_SUBJECT[subject]] : undefined,
    month: month === "all" ? undefined : `${month}-01`,
    done_by: person ?? undefined,
    before: before ?? undefined,
  });
  if (error) throw error;

  const rows = data.slice(0, PAGE_SIZE);
  return {
    /** Null for all subjects. */
    subject,
    /** "all" for all months. */
    month,
    /** "webhook", "tv" or the id of a member. Null for everyone. */
    person,
    currentMonth,
    people,
    entries: rows.map(toEntry),
    /** What `before` is on the next page, or null on the last one. */
    older: data.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].id : null,
    isFirstPage: before === null,
  };
}

function normalizeMonth(requested: unknown, currentMonth: string) {
  if (requested === "all") return "all";
  return isMonth(requested) && requested <= currentMonth ? requested : currentMonth;
}
