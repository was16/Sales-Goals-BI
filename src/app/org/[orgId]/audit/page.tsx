import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { EndTvLinkForm } from "@/components/end-tv-link-form";
import { SelectField } from "@/components/form";
import { MonthNav } from "@/components/month-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDay } from "@/lib/day";
import type { Subject } from "@/server/audit/schema";
import { getAudit } from "@/server/audit/service";
import type { Entry } from "@/server/audit/view";
import { getTvSettings } from "@/server/tv/service";

export const metadata: Metadata = { title: "Audit" };

const SUBJECTS: { value: Subject; label: string }[] = [
  { value: "sales", label: "Sales" },
  { value: "products", label: "Products" },
  { value: "goals", label: "Goals" },
  { value: "permissions", label: "Permissions" },
  { value: "settings", label: "Settings" },
  { value: "integrations", label: "Integrations" },
  { value: "tv", label: "TV" },
];

export default async function AuditPage({ params, searchParams }: PageProps<"/org/[orgId]/audit">) {
  const { orgId } = await params;
  const audit = await getAudit(orgId, await searchParams);
  const { subject, month, person, people, entries, older, isFirstPage } = audit;
  const pageUrl = `/org/${orgId}/audit`;

  const query = { ...(subject && { subject }), ...(person && { person }) };
  const pageLink = (page: { before?: string }) =>
    `${pageUrl}?${new URLSearchParams({ month, ...query, ...page })}`;

  return (
    <>
      <MonthNav
        month={month === "all" ? null : month}
        currentMonth={audit.currentMonth}
        lastMonth={audit.currentMonth}
        pageUrl={pageUrl}
        query={query}
        showAllMonths
      />

      {subject === "tv" && <TvLinkCard organizationId={orgId} />}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Audit</h2>
          </CardTitle>
          <CardDescription>
            What people, the webhook and the TV link did. Invitations, new members and signing in are
            not recorded.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">
          <Form action={pageUrl} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
            <input type="hidden" name="month" value={month} />
            <SelectField
              label="Subject"
              name="subject"
              options={[{ value: "all", label: "All subjects" }, ...SUBJECTS]}
              defaultValue={subject ?? "all"}
            />
            <SelectField
              label="Done by"
              name="person"
              options={[
                { value: "all", label: "Everyone" },
                ...people.map(({ id, name }) => ({ value: id, label: name })),
                { value: "webhook", label: "Webhook" },
                { value: "tv", label: "TV link" },
              ]}
              defaultValue={person ?? "all"}
            />
            <Button type="submit" className="justify-self-start">
              Filter
            </Button>
          </Form>

          {entries.length === 0 ? (
            <p className="text-muted-foreground">Nothing was recorded with these filters.</p>
          ) : (
            <ul className="divide-y border-t">
              {entries.map((entry) => (
                <EntryItem key={entry.id} entry={entry} />
              ))}
            </ul>
          )}

          {(!isFirstPage || older) && (
            <nav aria-label="Pages of the audit" className="flex gap-2">
              {!isFirstPage && (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageLink({})}>Newest</Link>
                </Button>
              )}
              {older && (
                <Button asChild variant="outline" size="sm">
                  <Link href={pageLink({ before: older })}>Older</Link>
                </Button>
              )}
            </nav>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function EntryItem({ entry: { day, time, author, text, changes } }: { entry: Entry }) {
  return (
    <li className="grid gap-1 py-3 wrap-anywhere">
      <p>{text}</p>
      {changes.map(({ label, before, after }) => (
        <p key={label}>
          {label}: {before} <span aria-hidden="true">→</span>
          <span className="sr-only">to</span> {after}
        </p>
      ))}
      <p className="text-muted-foreground">
        {formatDay(day)}, {time} · {author}
      </p>
    </li>
  );
}

async function TvLinkCard({ organizationId }: { organizationId: string }) {
  const { linkCreatedOn } = await getTvSettings(organizationId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>TV link</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p>
          {linkCreatedOn === null
            ? "There is no link."
            : `Link created on ${formatDay(linkCreatedOn)} (UTC).`}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {linkCreatedOn !== null && <EndTvLinkForm organizationId={organizationId} />}
          <Link href={`/org/${organizationId}/settings`} className="underline underline-offset-4">
            {linkCreatedOn === null ? "Create one in Settings" : "Change what it shows in Settings"}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
