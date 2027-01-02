import {
  CircleQuestionMark,
  Goal,
  KeyRound,
  Package,
  Plug,
  Receipt,
  Settings,
  ShieldX,
  Tv,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { EndTvLinkForm } from "@/components/end-tv-link-form";
import { SelectField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { periodQuery } from "@/lib/period";
import { cn } from "@/lib/utils";
import type { Subject } from "@/server/audit/schema";
import { getAudit } from "@/server/audit/service";
import type { Entry } from "@/server/audit/view";
import { getFormat, getLanguage, getTexts } from "@/server/language";
import { getTvSettings } from "@/server/tv/service";
import { auditTexts } from "@/texts/audit";
import { integrationsTexts } from "@/texts/integrations";
import { PeriodField } from "./period-field";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(auditTexts)).title };
}

/** In the order of the field. */
const SUBJECTS: Record<Subject, LucideIcon> = {
  sales: Receipt,
  products: Package,
  goals: Goal,
  permissions: KeyRound,
  members: Users,
  settings: Settings,
  integrations: Plug,
  tv: Tv,
  attempts: ShieldX,
};

export default async function AuditPage({ params, searchParams }: PageProps<"/org/[orgId]/audit">) {
  const { orgId } = await params;
  const requested = await searchParams;
  const language = await getLanguage();
  const texts = auditTexts[language];
  const audit = await getAudit(orgId, requested, language);
  const { subject, period, person, today, people, days, older, isFirstPage } = audit;
  const pageUrl = `/org/${orgId}/audit`;

  const query = {
    ...(subject && { subject }),
    ...(person && { person }),
    // As it was asked, so that a relative period stays relative.
    ...periodQuery(period),
  };
  const pageLink = (page: { before?: string }) =>
    `${pageUrl}?${new URLSearchParams({ ...query, ...page })}`;

  return (
    <div data-medium className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-1">
        <h1 className="text-xl font-medium">{texts.title}</h1>
        <p className="text-sm text-muted-foreground">{texts.description}</p>
      </div>

      <Card>
        <CardContent>
          <Form
            action={pageUrl}
            // The second field has the longest option, and shows it whole at every width.
            className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1fr_auto]"
          >
            <SelectField
              label={texts.subject}
              name="subject"
              options={[
                { value: "all", label: texts.allSubjects },
                ...(Object.keys(SUBJECTS) as Subject[]).map((value) => ({
                  value,
                  label: texts.subjects[value],
                })),
              ]}
              defaultValue={subject ?? "all"}
            />
            <SelectField
              label={texts.doneBy}
              name="person"
              options={[
                { value: "all", label: texts.everyone },
                ...people.map(({ id, name }) => ({ value: id, label: name })),
                { value: "webhook", label: texts.webhook },
                { value: "tv", label: texts.tvLink },
                { value: "outsider", label: texts.outsider },
              ]}
              defaultValue={person ?? "all"}
            />
            <PeriodField
              // Starts again when the address changes.
              key={JSON.stringify(requested)}
              period={period}
              today={today}
            />
            <Button type="submit" className="justify-self-start">
              {texts.search}
            </Button>
          </Form>
        </CardContent>
      </Card>

      {(subject === "tv" || subject === "attempts") && <TvLinkCard organizationId={orgId} />}

      {days.length === 0 ? (
        <p className="text-sm text-muted-foreground">{texts.nothing}</p>
      ) : (
        days.map(({ title, entries }) => (
          <section key={title} className="grid gap-2">
            <h2 className="text-sm font-medium">{title}</h2>
            <Card>
              <CardContent>
                <ul className="divide-y">
                  {entries.map((entry) => (
                    <EntryItem key={entry.id} entry={entry} changedTo={texts.changedTo} />
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        ))
      )}

      {(!isFirstPage || older) && (
        <nav aria-label={texts.pages} className="flex gap-2">
          {!isFirstPage && (
            <Button asChild variant="outline" size="sm">
              <Link href={pageLink({})}>{texts.newest}</Link>
            </Button>
          )}
          {older && (
            <Button asChild variant="outline" size="sm">
              <Link href={pageLink({ before: older })}>{texts.older}</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}

function EntryItem({
  entry: { subject, isBlocked, time, author, text, changes },
  changedTo,
}: {
  entry: Entry;
  /** Read between the two values of a change. */
  changedTo: string;
}) {
  const Icon = subject === null ? CircleQuestionMark : SUBJECTS[subject];
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg",
          isBlocked
            ? "bg-destructive-muted text-destructive"
            : "bg-tint text-link ring-1 ring-tint-border ring-inset",
        )}
      >
        <Icon aria-hidden className="size-4" />
      </span>
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <p className={cn(isBlocked && "font-medium text-destructive")}>{text}</p>
        {changes.map(({ label, before, after }) => (
          <p key={label}>
            {label}: {before} <span aria-hidden="true">→</span>
            <span className="sr-only">{changedTo}</span> {after}
          </p>
        ))}
        <p className="text-muted-foreground">
          {author} · {time}
        </p>
      </div>
    </li>
  );
}

async function TvLinkCard({ organizationId }: { organizationId: string }) {
  const { linkCreatedOn } = await getTvSettings(organizationId);
  const [texts, format] = await Promise.all([getTexts(integrationsTexts), getFormat()]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{texts.tvLink}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p>
          {linkCreatedOn === null
            ? texts.thereIsNoLink
            : texts.linkCreatedOn(format.day(linkCreatedOn))}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {linkCreatedOn !== null && <EndTvLinkForm organizationId={organizationId} />}
          <Link
            href={`/org/${organizationId}/settings/integrations`}
            className="underline underline-offset-4"
          >
            {linkCreatedOn === null ? texts.createInIntegrations : texts.changeInIntegrations}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
