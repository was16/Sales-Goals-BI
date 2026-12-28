# Spec — TV mode (S5a)

> **Story:** [story-s5a-tv-mode.md](story-s5a-tv-mode.md) (approved by analysis, rev. 4)
> **Status:** IMPLEMENTED (approved in rev. 4, score 4.6, CONFORMANT, 2026-12-28), in round 3. Rev. 4 applies the two LOW findings of that round
> **Branch:** `feat/s5-tv-mode`
> **Complexity:** COMPLEX. 1 migration (1 table, 1 enum, 5 API functions, triggers on 9 tables), 1 new server module, 2 pages, 3 route handlers, 1 card in Settings, the first browser connection to Supabase Realtime. No new dependency.

---

## 1. Overview

A full-screen page shows the ranking and the company, asks the server for new numbers when the database announces a change, and celebrates goals. The TV gets in with a secret link and sees what Settings allows; a member gets in with their session and sees what their permissions allow. Both read the same calculation, in one SQL function, which leaves out whatever the caller may not have.

### 1.1 The calculation in SQL gives the same numbers as the dashboard

D26 repeats rules that exist in TypeScript. The SQL of §3.2 was run on 2026-12-28, in a transaction that was rolled back, against the local seed with 400 random scenarios: goals near the result, removed goals, days off, yearly dates, work on weekends, sales and full returns of today. `buildDashboard` and the SQL gave the same positions in the three orders, percentages, net amounts and goal of today in all 4,400 comparisons. No scenario had the goal of the company reached exactly today, so the fixed cases of §5.1 cover it.

### 1.2 Announcements

`realtime.send` writes a message in the same transaction as the change. Tested on 2026-12-28 with a signed-out client on a public channel: it arrived 149 ms after the commit, never after a rollback, and not on another channel. The message is empty, so the channel can be public. A private channel would need a signed-in user, which the TV does not have.

### 1.3 Why the page fetches data instead of refreshing itself

`router.refresh()` cannot tell "no network" from "no access", and a failed navigation can replace the page with the error page of the browser. The page calls a route handler with `fetch`, so it keeps the last numbers when the network fails (D20) and removes them when access ends (D9).

### 1.4 What is not affected

- **`public.dashboard`, `src/server/dashboard/` and their tests:** no change.
- **Webhook:** same behavior. Its signed-out client moves to a shared file.
- **Permissions:** no new value. One note changes.

## 2. Requirements

### 2.1 Functional

- **FR-1** Owners and managers choose the parts, the amounts and the order for the TV of the link. At least one part is on. *(D3, D4, D5, D25; AC3)*
- **FR-2** They create the link, which is shown once, replace it and turn it off, with a confirmation when a link exists. *(D5, D6, D7; AC1)*
- **FR-3** Opening the link stores the token in a cookie and goes to `/tv`. The cookie is renewed with every answer. *(D8; AC2)*
- **FR-4** `/tv` shows what Settings allows, without controls over the data. *(D1, D3; AC3)*
- **FR-5** `/tv/[orgId]` shows a member the parts of their permissions, with controls for the order and the amounts, kept in the address. The dashboard links to it. *(D1, D10; AC6)*
- **FR-6** Both show the current month: the company and the ranking, each with the month, today, and marks for goals reached. *(D2, D15, D16; AC9)*
- **FR-7** The database leaves out amounts and parts that the caller may not have. *(D11, D26; AC3, AC4)*
- **FR-8** An attempt to get hidden amounts is refused and recorded, at most once a minute. *(D24; AC17)*
- **FR-9** Every change of D17 is announced on the channel of the organization. The page then asks again, at most once every 2 seconds, and also every 60 seconds. *(D17, D18; AC5, AC7)*
- **FR-10** Goals reached while the page is open are celebrated, one at a time, for 8 seconds. *(D12, D13, D14; AC8)*
- **FR-11** Lost access removes the numbers; a lost connection keeps them with a notice. *(D9, D20; AC5, AC6, AC13)*
- **FR-12** Eight sellers per screen; with more, the pages alternate every 15 seconds. *(D21; AC14)*
- **FR-13** Full-screen button, and the screen kept on where the browser can. *(D22; AC14)*
- **FR-14** Changes to the settings and to the link are in `audit_log`. *(AC12)*

### 2.2 Non-functional

- **NFR-1 (access)** `tv_by_link` is the second and last function open to signed-out callers. It checks the hash of the token before anything else. *(D1, D11; AC10)*
- **NFR-2 (secrets)** The link and its hash never appear in `audit_log`, in Settings after creation, in the data of the page, or in the address of the TV. *(D7, D8; AC1, AC12)*
- **NFR-3 (writes first)** An announcement that fails never undoes a write. *(D19; AC11)*
- **NFR-4 (privacy of the channel)** Its name is a random UUID, and its messages are empty. *(D17; AC10)*
- **NFR-5 (exact numbers)** Percentages are cut, never rounded up, and compared by exact value. *(D11, D16; AC9)*
- **NFR-6 (accessibility)** Celebrations are in a status region, movement respects `prefers-reduced-motion`, and marks have text, not only color. *(AC15)*
- **NFR-7 (layout)** No scrolling at 1920×1080 and 1280×720 with 8 sellers; no sideways scrolling at 375 px. *(AC14)*

### 2.3 Constraints

- **CON-1** No admin key and no new dependency. The browser uses `@supabase/supabase-js`, already installed.
- **CON-2** Schema changes only through a migration, applied by the agent only to the local database.
- **CON-3** Current tokens of design only; the visual identity comes later (D23).
- **CON-4** Next.js 16: read the guides in `node_modules/next/dist/docs/` for route handlers, cookies and proxy before coding (`AGENTS.md`).

### 2.4 Extensions to the story

None.

## 3. Technical approach

### 3.1 Migration: `supabase/migrations/20261231120000_tv_mode.sql`

**Table**

```sql
create type public.tv_order as enum ('goal', 'net', 'sales');

create table public.tv_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  show_ranking boolean not null default true,
  show_company boolean not null default true,
  show_amounts boolean not null default false,
  ranking_order public.tv_order not null default 'goal',
  -- The name of the Realtime channel. Random, so that only open pages know it.
  channel uuid not null default gen_random_uuid(),
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  link_created_at timestamptz,
  last_refusal_at timestamptz,
  constraint tv_settings_show_something check (show_ranking or show_company),
  constraint tv_settings_link_has_a_date check ((token_hash is null) = (link_created_at is null))
);
```

A trigger `private.create_tv_settings` after insert on `organizations`, plus an insert for the existing ones, as `create_work_week` does. *(FR-1)*

**Audit constraint.** An attempt has no author and no token id:

```sql
alter table public.audit_log
  drop constraint audit_log_has_an_author,
  add constraint audit_log_has_an_author check (
    actor_id is not null or payload ? 'token_id' or action = 'tv.amounts_refused'
  );
```

**API functions.** All `security definer`, `set search_path = ''`. The first three start with `private.lock_organization`, which raises 42501 for sellers, non-members and unknown ids.

| Function | Does |
| --- | --- |
| `set_tv_settings(organization_id, show_ranking, show_company, show_amounts, ranking_order)` | SG026 when both parts are off. Saving the same values changes and logs nothing. Audit: `tv.settings_changed`, with the old and new values |
| `create_tv_link(organization_id, token_hash)` | Stores the hash and `now()`, and gives the channel a new UUID. Clears `last_refusal_at`. Audit: `tv.link_created`, payload `{"replaced": bool}` |
| `end_tv_link(organization_id)` | Clears the hash and date, new channel. Without a link, does nothing. Audit: `tv.link_ended` |
| `tv(organization_id, amounts boolean, ranking_order)` | For members. Uses `private.can` for `view_ranking` and `view_company_progress`; without both raises 42501 |
| `tv_by_link(token text, amounts boolean default false)` | For the link; granted to `anon` and `authenticated`. See below |

The entity of the audit entries is `tv_settings`, and its id is the one of the organization.

`tv` and `tv_by_link` return the numbers of §3.2 plus `organization` (name), `channel`, `ranking_order`, `amounts` (whether they are included) and `currency` (null without amounts). `tv` is `stable`; `tv_by_link` is `volatile`, because it writes the attempt.

```sql
-- in tv_by_link; settings is the row whose token_hash = private.hash_token(token)
if not found then
  return jsonb_build_object('status', 'unknown');
end if;
if amounts and not settings.show_amounts then
  -- Returned, not raised: an exception would undo the record.
  update public.tv_settings s set last_refusal_at = now()
  where s.organization_id = settings.organization_id
    and (s.last_refusal_at is null or s.last_refusal_at <= now() - interval '1 minute');
  if found then
    perform private.write_audit(settings.organization_id, 'tv.amounts_refused', 'tv_settings',
      settings.organization_id, '{}');
  end if;
  return jsonb_build_object('status', 'refused');
end if;
-- otherwise {"status": "ok", ...}, with amounts = settings.show_amounts
```

Without `amounts`, the caller gets what the settings allow, so normal use never counts as an attempt, even when a setting changes in between. The row lock of the update makes two simultaneous attempts record one. A null `token` or `amounts` is treated as unknown and false. *(FR-7, FR-8)*

**Announcements**

```sql
-- Only sends, so that the tests can replace it.
create function private.send_to_tv(channel uuid) returns void ...
  perform realtime.send('{}'::jsonb, 'changed', 'tv:' || channel::text, false);

create function private.announce(org_id uuid, channel uuid) returns void ...
  -- Once per transaction and organization.
  announced text := coalesce(current_setting('app.tv_announced', true), '');
begin
  if strpos(announced, org_id::text) > 0 then return; end if;
  perform set_config('app.tv_announced', announced || org_id::text, true);
  perform private.send_to_tv(channel);
exception when others then
  raise warning 'The TV was not told about a change: %', sqlstate;
end;
```

- All the functions of this part are `security definer`.
- `private.announce_change()` is a row trigger that takes `organization_id` from `new`, or from `old` in a delete, reads the channel and calls `announce`. No settings row means that the organization is being deleted, and nothing is sent. It is created `after insert or update or delete` on `sales`, `sale_returns`, `goals`, `work_weeks`, `calendar_dates`, `memberships` and `seller_permissions`.
- `organizations` has its own function, `private.announce_time_zone()`, because the column there is `id`. The trigger is `after update of time_zone ... when (old.time_zone is distinct from new.time_zone)`: every sale updates `sale_count` in that table.
- On `tv_settings`, `private.announce_tv_change()`, `after update of show_ranking, show_company, show_amounts, ranking_order, token_hash`, to `old.channel`, so that pages on the old channel ask again. A recorded attempt announces nothing.
- The seed inserts many rows per statement, so it announces a few times and not once per row. *(FR-9, NFR-3, NFR-4)*

**Access**

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `tv_settings` | Owners and managers, only `organization_id`, `show_*`, `ranking_order`, `link_created_at` | functions | functions | cascade |

RLS enabled, policy with `private.has_role(organization_id, 'manager')`, grant by column. `token_hash`, `channel` and `last_refusal_at` are not granted. Every new function: `revoke execute ... from public, anon, authenticated`, then the grants of the table above. The `private` ones get none.

### 3.2 The calculation: `private.working_days_left` and `private.tv_numbers`

`today` is a parameter, so tests can use fixed days. The callers pass `private.day_at(time_zone, now())`. This is the SQL that was run for §1.1:

```sql
create function private.working_days_left(org_id uuid, today date)
returns table (today_works boolean, days int)
language sql stable
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(today, date_trunc('month', today) + interval '1 month - 1 day', interval '1 day') d
  ),
  working as (
    select d.day
    from days d
    where coalesce(
      (select c.kind = 'work_day' from public.calendar_dates c
       where c.organization_id = org_id and c.effective_until is null and not c.repeats and c.day = d.day),
      (select false from public.calendar_dates c
       where c.organization_id = org_id and c.effective_until is null and c.repeats and c.day <= d.day
         and extract(month from c.day) = extract(month from d.day)
         and extract(day from c.day) = extract(day from d.day)),
      (select extract(isodow from d.day) = any (w.weekdays) from public.work_weeks w
       where w.organization_id = org_id order by w.effective_from desc limit 1)
    )
  )
  select coalesce(bool_or(w.day = today), false), count(*)::int from working w;
$$;

create function private.tv_numbers(
  org_id uuid, today date, with_ranking boolean, with_company boolean,
  with_amounts boolean, ranking_order public.tv_order
)
returns jsonb
language sql stable
set search_path = ''
as $$
  with month_sales as (
    select s.seller_id, s.sold_on as day, s.amount
    from public.sales s
    where s.organization_id = org_id and s.canceled_at is null
      and s.sold_on >= date_trunc('month', today)::date
      and s.sold_on < (date_trunc('month', today) + interval '1 month')::date
  ),
  month_returns as (
    select s.seller_id, r.sale_id, r.returned_on as day, r.amount
    from public.sale_returns r
    join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
    where r.organization_id = org_id and r.canceled_at is null
      and r.returned_on >= date_trunc('month', today)::date
      and r.returned_on < (date_trunc('month', today) + interval '1 month')::date
  ),
  month_net as (
    select v.seller_id, v.day, v.amount from month_sales v
    union all
    select v.seller_id, v.day, -v.amount from month_returns v
  ),
  full_returns as (
    select s.seller_id
    from public.sales s
    join public.sale_returns r
      on r.organization_id = s.organization_id and r.sale_id = s.id and r.canceled_at is null
    where s.organization_id = org_id and s.id in (select v.sale_id from month_returns v)
    group by s.id
    having sum(r.amount) = s.amount
      and max(r.returned_on) < (date_trunc('month', today) + interval '1 month')::date
  ),
  -- The company is the row without a seller.
  totals as (
    select m.id as seller_id, m.display_name as name,
      (select coalesce(sum(n.amount), 0) from month_net n where n.seller_id = m.id) as net,
      (select coalesce(sum(n.amount), 0) from month_net n where n.seller_id = m.id and n.day < today) as net_before,
      (select count(*) from month_sales v where v.seller_id = m.id)
        - (select count(*) from full_returns f where f.seller_id = m.id) as sale_count
    from public.memberships m
    where with_ranking and m.organization_id = org_id and m.role = 'seller'
    union all
    select null, null,
      (select coalesce(sum(n.amount), 0) from month_net n),
      (select coalesce(sum(n.amount), 0) from month_net n where n.day < today),
      (select count(*) from month_sales) - (select count(*) from full_returns)
    where with_company
  ),
  goals as (
    select t.*, g.target_amount as goal, t.net - t.net_before as day_net,
      -- What is left, in equal parts. The first ones get the cents that remain, so today rounds up.
      case when l.today_works and t.net_before < g.target_amount
        then ceil((g.target_amount - t.net_before) * 100 / l.days) / 100
      end as day_goal
    from totals t
    cross join private.working_days_left(org_id, today) l
    left join public.goals g
      on g.organization_id = org_id and g.period = date_trunc('month', today)::date
      and g.seller_id is not distinct from t.seller_id
  ),
  ranked as (
    select g.*,
      case ranking_order
        when 'net' then g.net
        -- 40 decimals tell apart any two percentages of amounts with cents.
        when 'goal' then g.net::numeric(60, 40) / g.goal
        when 'sales' then g.sale_count
      end as value
    from goals g
  ),
  shown as (
    select r.seller_id, r.name,
      case when r.value is not null then rank() over (
        partition by r.seller_id is null order by r.value desc nulls last
      ) end as position,
      jsonb_build_object(
        'sale_count', r.sale_count,
        -- div drops the rest, so 100 means that the goal was reached.
        'month', case when r.goal is not null then jsonb_build_object(
          'percent', div(r.net * 10000, r.goal) / 100, 'reached', r.net >= r.goal
        ) end,
        'day', case when r.day_goal is not null then jsonb_build_object(
          'percent', div(r.day_net * 10000, r.day_goal) / 100, 'reached', r.day_net >= r.day_goal
        ) end
      ) || case when with_amounts then jsonb_build_object('amounts', jsonb_build_object(
        'net', r.net, 'goal', r.goal, 'day_net', r.day_net, 'day_goal', r.day_goal
      )) else '{}' end as numbers
    from ranked r
  )
  select jsonb_build_object(
    'day', today,
    'is_working_day', (select l.today_works from private.working_days_left(org_id, today) l),
    'company', (select s.numbers from shown s where s.seller_id is null),
    'ranking', case when with_ranking then (
      select coalesce(jsonb_agg(
        s.numbers || jsonb_build_object('key', md5(s.seller_id::text), 'name', s.name, 'position', s.position)
        order by s.position nulls last, s.name collate "en-x-icu", s.seller_id
      ), '[]')
      from shown s where s.seller_id is not null
    ) end
  );
$$;
```

- The goal of today follows D16: null on a day off, without a goal, and when the goal was reached before today, which includes a reopened month.
- `sale_count` is the number that the order by sales uses: sales returned in full do not count (S4a D3).
- `key` is a hash of the membership id: stable, and useless in any other function.
- With `with_amounts` false, the `amounts` objects do not exist, so nothing downstream can show them.

**Rollback SQL** (kept here only):

```sql
drop trigger announce_change on public.sales;
drop trigger announce_change on public.sale_returns;
drop trigger announce_change on public.goals;
drop trigger announce_change on public.work_weeks;
drop trigger announce_change on public.calendar_dates;
drop trigger announce_change on public.memberships;
drop trigger announce_change on public.seller_permissions;
drop trigger announce_time_zone on public.organizations;
drop trigger create_tv_settings on public.organizations;
drop function public.tv_by_link(text, boolean), public.tv(uuid, boolean, public.tv_order),
  public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  public.create_tv_link(uuid, text), public.end_tv_link(uuid),
  private.tv_numbers(uuid, date, boolean, boolean, boolean, public.tv_order),
  private.working_days_left(uuid, date);
-- Its own trigger goes with it, so the functions of the triggers come after.
drop table public.tv_settings;
drop function private.create_tv_settings(), private.announce_change(),
  private.announce_time_zone(), private.announce_tv_change(),
  private.announce(uuid, uuid), private.send_to_tv(uuid);
drop type public.tv_order;
-- The old constraint does not accept attempts without an author.
delete from public.audit_log where action = 'tv.amounts_refused' and actor_id is null;
alter table public.audit_log
  drop constraint audit_log_has_an_author,
  add constraint audit_log_has_an_author check (actor_id is not null or payload ? 'token_id');
```

### 3.3 `src/server/supabase/public.ts`

`createPublicClient()`: the signed-out client that `src/server/webhooks/service.ts:60-65` creates today. The webhook and the TV use it. The TV never sends the session of the browser to `tv_by_link`.

### 3.4 `src/server/tv/`

- **`schema.ts`** — the settings form (checkboxes, order; refuses both parts off with "Show the ranking, the company, or both."), the form with only the organization id, `tokenSchema` (43 characters of base64url), `viewSchema` for the address of a member (`order` defaults to `goal`, `amounts` is true only for `"1"`; anything else is the default), and the schema of the SQL answer as a union by `status`.
- **`service.ts`**
  - `getTvSettings(organizationId)`, `saveTvSettings`, `createTvLink`, `endTvLink`: `requireManager` first. `createTvLink` uses `createToken` and `hashToken`, and returns `new URL("/tv/open/" + token, env().SITE_URL)`.
  - `getTv(organizationId, view)`: `requireAnyPermission` with `view_ranking` and `view_company_progress`; 42501 becomes `notFound()`, as in `getDashboard`.
  - `getTvByLink(token)`: the numbers, or null for a missing, malformed, unknown or ended link.
  - `reportAmountsRequest(token)`: calls `tv_by_link` with `amounts: true` and ignores the answer.
- **`cookie.ts`** — the name `tv_token` and its options: `httpOnly`, `sameSite: "lax"`, `secure` when `SITE_URL` is https, `path: "/tv"`, 400 days.
- **`actions.ts`** — save, create and end, in the style of `src/server/integrations/actions.ts`.

### 3.5 Routes

| Route | Does |
| --- | --- |
| `src/app/tv/open/[token]/route.ts` (GET) | A well-formed token goes to the cookie, valid or not; a malformed one deletes the cookie, with the same `path`, without which the browser would keep it. Redirects to `/tv`, with `Referrer-Policy: no-referrer` and `Cache-Control: no-store` |
| `src/app/tv/page.tsx` | With `?amounts=1`: `reportAmountsRequest`, then a redirect to `/tv`, so that the later requests of the page do not repeat the attempt. Otherwise the first answer from the cookie, and `TvScreen`. If the server fails to read it, the page starts without numbers and with "Reconnecting", and not with `error.tsx`, which needs a click |
| `src/app/tv/data/route.ts` (GET) | JSON with the numbers and the renewed cookie, or 404. With `?amounts=1`, also calls `reportAmountsRequest`; the page itself never sends it |
| `src/app/tv/[orgId]/page.tsx` | The first numbers of a member, and `TvScreen` with the controls |
| `src/app/tv/[orgId]/data/route.ts` (GET) | JSON, 404 without access, or 503 without an answer from Auth |

Data answers have `Cache-Control: no-store`. Pages have `robots: noindex`. No page of `/tv` uses the layout of `/org/[orgId]`.

`src/server/supabase/session.ts`: `/tv` and `/tv/data` join `PUBLIC_PATHS`, and paths that start with `/tv/open/` are public. `/tv/[orgId]` and its data are not, so a signed-out request is redirected to the sign-in page. A failure to reach Auth must not look like signing out *(FR-11)*. When `getClaims` gives no user with an error for which `isAuthRetryableFetchError` is true, the proxy answers 503 on `/tv/<id>/data`, instead of redirecting; other paths keep today's behavior. The proxy lets a request reach the route only after it has found the user, so when `getUser` returns null there, the cause is a failure in between: the route calls `getUser` before `getTv`, which would redirect, and answers 503 too. If the session did end, the proxy redirects the next request. `getUser` does not change, because the sign-in pages use it.

`open` and `data` cannot be the id of an organization, which is a UUID.

### 3.6 `src/app/tv/`, in the browser

- **`tv-screen.tsx`** — client component. Gets the first answer (`ok` with the numbers, `no_access` or `failed`), the address of the data, the URL and publishable key of Supabase, and the controls of a member. The parent gives it a `key` with the order and amounts, so a change of view starts again and celebrates nothing.
- **`use-tv-data.ts`** — keeps the last numbers and whether the last answer was `ok`, `no_access` or `failed`:
  - asks when the channel announces, when the channel connects or reconnects, when the tab becomes visible, and every 60 seconds;
  - the client has `persistSession`, `autoRefreshToken` and `detectSessionInUrl` off: it never has a session;
  - one request at a time, at least 2 seconds between the start of two; an announcement in the meantime makes one more request afterwards, so the last change is never lost;
  - `fetch(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) })`;
  - 200 → `ok`, new numbers. 404 or a redirect (signed out) → `no_access`, and the numbers are removed. Network error, timeout or 5xx → `failed`: the numbers stay, with "Reconnecting";
  - a new `channel` in the data → leaves the old channel and joins the new one. Without data, it keeps asking every 60 seconds, so that access given back returns by itself.
- **`src/lib/celebrations.ts`** — pure function `nextCelebrations(memory, data)`, which returns the new memory and the list to show. The memory has the day, the goals seen in the last answer, and the goals already reached or celebrated in this period.
  - Celebrates a goal that was in the last answer as not reached, is reached now, and was never reached in the memory.
  - The first answer, and the first one of a new day, only fill the memory. So does a seller or a part that was not in the last answer.
  - With the month and the day of the same seller or company, returns only the month, and remembers both.
  - Sellers in the order of the ranking, then the company.
  - `no_access` clears the memory, so the answer after it only fills it again. `failed` keeps it, so a goal reached during a lost connection is celebrated when it comes back, on the same day.
- **`src/lib/tv-requests.ts`** — the decisions of the hook as pure functions: what an answer means (`ok`, `no_access`, `failed`), and when the next request can start.
- **`celebration.tsx`** — the queue, 8 seconds each, over the page. Text: "Ana reached the goal of the month!", "Ana reached today's goal!", "The company reached …". A `role="status"` region that is always in the page gets the text. The entrance uses `motion-safe:`. Lost access empties the queue.
- **`ranking.tsx`, `company.tsx`** — for each row: position, name, bar and percentage of the month, "Goal reached", and today: "Today 45.00%" or "Today's goal reached". With amounts, also the net and the goal, of the month and of today. With the order by sales, the number of sales. Without a goal: "No goal". On a day off, the company says "Today is a day off". Eight rows per page, and "Page 1 of 2" when there are more.
- **`controls.tsx`** — for a member: links for the order and for "Show amounts" / "Hide amounts", and "Back to the dashboard". For both: "Full screen", hidden while in full screen or when the browser has none.
- **Layout:** from 1024 px wide, the page takes exactly the height of the screen (`h-dvh`), the rows share the height, and the text grows with the screen (`clamp`). Below that, normal flow. Long names are cut with an ellipsis on large screens and wrap on small ones.
- **Screen on:** `navigator.wakeLock` when it exists, asked again when the tab becomes visible; a refusal is ignored.
- **Messages:** link without access: "This TV link does not work anymore. Ask an owner or manager for a new one." Member without access: "You no longer have access to this page.", with a link to the start page.

### 3.7 Settings and dashboard

- Card "TV mode" in `settings/page.tsx`, with `tv-forms.tsx`: checkboxes "Ranking", "Company progress" and "Show amounts of money" (note: "Off, the link gets only percentages."), and the order. Below, the link: "There is no link." or "Link created on Dec 28, 2026." (UTC, as in Integrations), with "Create link" or "Create a new link" and "Turn off". Confirmation with `window.confirm`, as in `token-forms.tsx`. The new link appears once in a `CopyField`, with "Copy it now: it will not be shown again. Anyone with it can open the TV."
- Dashboard: a "TV mode" link at the top, for who has one of the two permissions.
- `src/lib/permissions.ts`: the note of "Ranking" becomes "The totals and goals of every seller, also of today in TV mode."

### 3.8 Documentation

- `README.md` and the commands of `CLAUDE.md`: `npm run test:parity`.
- `README.md`: feature; how TV mode works; `:119-121`, two functions open to signed-out callers; the exception of D26 next to "Business rules on the server"; the deploy needs public Realtime channels.
- `docs/PROJECT_BRIEF.md`: S5 split in S5a and S5b, `tv_settings` in the data model, and the TV in the roles.

### 3.9 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20261231120000_tv_mode.sql` | new | FR-1, 2, 6–9, 14 |
| `src/types/database.ts` | generated | — |
| `src/server/supabase/public.ts`, `src/server/webhooks/service.ts` | new, changed | FR-7 |
| `src/server/supabase/session.ts` | changed | FR-3, 4, 11 |
| `src/server/tv/{schema,service,actions,cookie}.ts` | new | FR-1–5, 8 |
| `src/lib/celebrations.ts`, `src/lib/tv-requests.ts` | new | FR-9, 10, 11 |
| `src/app/tv/page.tsx`, `data/route.ts`, `open/[token]/route.ts` | new | FR-3, 4, 8 |
| `src/app/tv/[orgId]/page.tsx`, `data/route.ts` | new | FR-5 |
| `src/app/tv/{tv-screen,ranking,company,celebration,controls}.tsx`, `use-tv-data.ts` | new | FR-6, 9–13 |
| `src/app/org/[orgId]/settings/page.tsx`, `tv-forms.tsx` | changed, new | FR-1, 2 |
| `src/app/org/[orgId]/dashboard/page.tsx`, `src/lib/permissions.ts` | changed | FR-5 |
| `supabase/tests/tv.test.sql`, `tenant_isolation.test.sql` | new, changed | §5 |
| `tests/server/tv/*.test.ts`, `tests/lib/{celebrations,tv-requests}.test.ts`, `tests/server/dashboard/view.test.ts` | new, changed | §5 |
| `tests/db/tv-parity.test.ts`, its SQL and `vitest.db.config.mts`; `vitest.config.mts`, `package.json` (script only), `.github/workflows/ci.yml` | new, changed | §5.2 |
| `README.md`, `CLAUDE.md` (command), `docs/PROJECT_BRIEF.md`, `docs/specs/README.md` | changed | §3.8 |

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-2, NFR-2 | 5.1, 5.3, 5.5 |
| AC2 | FR-3 | 5.3, 5.5 |
| AC3 | FR-1, FR-4, FR-7 | 5.1, 5.3, 5.5 |
| AC4 | FR-7 | 5.1, 5.5 |
| AC5 | FR-9, FR-11 | 5.1, 5.4, 5.5 |
| AC6 | FR-5, FR-11 | 5.1, 5.3, 5.5 |
| AC7 | FR-9 | 5.1, 5.4, 5.5 |
| AC8 | FR-10 | 5.4, 5.5 |
| AC9 | FR-6, NFR-5 | 5.1, 5.2, 5.4 |
| AC10 | NFR-1, NFR-4 | 5.1 |
| AC11 | NFR-3 | 5.1 |
| AC12 | FR-14, NFR-2 | 5.1 |
| AC13 | FR-11 | 5.3, 5.4, 5.5 |
| AC14 | FR-12, FR-13, NFR-7 | 5.5 |
| AC15 | NFR-6 | 5.5 |
| AC16 | all | CI, 5.2 |
| AC17 | FR-8 | 5.1, 5.3, 5.5 |

## 5. Test plan

### 5.1 `supabase/tests/tv.test.sql` and `tenant_isolation.test.sql` (pgTAP)

CI starts only Postgres, without the Realtime service. So the tests replace `private.send_to_tv` inside their transaction by one that writes to a table of the test, and never depend on `realtime.messages`. The real `private.announce` runs. The file is a single transaction, so each test of an announcement first clears `app.tv_announced`.

**Numbers**, with fixed days passed to `private.tv_numbers` *(FR-6, NFR-5)*:
- goal 22,000.00 with 22 working days left: goal of today 1,000.00, and selling exactly that is "reached", 100%;
- a goal that does not divide: today rounds up to the cent, and one cent less is 99.99% and not reached;
- day off, no goal, reached before today, reopened by a return of today: no goal of today;
- month reached today: month and day reached, for a seller and for the company;
- extra working day on a weekend, yearly date, removed date, last working day;
- negative net; ties share a position; no goal comes last; two percentages that differ only after many decimals are not a tie; the order by sales ignores full returns;
- the same scenario with and without amounts gives the same percentages, positions and marks.

**Access** *(FR-1, 2, 5, 7; NFR-1, 2)*:
- owner and manager change settings and link; seller, non-member and signed-out caller get 42501; direct writes, and reads of `token_hash` and `channel`, are refused; a seller reads no row;
- new and existing organizations have the defaults; both parts off is SG026;
- the link without amounts: the text of the whole answer has no key `amounts`, no currency, and none of the amounts of the scenario; a part turned off is null;
- a replaced, ended, unknown, empty and null token is "unknown"; the link of A only returns A;
- `tv` with only the ranking, only the company, and neither; a member of B gets 42501;
- exactly two functions open to `anon`: `record_webhook_sale` and `tv_by_link`.

**Attempts** *(FR-8)*: refused, one entry, no second entry within a minute, another one after it; no entry with amounts on, nor in a normal call; the entry has no token or hash; it announces nothing.

**Announcements** *(FR-9, NFR-3, 4)*: one for each change of D17; none for `sale_count` alone; one for many rows in a transaction, and one for each organization; a change in A only goes to the channel of A; link changes go to the old channel, and the channel is new afterwards; with `private.send_to_tv` replaced by one that raises, a sale and a change of time zone are still recorded.

**Audit** *(FR-14)*: settings with old and new values, link created, replaced and ended; saving the same values adds nothing.

### 5.2 The two calculations together: `tests/db/tv-parity.test.ts` and `tests/server/dashboard/view.test.ts`

- A Vitest file runs the check of §1.1 again, so a rule that changes on one side only makes it fail *(AC9, R8)*. It sends one SQL script to the local database, with `docker exec -i supabase_db_sales-goals-bi psql -U postgres -v ON_ERROR_STOP=1 -qAt`, and a `maxBuffer` of 64 MB, in a transaction that ends in `rollback`. The script returns, for each case, the answers of `public.dashboard` and of `private.tv_numbers` in the three orders. It calls `dashboard` as the owner, and also as each seller, with their claims: only `own` has the net before today of a seller. The test gives these answers to the real `buildDashboard` and compares, for the company and for every seller:
  - net, percentages and positions: always;
  - goal of today: on a working day with the status `open`;
  - no goal of today in the other cases of D16, and both goals reached when the status is `reached_today` on a working day.
- Cases:
  - the seed as it is, in both organizations, on the real day;
  - 60 random scenarios with a fixed `setseed`, plus one where the company and a seller reach the month today, and one reopened by a return of today. For these, the day is fixed on the 15th of the month before the last sale of the seed: the transaction replaces `private.day_at` by a function that returns it, and first deletes the sales and returns after it. So the status `reopened`, which cannot exist on the first or last day of a month, does not depend on when CI runs.
  - The 15th can be a day off, and the seed only has goals for 2026 and 2027. So the two special cases set their own calendar, in which that day works, and their own goals.
  - The test asserts that `open` and `reached_today` on a working day, `reopened`, and a day off all appeared among the fixed-day cases.
- `npm test` does not include `tests/db/`, because that job has no database. A new script `npm run test:parity` runs it, with its own Vitest configuration, and the job "Migrations, seed and RLS tests" of CI calls it after `npm run test:db`.
- The fixed cases of 5.1 that the dashboard also defines (even division, remainder of cents, last working day, ties) exist with the same numbers in `view.test.ts`; the missing ones are added. *(R8)*

### 5.3 `tests/server/tv/` (Vitest)

- Schemas: both parts off; unknown order; malformed tokens; the address of a member with invalid values falls back to the defaults.
- Service, with a fake client as in `tests/server/dashboard/service.test.ts`: managers only; the token goes to the database only as a hash when created; the link has `SITE_URL`; "unknown" becomes null; 42501 becomes 404.
- Routes: `open` sets the cookie with its options, deletes it with the same path, and redirects without the token; `data` renews it, is 404 without access, and reports `?amounts=1`; `/tv?amounts=1` reports once and redirects.
- Session: `/tv`, `/tv/data` and `/tv/open/x` are public; `/tv/<uuid>` and its data are not. With Auth out of reach, the data of a member is 503 and other pages still redirect; without a session, it redirects. The route answers 503 when `getUser` returns null.

### 5.4 `tests/lib/celebrations.test.ts` and `tests/lib/tv-requests.test.ts`

First answer; reached month and day; both at once; two sellers; same names with different keys; undone and reached again; new day and new month; part or seller that appears; goal lowered; nothing changed; after `no_access`; after `failed`.

Requests: each status, a redirect, a timeout and a network error; the first one starts at once; two announcements within 2 seconds make one request, at the right time; one that arrives during a request makes another afterwards.

### 5.5 Manual (run by the agent in a real browser, then available to the user)

1. As the manager of Aurora, create the link in Settings. Open it in a private window: `/tv`, no secret in the address, percentages only. Close and open `/tv` again.
2. Search the source of the page and the data answers for amounts: none. Turn amounts on: they appear without touching the TV, in up to 5 seconds.
3. Record, cancel and return a sale by hand, and send one by the webhook; change a goal and a day off. Each one appears in up to 5 seconds.
4. Take a seller to the goal of the day, and then of the month: celebrations, marks, and none after reloading. Two sellers at once: one after the other.
5. Open `/tv?amounts=1` with amounts off: nothing changes, and `audit_log` has one entry.
6. Replace the link, and then turn it off: the open TV loses its numbers.
7. Signed in, as owner and as a seller with one of the permissions: controls, address, reload. Remove the permission, and sign out in another tab.
8. Stop the app server, wait for "Reconnecting", start it again. Stop Realtime: changes arrive within 65 seconds.
9. Ten temporary sellers: two pages. 1920×1080, 1280×720 and 375 px. Full screen, keyboard, reduced motion.
10. Remove the temporary data with `npx supabase db reset`.

## 6. Risks and points of attention

- **R1–R9** of the story.
- **Order of the deploy:** the migration goes first; the current app keeps working with it.
- **Realtime in production:** public channels must be allowed in the settings of the project. Without them, the page updates every 60 seconds.
- **`en-x-icu`** is used to sort names as the app does. It exists in the image of Supabase; tested locally.
- **The token is in the path of `/tv/open/…`,** so it can stay in the browser history and in server logs, as the invitation links do. Turning the link off ends it.

## 7. Out of scope

As in the story §6: the pop-up and the audit page (S5b), more than one link, charts, sound, and the visual identity.

## 8. Critique resolution

**Round 1 (NEEDS_REVISION, 4.2)**
- C1 → §3.1: `announce_time_zone`, for `organizations`, and the rollback.
- C2 → §3.1 and §5.1: `send_to_tv`, replaced by the tests; the setting is cleared before each one.
- C3 → §5.2: a test that runs both real calculations on the seed and on random scenarios, also in CI.
- C4 → §3.5: 503 on the data of a member when Auth is out of reach, with a test in §5.3.
- C5 → §3.5 and §3.6: the first answer has three states.
- C6 → §3.5: reported on both addresses.
- C7 → §3.1: only the time zone is announced.
- C8 → §3.5 and §3.6.
- C9 → §3.6 and §5.4: the memory after each kind of answer, and `tv-requests.ts`.

**Round 2 (NEEDS_REVISION, 4.4, CONFORMANT)**
- C10 → §5.2: the random and special cases run on a fixed day.
- C11 → rollback in a new order.
- C12 → §5.2: one call for each seller, with `own`.
- C13 → §5.2: user, `ON_ERROR_STOP` and `maxBuffer`.
- C14 → §3.5: `getUser` does not change; the route answers 503.

**Round 3 (APPROVED, 4.6, CONFORMANT)**
- C15 → §5.2: calendar and goals of the special cases, and the final assertion.
- C16 → §3.5 and §5.3.
