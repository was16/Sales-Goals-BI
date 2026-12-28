# Spec — Notice of blocked attempts and audit page (S5b)

> **Story:** [story-s5b-audit.md](story-s5b-audit.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (2026-12-28; rev. 3, approved with score 4.6)
> **Branch:** `feat/s5b-audit`
> **Complexity:** COMPLEX. 1 migration (1 table, 1 column, 3 functions for clients, 1 trigger), 1 page, 1 route handler, the notice on 4 kinds of page, no new dependency.

---

## 1. Overview

An attempt to see hidden amounts is already refused and recorded. The database now also announces it to owners and managers, on a channel of their own. A small client component on the pages of signed-in people hears it, asks the server which attempts the person has not seen, and shows a notice. The new page Audit reads the log through one function, which filters it and gives names instead of the id of the author. TypeScript turns each entry into a sentence.

**Why ids and not times.** `created_at` has microseconds, and a JavaScript `Date` has milliseconds. Dismissing and paging send the id of an entry, and the database looks up its time, so nothing is rounded.

**Why dismissing by time is safe.** Attempts of one organization are recorded one after the other, because each needs the lock on the row of `tv_settings` (`20261231120000_tv_mode.sql:340-349`), and normally at least a minute apart. Only a new link allows another one sooner (`:260`), and still later than the last. So "up to this entry" never includes an attempt that the person did not see.

## 2. Requirements

### 2.1 Functional
- **FR-1** Recording an attempt sends an empty message to a random channel of the organization, separate from the one of the TV. Only owners and managers get its name. A failure to send changes nothing else. *(D7, D8, AC1, AC13)*
- **FR-2** `tv_attempts()` gives, for each organization that the caller owns or manages, its name, the channel, and the attempts recorded after the person joined and after their last dismissal: how many, and the id, day and time of the last one. *(D3, D4, D5, D16, AC2, AC7)*
- **FR-3** `dismiss_tv_attempts` saves, for the caller only, that they have seen the attempts up to a given one. It never moves back. *(D4, AC3, AC4)*
- **FR-4** The notice is on every page of D2 for people who own or manage an organization, one for each organization with attempts. It asks when the page opens, after an announcement, when the connection or the tab returns, and every minute. *(D1, D2, D3, D7, AC1, AC2, AC6, AC7)*
- **FR-5** "See the audit" dismisses the notice and opens `/org/<id>/audit?subject=tv&month=all`. "Dismiss" only dismisses. If dismissing fails, the notice comes back. *(D6, AC3, AC5)*
- **FR-6** `/org/<id>/audit` lists the entries, the newest first, 50 at a time, with day and time in the time zone of the organization, who, and what. Sellers and non-members get a 404. *(D9, D10, AC8, AC11)*
- **FR-7** Filters by subject, month (or all months) and who did it, kept in the address. Invalid values fall back to the defaults. *(D11, D12, AC10)*
- **FR-8** Each of the 19 actions has its own text (§3.6). Anything else shows its technical name. *(D12, D14, AC9)*
- **FR-9** With the subject TV, the page shows the state of the link, the button to turn it off, and a link to Settings. *(D13, AC5)*
- **FR-10** Clients can no longer select `audit_log.actor_id`. *(D17, AC12)*
- **FR-11** The menu has "Audit" for owners and managers. *(D9, AC8)*

### 2.2 Non-functional
- **NFR-1** The notice never delays or breaks a page: it is rendered empty and asks from the browser. *(D1, D7)*
- **NFR-2** Accessible: the notice is in a `role="status"` region that exists before the text, takes no focus, and works with the keyboard. Nothing is only reachable behind it. No sideways scrolling at 375 px. *(AC14)*
- **NFR-3** Counting attempts uses an index of their own, and the list uses the existing index by organization and time. *(D5, D10)*
- **NFR-4** Sellers do not open a connection. *(R2)*

### 2.3 Constraints
- **CON-1** Rules in `src/server/`, input validated with Zod, no new runtime dependency.
- **CON-2** Schema only through a new migration. The agent applies it to the local database only.
- **CON-3** TV mode keeps its behavior: same requests, same spacing, same answers.
- **CON-4** In SQL, columns and parameters with the same name are always qualified, as in the other migrations.

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 Migration `supabase/migrations/20270101120000_audit.sql`

```sql
-- S5b: the notice of attempts to see hidden amounts, and the reading of the audit log.

-- Until when each owner or manager has seen the attempts. Only the functions below use it.
create table public.attempt_dismissals (
  member_id uuid primary key,
  organization_id uuid not null,
  dismissed_until timestamptz not null,
  foreign key (organization_id, member_id)
    references public.memberships (organization_id, id) on delete cascade
);
alter table public.attempt_dismissals enable row level security;
revoke all on public.attempt_dismissals from public, anon, authenticated;

-- The Realtime channel of the notices. Not the one of the TV, which anyone with the link knows.
alter table public.tv_settings
  add column attempts_channel uuid not null default gen_random_uuid();

create index audit_log_attempts_idx on public.audit_log (organization_id, created_at)
  where action = 'tv.amounts_refused';

-- Only sends, so that the tests can replace it. The message is empty, so the channel is public.
create function private.send_to_managers(channel uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'attempts:' || channel::text, false);
end;
$$;

-- A failure never undoes the record of the attempt.
create function private.announce_attempt()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.send_to_managers(s.attempts_channel)
  from public.tv_settings s
  where s.organization_id = new.organization_id;
  return null;
exception when others then
  raise warning 'Nobody was told about an attempt: %', sqlstate;
  return null;
end;
$$;

create trigger announce_attempt
  after insert on public.audit_log
  for each row when (new.action = 'tv.amounts_refused')
  execute function private.announce_attempt();

-- One row for each organization that the caller owns or manages, also without attempts, because
-- the page needs the channel.
create function public.tv_attempts()
returns table (
  organization_id uuid, organization_name text, channel uuid,
  recorded bigint, last_attempt uuid, last_day date, last_time text
)
language sql stable security definer
set search_path = ''
as $$
  select o.id, o.name, s.attempts_channel, a.recorded, a.last_attempt,
    private.day_at(o.time_zone, a.last_at),
    to_char(a.last_at at time zone o.time_zone, 'HH24:MI')
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.tv_settings s on s.organization_id = o.id
  left join public.attempt_dismissals d on d.member_id = m.id
  cross join lateral (
    select count(*) as recorded, max(l.created_at) as last_at,
      (array_agg(l.id order by l.created_at desc, l.id desc))[1] as last_attempt
    from public.audit_log l
    where l.organization_id = m.organization_id and l.action = 'tv.amounts_refused'
      and l.created_at > greatest(m.created_at, d.dismissed_until)
  ) a
  where m.user_id = auth.uid() and m.role >= 'manager'
  order by m.created_at, m.id;
$$;

-- An id that is not an attempt of the organization does nothing.
create function public.dismiss_tv_attempts(organization_id uuid, last_attempt uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.has_role(dismiss_tv_attempts.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  insert into public.attempt_dismissals as d (member_id, organization_id, dismissed_until)
  select m.id, m.organization_id, l.created_at
  from public.memberships m
  join public.audit_log l on l.organization_id = m.organization_id
  where m.organization_id = dismiss_tv_attempts.organization_id and m.user_id = auth.uid()
    and l.id = dismiss_tv_attempts.last_attempt and l.action = 'tv.amounts_refused'
  on conflict (member_id) do update
    set dismissed_until = greatest(d.dismissed_until, excluded.dismissed_until);
end;
$$;

-- The audit log, the newest first. The author is a name, and someone who is not a member stays
-- anonymous, so managers never get the id of a stranger.
-- done_by is 'webhook', 'tv' or the id of a member. before is the last entry of the previous page.
create function public.audit_entries(
  organization_id uuid,
  max_entries int,
  actions text[] default null,
  month date default null,
  done_by text default null,
  before uuid default null
)
returns table (
  id uuid, action text, payload jsonb, day date, "time" text,
  author_kind text, author_name text, seller_name text, token_label text
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  zone text;
  month_start timestamp := date_trunc('month', audit_entries.month::timestamp);
  before_at timestamptz;
begin
  if not private.has_role(audit_entries.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  select o.time_zone into zone
  from public.organizations o where o.id = audit_entries.organization_id;

  -- Stays null for an unknown entry, which gives the first page.
  select l.created_at into before_at
  from public.audit_log l
  where l.organization_id = audit_entries.organization_id and l.id = audit_entries.before;

  return query
  select l.id, l.action, l.payload,
    private.day_at(zone, l.created_at), to_char(l.created_at at time zone zone, 'HH24:MI'),
    case
      when l.payload ? 'token_id' then 'webhook'
      when author.id is not null then 'member'
      when l.action <> 'tv.amounts_refused' then 'unknown'
      when l.actor_id is null then 'tv'
      else 'outsider'
    end,
    author.display_name, seller.display_name, token.label
  from public.audit_log l
  left join public.memberships author
    on author.organization_id = l.organization_id and author.user_id = l.actor_id
    and not l.payload ? 'token_id'
  left join public.memberships seller
    on seller.organization_id = l.organization_id
    and seller.id::text = case
      when l.action = 'permissions.changed' then l.entity_id::text
      else l.payload ->> 'seller_id'
    end
  left join public.webhook_tokens token
    on token.organization_id = l.organization_id and token.id::text = l.payload ->> 'token_id'
  where l.organization_id = audit_entries.organization_id
    and (audit_entries.actions is null or l.action = any (audit_entries.actions))
    and (month_start is null or (
      l.created_at >= month_start at time zone zone
      and l.created_at < (month_start + interval '1 month') at time zone zone))
    and (audit_entries.done_by is null
      or (audit_entries.done_by = 'webhook' and l.payload ? 'token_id')
      or (audit_entries.done_by = 'tv' and l.action = 'tv.amounts_refused' and author.id is null)
      or author.id::text = audit_entries.done_by)
    and (before_at is null or (l.created_at, l.id) < (before_at, audit_entries.before))
  order by l.created_at desc, l.id desc
  limit least(audit_entries.max_entries, 100);
end;
$$;

-- Every column except actor_id: audit_entries gives the name, and only the one of a member.
revoke select on public.audit_log from authenticated;
grant select (id, organization_id, action, entity, entity_id, payload, created_at)
  on public.audit_log to authenticated;

revoke execute on function
  private.send_to_managers(uuid),
  private.announce_attempt(),
  public.tv_attempts(),
  public.dismiss_tv_attempts(uuid, uuid),
  public.audit_entries(uuid, int, text[], date, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.tv_attempts(),
  public.dismiss_tv_attempts(uuid, uuid),
  public.audit_entries(uuid, int, text[], date, text, uuid)
  to authenticated;
```

- `greatest` ignores nulls, so someone who never dismissed anything counts from when they joined.
- `tv_settings.attempts_channel` is not in the column grant of `tv_settings`, so clients cannot select it.
- An attempt still does not announce anything to the TV: `announce_tv_change` does not watch `last_refusal_at`, and this trigger uses another channel.
- **Pages.** Entries that exist when someone starts reading appear once each: new ones only come before the first page (AC11).

**Data access**

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `attempt_dismissals` | Nobody. `tv_attempts` uses it | `dismiss_tv_attempts`, own row | `dismiss_tv_attempts`, own row | With the membership |
| `audit_log` | Owners and managers (existing policy), without `actor_id`. `audit_entries` for the page | Only functions, as today | Nobody | Nobody |
| `tv_settings` | As today, without `attempts_channel` | – | As today | – |

**Rollback SQL** (loses the dismissals):

```sql
drop function public.audit_entries(uuid, int, text[], date, text, uuid);
drop function public.dismiss_tv_attempts(uuid, uuid);
drop function public.tv_attempts();
drop trigger announce_attempt on public.audit_log;
drop function private.announce_attempt();
drop function private.send_to_managers(uuid);
drop index public.audit_log_attempts_idx;
alter table public.tv_settings drop column attempts_channel;
drop table public.attempt_dismissals;
grant select on public.audit_log to authenticated;
delete from supabase_migrations.schema_migrations where version = '20270101120000';
```

### 3.2 `src/lib/live.ts` (from `src/app/tv/use-tv-data.ts`)

The connection of TV mode becomes a function that both use, instead of a copy. It has the client without a session, the spacing of requests (`src/lib/tv-requests.ts`), the check every minute and when the tab becomes visible, and the channels:

```ts
/** Asks again after an announcement on a topic, when the connection or the tab returns, and every minute. */
export function openLive<Answer>(options: {
  supabase: SupabaseAddress;
  request: () => Promise<Answer>;
  /** Returns the topics to hear from now on, or null to keep the current ones. */
  onAnswer: (answer: Answer) => string[] | null;
  /** Heard from the start. */
  topics: string[];
  /** Asks when it opens. Without it, the first question waits for a topic or for the minute. */
  asksAtOnce?: boolean;
}): () => void; // closes it
```

`useTvData` keeps its signature and its behavior: it starts with the topic of the first answer, and `onAnswer` updates the state and returns `tv:<channel>`, or null without data. It does not use `asksAtOnce`, so a TV without a first answer still waits for the minute. Topics that are no longer in the list are left, and only new ones are joined. The storage key of each client gets a number from a counter instead of the time, because two clients now start together in TV mode (`crypto.randomUUID` needs HTTPS, which a TV on the local network may not have).

### 3.3 Server: `src/server/notices/`

- `schema.ts`: `dismissSchema = z.object({ organizationId: z.uuid(), lastAttempt: z.uuid() })`, and the type `AttemptNotices = { channels: string[]; notices: Notice[] }`, with `Notice = { organizationId, organizationName, recorded, lastAttempt, lastDay, lastTime }`.
- `service.ts`: `getAttemptNotices()` calls `tv_attempts`. `notices` only has the organizations with `recorded > 0`; `channels` has all. `dismissAttempts(input)` calls `requireManager` and then `dismiss_tv_attempts`.

### 3.4 Route `src/app/notices/route.ts`

- `GET` → `getAttemptNotices()` as JSON, with `Cache-Control: no-store`. Like `/tv/[orgId]/data`: 503 when `getUser` finds nobody, because the proxy already sends signed-out people to the sign-in page.
- The proxy answers 503 instead of redirecting when Auth cannot be reached, today only for the numbers of TV mode (`src/server/supabase/session.ts:15,45`). The rule now includes `/notices`, so a failure keeps the notices on the page.
- `POST` → dismisses. 415 if the content type is not `application/json` (a form of another site cannot send it), 400 if the body is not valid JSON or does not pass `dismissSchema`, 503 as above, 204 when done. `requireManager` gives the 404.
- A route and not a server action: it answers without rendering the open page again, so it never touches a form that someone is filling in.

### 3.5 The notice

`src/components/attempt-notices.tsx` (server): renders nothing if `listMyOrganizations()` has no organization with `canManage(role)`. Otherwise it renders the client part with the address of Supabase, and no data. The pages put it inside `Suspense` without a fallback, and a failure of the query renders nothing and goes to the server log, so it neither delays nor breaks the pages that do not need that query today (NFR-1). The errors that Next.js uses to redirect are thrown again (`unstable_rethrow`).

`src/components/attempt-notices-client.tsx`:
- `openLive` with `topics: []` and `asksAtOnce`. An answer with "failed" keeps the last notices. "no_access" (signed out) removes them.
- For each notice, a card with the text and two actions:
  - **Text:** "Someone tried to see the hidden amounts on the TV of **{organization}**. It was blocked." and below "Recorded on {day} at {time}.", or "Recorded {n} times, the last on {day} at {time}."
  - **"See the audit"**: a link. On a normal click it dismisses, waits for the answer (at most 5 seconds) and then navigates, so that the next page does not show the notice again. Opened in a new tab, it does not dismiss.
  - **"Dismiss"**: a button, with the name of the organization in its accessible name.
- Dismissing hides the notice at once, by the id of its last attempt, and sends the `POST` with `redirect: "manual"`. Anything other than 204 is a failure, also a redirect to the sign-in page, and the notice shows again. A notice with another last attempt is another notice (AC4). The rule is a pure function, `visibleNotices(notices, dismissed)`, in `src/lib/notices.ts`.
- **Place:** the last element of the page, `sticky bottom-0 mt-auto self-end`, so that on a short page it is also in the bottom right corner (the `body` is a column at least as high as the screen). `w-full sm:max-w-sm`, at most `50dvh` high with its own scrolling. As it takes its own space at the end of the page, everything can be scrolled above it. In TV mode, on large screens where the page does not scroll, it is `lg:fixed` in the corner.
- `globals.css`: `html:has([data-attempt-notice]) { scroll-padding-bottom: 50dvh }`, the same limit, so that a field that gets the focus is not left behind the notice.
- The region with `role="status"` is always there and is named "Notices". With `aria-atomic="false"`, only a new or changed notice is read, not all of them. The time is a fixed text, so it is not announced again every minute.

**Where:** `src/app/org/[orgId]/layout.tsx`, `src/app/onboarding/page.tsx`, `src/app/invite/[token]/page.tsx` (the three answers of the page) and `src/app/tv/[orgId]/page.tsx`. Not in `src/app/tv/page.tsx`, the one of the link, nor in the root layout, which it shares.

In TV mode, a manager has two connections, one for the numbers and one for the notices. One for both would need a client shared between components with different lives, to save one connection per manager with a TV open.

### 3.6 Server: `src/server/audit/`

`schema.ts` has the Zod schemas of the payloads, by action, and `ACTIONS_BY_SUBJECT`, the only list of actions of each subject. `view.ts` has `toEntry(row)`, which gives `{ id, day, time, author, text, changes: { label, before, after }[] }`. If the action is unknown or the payload does not match its schema, the text is the technical name of the action (`sale.merged`). `null` is a valid `seller_id` only for goals, and means the company. A seller that is not found is "Unknown person".

| Action | Subject | Text | Before → after |
| --- | --- | --- | --- |
| `sale.recorded` | sales | Recorded sale #{number} of {seller}: {amount}. For the webhook, also: Number in the other system: {external_id}. | |
| `sale.canceled` | sales | Canceled sale #{number} of {seller}, from {day}: {amount}. | |
| `return.recorded` | sales | Recorded a return of sale #{sale_number} of {seller}: {amount}. | |
| `return.canceled` | sales | Canceled a return of sale #{sale_number} of {seller}, from {day}: {amount}. | |
| `goal.created` | goals | Set the goal of {seller or "the company"} for {month}. | Goal: None → {new} |
| `goal.updated` | goals | Changed the goal of {…} for {month}. | Goal: {old} → {new} |
| `goal.removed` | goals | Removed the goal of {…} for {month}. | Goal: {old} → None |
| `permissions.changed` | permissions | Changed the permissions of {seller}. | Permissions: labels, or None |
| `organization.currency_changed` | settings | Changed the currency. | Currency: BRL → USD |
| `organization.time_zone_changed` | settings | Changed the time zone. | Time zone |
| `organization.work_week_changed` | settings | Changed the working days of the week. | Working days: names |
| `calendar_date.added` | settings | Added {name} to the calendar, on {day}{, every year}: day off / working day. | |
| `calendar_date.removed` | settings | Removed {name} from the calendar, on {day}{, every year}: day off / working day. | |
| `token.created` | integrations | Created the webhook token {label}. | |
| `token.revoked` | integrations | Revoked the webhook token {label}. | |
| `tv.settings_changed` | tv | Changed what the TV link shows. | One line for each setting that changed: Ranking, Company, Amounts (On / Off), Order |
| `tv.link_created` | tv | Created a TV link. If `replaced`: Created a new TV link, which replaced the previous one. | |
| `tv.link_ended` | tv | Turned off the TV link. | |
| `tv.amounts_refused` | tv | Tried to see the hidden amounts with the TV link. It was blocked. | |

**Author:** member → name; webhook → "Webhook ({label})"; tv → "TV link"; outsider → "Someone outside the organization"; unknown → "Unknown person".

Amounts use the currency of the payload. The labels of the permissions come from `src/lib/permissions.ts`. `TV_ORDERS` (`src/app/tv/controls.tsx:8`) and `WEEKDAYS` (`src/app/org/[orgId]/settings/calendar-forms.tsx:10`) are in client files, so they move to `src/lib/tv-orders.ts` and `src/lib/weekdays.ts`, and the forms import them.

`service.ts`, `getAudit(organizationId, requested)`:
1. `requireManager`.
2. Reads the current month (`current_month`) and the members (`listMembers`).
3. Normalizes the filters: `subject` is one of the six, or null (`all`). `month` is `"all"`, or a month up to the current one, or the current one. `person` is `webhook`, `tv` or the id of a member of the organization, or null. `before` is a uuid or null.
4. Calls `audit_entries` with `max_entries: 51`; the last one only tells whether there are older entries.
5. Returns the filters, `currentMonth`, `people`, `entries`, `older` (the id for the next page, or null), and `isFirstPage`.

### 3.7 Page `src/app/org/[orgId]/audit/page.tsx`

- `MonthNav` accepts `month: null`, with the title "All months" and only the link "Current month", and an optional `showAllMonths`, which adds the link "All months" (`month=all`). The other pages do not change.
- Filters: a `Form` of `next/form` with two selects, "Subject" and "Done by" (members by name, then "Webhook" and "TV link"), a hidden `month`, and the button "Filter". The first option of each, "All subjects" and "Everyone", has the value `all`, because `SelectField` is `required`. `before` is not kept, so filtering starts at the first page.
- "What this page records": one sentence saying that invitations, new members and signing in are not recorded (R4).
- With the subject TV, a card "TV link": "Link created on {day} (UTC)." and "Turn off", or "There is no link.", and "Create one in Settings" / "Change what it shows in Settings". It uses `getTvSettings` and the form of today, which leaves `TvLinkForms` as `EndTvLinkForm` in `src/components/end-tv-link-form.tsx`, with the same question.
- The entries, as a list: the text, the changes, and "{day}, {time} · {author}". Without entries: "Nothing was recorded with these filters."
- "Newest" (when it is not the first page) and "Older". As the pages start after an entry, there is no "Newer"; the browser goes back.
- `endTvLinkAction` also revalidates `/org/<id>/audit`.
- `OrganizationNav` gets `showAudit`.

### 3.8 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20270101120000_audit.sql` | New | FR-1, 2, 3, 6, 7, 10 |
| `src/types/database.ts` | Generated | – |
| `src/lib/live.ts`, `src/app/tv/use-tv-data.ts` | New, changed | FR-4, CON-3 |
| `src/lib/notices.ts` | New | FR-5 |
| `src/server/notices/{schema,service}.ts`, `src/app/notices/route.ts` | New | FR-2, 3, 4 |
| `src/server/supabase/session.ts` | Changed | FR-4 |
| `src/components/attempt-notices.tsx`, `attempt-notices-client.tsx`, `src/app/globals.css` | New, changed | FR-4, 5, NFR-2 |
| `src/app/org/[orgId]/layout.tsx`, `src/app/onboarding/page.tsx`, `src/app/invite/[token]/page.tsx`, `src/app/tv/[orgId]/page.tsx` | Changed | FR-4, 11 |
| `src/app/org/[orgId]/organization-nav.tsx` | Changed | FR-11 |
| `src/server/audit/{schema,view,service}.ts` | New | FR-6, 7, 8 |
| `src/lib/tv-orders.ts`, `src/lib/weekdays.ts`, `src/app/tv/controls.tsx`, `src/app/org/[orgId]/settings/calendar-forms.tsx` | New, changed | FR-8 |
| `src/app/org/[orgId]/audit/page.tsx`, `src/components/month-nav.tsx` | New, changed | FR-6, 7, 9 |
| `src/components/end-tv-link-form.tsx`, `src/app/org/[orgId]/settings/tv-forms.tsx`, `src/server/tv/actions.ts` | New, changed | FR-9 |
| `supabase/tests/audit.test.sql` | New | §5.1 |
| `supabase/tests/{calendar,goals,permissions,sales,settings,tenant_isolation,tv,webhook}.test.sql` | Changed | FR-10, §5.1 |
| `tests/server/audit/{schema,service,view}.test.ts`, `tests/server/notices/{service,route}.test.ts`, `tests/lib/notices.test.ts`, `tests/server/tv/actions.test.ts`, `tests/server/tv/session.test.ts` | New, changed | §5.2 |
| `README.md`, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md`, story | Changed | Docs: feature, `attempt_dismissals`, the audit page, S5b |

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1, FR-4 | 5.1 announcement, 5.3 steps 2 and 7 |
| AC2 | FR-2, FR-4 | 5.1 counting, 5.3 step 3 |
| AC3 | FR-3, FR-5 | 5.1 dismissing, 5.2 notices, 5.3 step 3 |
| AC4 | FR-3, FR-5 | 5.1 dismissing, 5.2 notices |
| AC5 | FR-5, FR-9 | 5.1 all months, 5.2 actions, 5.3 step 4 |
| AC6 | FR-2, FR-4 | 5.1 roles, 5.3 step 5 |
| AC7 | FR-2, FR-4 | 5.1 two organizations, 5.3 step 6 |
| AC8 | FR-6, FR-11 | 5.1 roles, 5.2 service, 5.3 step 8 |
| AC9 | FR-8 | 5.1 names, 5.2 view |
| AC10 | FR-7 | 5.1 filters, 5.2 service |
| AC11 | FR-6 | 5.1 pages |
| AC12 | FR-10 | 5.1 isolation |
| AC13 | FR-1 | 5.1 announcement |
| AC14 | NFR-2 | 5.3 step 9 |
| AC15 | CON-3 | Whole suite, 5.3 step 5 |

## 5. Test plan

### 5.1 `supabase/tests/audit.test.sql` (pgTAP)
- **Announcement:** with `private.send_to_managers` replaced, an attempt sends once to the channel of its organization, and nothing to the TV; other entries send nothing. When it raises an error, the attempt is still refused and recorded. *(FR-1)*
- **Counting:** attempts before joining do not count; without a dismissal all the others do; the last id, day and time are right, with a time that is another day in UTC. *(FR-2)*
- **Dismissing:** up to an attempt leaves the later ones; an older id does not move it back; the other manager still has all; an entry that is not an attempt, or of another organization, does nothing. *(FR-3)*
- **Roles:** a seller and a non-member get no row from `tv_attempts`, and `42501` from the other two functions. A signed-out caller can execute none of the three. Nobody can select `attempt_dismissals` or `attempts_channel`. *(FR-2, 3, 6)*
- **Two organizations:** who manages B and sells in A only gets B. *(FR-2)*
- **Names:** member, webhook with its label (also when someone signed in makes the call), link, outsider without any name or id, unknown author; the seller from the payload and, for permissions, from the entity. *(FR-6)*
- **Filters:** by actions, by month at the limits of a time zone that is not UTC, by each kind of person, combined, and all months. *(FR-7)*
- **Pages:** entries with the same time, read two at a time, appear once each, also with a new one recorded in between. An unknown `before` gives the first page. *(FR-6)*
- **Isolation:** the owner of A gets nothing of B; selecting `actor_id`, or filtering by it, fails with `42501`; insert, update and delete fail for an owner. *(FR-10)*
- **Existing files:** tests that read `actor_id` as a member read it through a `pg_temp` function with `security definer` instead, and keep checking the author. The ones that check who can read the log keep reading the table. `tenant_isolation.test.sql` also covers the new table and functions. The list of functions open to signed-out callers does not change.

### 5.2 Vitest
- `tests/server/audit/view.test.ts`: one case for each of the 19 actions with the payload that the migration writes, both forms of the ones that have two, each author, an unknown action, a payload that does not match, a seller that is not found. *(FR-8)*
- `tests/server/audit/schema.test.ts`: every action is in one subject, and has a payload schema. *(FR-7, 8)*
- `tests/server/audit/service.test.ts`: sellers get the 404; the filters, valid, invalid, missing and repeated in the address; 50 and 51 entries. *(FR-6, 7)*
- `tests/server/notices/service.test.ts` and `route.test.ts`: organizations without attempts only give a channel; 415, 400, 503 and 204; no cache. *(FR-3, 4)*
- `tests/lib/notices.test.ts`: `visibleNotices` hides a dismissed one, and shows the next one of the same organization. *(FR-5)*
- `tests/server/tv/actions.test.ts`: turning the link off revalidates Settings and Audit. *(FR-9)*
- `tests/server/tv/session.test.ts`: for `/notices`, 503 when Auth cannot be reached, and the sign-in page when signed out. *(FR-4)*

### 5.3 Manual
Needs the local Supabase and `npm run dev`, with the seed.
1. As the owner, turn amounts off and create a TV link. Open it in a private window.
2. With an owner and a manager signed in on two browsers, on Goals with a number half typed, open `/tv?amounts=1` in the private window. Both get the notice in up to 5 seconds, the text typed stays, and the focus does not move.
3. Dismiss as the manager and reload: it stays away, and the owner still has it. Wait a minute, try again: it returns. Close the two browsers, but not the private window, try again, and sign in: the notice is there.
4. "See the audit": the attempts are listed, with all months, and the notice is gone. Turn off the link: the private window loses its numbers, the page says that there is no link, and the entry appears.
5. Create a new link and open it in the private window. Open TV mode signed in as the owner and repeat an attempt: the notice is in the corner, also in full screen. The TV of the link and a seller in TV mode show nothing, and numbers still update by themselves on both.
6. As the owner of Aurora, invite `manager@harbor.example` as a seller. In Harbor, create a TV link and make an attempt with it in another private window. As that manager, the notice of Harbor is on the page of the invitation, then on the pages of Aurora after accepting, and on "New organization". An attempt in Aurora does not show them anything.
7. Stop the Realtime container: the notice arrives in up to 65 seconds. Start it again.
8. As a seller: no "Audit" in the menu, and `/org/<id>/audit` is a 404.
9. At 375 px and 1280 px: no sideways scrolling, every button can be scrolled above the notice, and everything works with the keyboard. On a short page, such as an audit without entries, the notice is in the bottom right corner. With a screen reader (Narrator on Windows), a new notice is read once and the focus stays. The page says what it does not record.
10. Do one thing of each subject, and check the texts and the filters.

## 6. Risks and points of attention
- **Realtime of the project.** The remote project needs "Allow public access", as in S5a. Without it, the notice takes up to a minute.
- **Who knows the channel.** A manager who loses the role could still hear that something happened, without knowing what. Roles cannot change today.
- **`actor_id` is not readable any more.** `select *` on `audit_log` fails for clients. No code of the app reads the table today.
- **`use-tv-data.ts` changes.** Its rules stay in `tv-requests.ts`, which has tests; the connection has none, so step 5 checks it.
- **Counting on the page.** Filtering by a rare person reads the log of the organization from the newest entry. Enough for thousands of entries; an index by person can come later.
- **Order of the deploy.** The migration goes first. The current code works with it, and the new code does not work without it.

## 7. Out of scope
Story §6: recording more actions, other notices, email, text search, export, deleting old entries, demo entries, and the visual identity.

## 8. Critique resolution
**Round 1 (rev. 1, NEEDS_REVISION 4.2) → rev. 2**
- **C1** Fixed in §3.2: `asksAtOnce`, which only the notice uses.
- **C2** Fixed in §3.4, §3.5, §3.8 and §5.2: the rule of the proxy, and only 204 is a success.
- **C3** Fixed in §3.5 and §5.3 step 9.
- **C4** Fixed in §1.
- **C5** Fixed in §3.2, §3.5 and §3.7. A counter instead of a random id, which would need HTTPS.
- **C6** Fixed in §3.5 and §5.3 step 9.

**Round 2 (rev. 2, APPROVED 4.6) → rev. 3**
- **C7** Fixed in §5.3, steps 3 and 5.
- **C8** Fixed in §5.3, step 6.
- **C9** Fixed in §3.5.
