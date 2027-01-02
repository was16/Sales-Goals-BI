# Spec — A faster app

> **Story:** [story-performance.md](story-performance.md) (approved by analysis, rev. 4)
> **Status:** APPROVED (rev. 3, score 4.9, 2027-01-02). Approved in round 2; rev. 3 only settles its LOW finding
> **Branch:** `feat/performance`
> **Complexity:** STANDARD. 1 migration (2 helpers, 1 policy, 1 function), no new route, no new dependency, no new table.

---

## 1. Overview

Four independent parts. The database decides once for each query what the person can read, instead of once for each row. The charts and the Supabase client of the browser leave the first download. Links that only repeat the same page are not asked for in advance, `/` loses a step, and hidden tabs stop asking every minute. The TV of the secret link stops touching the session.

### 1.1 What was proved

On 2027-01-02, in a throwaway copy of the local database (Postgres 17.12, PostgREST 16.8) with the volume of D3, except the blocked attempts. Medians are in §2 of the story.

| Question | Result |
| --- | --- |
| Policy of §3.1 | The counts of rows of every list were the same as before, for owner and seller. The slowest list went from 714 to 90 ms |
| `audit_entries` of §3.2 | Every filter in up to 45 ms. The worst was 777 ms |
| Is the shorter check of the day always the same? | Yes: 598 time zones, every day from 2000 to 2037, 8.3 million cases near the limits (round 2 of the analysis) |
| Does the browser ask again for a file that failed? | Yes. The Turbopack runtime of the build tries twice and then forgets it, so the next `import()` asks again. Read in the built file, not tried |
| Can the app be measured with another database without a new build? | Yes: `env()` reads `process.env` when the server starts (`src/server/env.ts:13-15`), and the browser gets the address from the page |

## 2. Requirements

### 2.1 Functional
- **FR-1** The policy of `sales` reads the memberships of the person once for each query, with the same result. *(D6, AC4, AC6)*
- **FR-2** The audit decides the access once for each call, and works out the day only near the edges of the period. *(D7, AC5)*
- **FR-3** The charts load after the dashboard, without moving it, and a failure stays inside their card. *(D4, AC2, AC3)*
- **FR-4** The Supabase client loads only for announcements. Everything else starts with the page, and a failed load is tried again. *(D5, AC2, AC3a)*
- **FR-5** No request every minute in a hidden tab. *(D10, D11, AC9)*
- **FR-6** Only links to other pages are asked for in advance. *(D8, AC7)*
- **FR-7** `/` goes straight to the first page of the person. *(D9, AC8)*
- **FR-8** The addresses of the TV of the link do not touch the session. *(D12, AC10, AC11)*
- **FR-9** Documentation and measures. *(AC1, AC13)*

### 2.2 Non-functional
- **NFR-1** 300 ms for each page with the volume of D3, and 330 KB for the dashboard. *(D2, D3, AC1, AC2)*
- **NFR-2** Both languages, both themes, 360, 1024 and 1440 px for what changes on the dashboard. *(AC3)*

### 2.3 Constraints
- **CON-1** No new runtime dependency, and no weaker check of access. *(D13)*
- **CON-2** The numbers do not change. *(AC12)*
- **CON-3** `supabase/tests/attempts.test.sql` and `tenant_isolation.test.sql` only gain tests. Their current assertions stay as they are, with one exception: the exact list of the functions of `private` that `authenticated` can execute (`attempts.test.sql:218-221`) gets the two names of §3.1, and nothing else. *(AC4, AC6)*

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 Policy of `sales` (FR-1)

Migration `supabase/migrations/20270107120000_performance.sql`.

```sql
-- The organizations where the person is at least a manager. For policies of tables with many rows:
-- a subquery without columns of the row runs once for each query.
create function private.managed_organizations() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id from public.memberships m
  where m.user_id = auth.uid() and m.role >= 'manager';
$$;

create function private.own_memberships() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.memberships m where m.user_id = auth.uid();
$$;

revoke execute on function private.managed_organizations(), private.own_memberships()
  from public, anon, authenticated;
grant execute on function private.managed_organizations(), private.own_memberships() to authenticated;

alter policy "Owners and managers read all sales, sellers their own" on public.sales
  using (
    organization_id in (select private.managed_organizations())
    or seller_id in (select private.own_memberships())
  );
```

It is the same "or" as today: `has_role(organization_id, 'manager')` and `is_self(seller_id)` only depend on the memberships of the caller, and neither column can be null. The other policies and the triggers of `sales` do not change. `has_role` and `is_self` stay, because other policies and functions use them.

### 3.2 Audit (FR-2)

`create or replace function private.audit_entries`, with the same signature and grants. Only these lines change:

```sql
declare
  -- The rule of private.can_read_entry, decided once. Keep both equal: audit.test.sql compares them.
  reads_own_attempts boolean := private.has_role(audit_entries.organization_id, 'owner');
…
    -- instead of private.can_read_entry(l.organization_id, l.action, l.actor_id)
    and (reads_own_attempts
      or l.action not in ('access.refused', 'tv.amounts_refused')
      or l.actor_id is distinct from auth.uid())
…
    -- The first two use the index. The last two are exact, also where midnight happens twice in a
    -- year. They only work out the day of entries up to one full day from the edges.
    and (from_day is null or l.created_at >= (from_day - 1)::timestamp at time zone zone)
    and (to_day is null or l.created_at < (to_day + 2)::timestamp at time zone zone)
    and (from_day is null
      or l.created_at >= (from_day + 2)::timestamp at time zone zone
      or private.day_at(zone, l.created_at) >= from_day)
    and (to_day is null
      or l.created_at < (to_day - 1)::timestamp at time zone zone
      or private.day_at(zone, l.created_at) <= to_day)
```

The function already refuses who is not at least a manager before reading, so what is left of `can_read_entry` is the difference between owner and manager.

### 3.3 Charts (FR-3)

- New `src/app/org/[orgId]/dashboard/chart-legend.tsx`, without Recharts: the samples of lines and bars, the two legends, their styles (`ACCUMULATED_LINE`, `PACE_LINE`, `GOAL_MARK`) and `CHART_HEIGHT`.
- `charts.tsx` keeps what needs Recharts: the two plots, without legend and without the frame with the height. It is the only file that imports `recharts`.
- `chart-card.tsx` shows the legend and the frame at once, and the plot inside the frame with `next/dynamic`:

```tsx
const DailyPlot = dynamic(() => import("./charts").then((charts) => charts.DailyPlot), { ssr: false });
const AccumulatedPlot = dynamic(() => import("./charts").then((charts) => charts.AccumulatedPlot), { ssr: false });
```

  The frame has the height of today (`relative h-64 xl:h-auto xl:min-h-40 xl:flex-1`) with absolute content, so nothing moves when the plot comes.
- Around the plot, a small error boundary (a class, which React requires) shows, inside the same frame, "The chart could not load. The table has the same numbers." / "Não foi possível carregar o gráfico. A tabela tem os mesmos números." It is reset when the person changes the view. A new try needs the page to be reloaded, because React remembers the failure.

### 3.4 Live updates (FR-4, FR-5)

`src/lib/live.ts`, with the same parameters and result. `use-tv-data.ts` and `attempt-notices-client.tsx` do not change.

```ts
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let isLoading = false;
let wantedTopics = topics;

/** Only announcements need the client. Without it, the page still asks every minute. */
async function connect() {
  if (client || isLoading || wantedTopics.length === 0) return;
  isLoading = true;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    if (!isOpen) return;
    client = createClient(url, key, { /* the options of today */ });
    listen(wantedTopics);
  } catch {
    // Tried again at the next minute, or when the tab returns.
  } finally {
    isLoading = false;
  }
}
```

- `listen(nextTopics)` remembers them in `wantedTopics`. Without a client it calls `connect()` and returns.
- The interval of a minute does nothing while `document.visibilityState` is `hidden`. Otherwise it asks and calls `connect()`.
- Returning to the tab asks, as today, and calls `connect()`.
- The channels stay open in a hidden tab, so an announcement still asks at once. If the connection drops while the tab is hidden, the Supabase client only connects again when the person returns, and returning asks at once.
- `close()` also works before the client exists.

### 3.5 Links and forms (FR-6)

`prefetch={false}` on:

| File | What |
| --- | --- |
| `src/components/month-nav.tsx` | The three links of months. Dashboard, sales and goals use it |
| `src/app/org/[orgId]/dashboard/team-goals.tsx` | Orders and direction |
| `src/app/org/[orgId]/sales/page.tsx` | Filter form, tabs of the list, "Clear", rows, pages |
| `src/app/org/[orgId]/audit/page.tsx` | Filter form, pages |
| `src/app/tv/controls.tsx` | Orders and amounts |
| `src/app/org/[orgId]/organization-switcher.tsx` | The organizations |

The menu, the tabs of Settings, "TV mode", "Back to the dashboard" and the other links to another page do not change.

### 3.6 First page (FR-7)

`src/app/page.tsx`: `redirect(oldest ? landingPage(oldest.id, oldest.permissions) : "/onboarding")`. `listMyOrganizations` already gives the permissions.

### 3.7 TV of the link (FR-8)

- `src/server/supabase/session.ts`: `isTvOfLink(pathname)` is true for `/tv`, `/tv/data` and what starts with `/tv/open/`. They leave `PUBLIC_PATHS` and are answered first, before the client of Supabase is created:

```ts
if (isTvOfLink(request.nextUrl.pathname)) {
  // The root layout cannot see the address, and reading the session there would renew it without saving it.
  const headers = new Headers(request.headers);
  headers.set(NO_SESSION_HEADER, "1");
  return NextResponse.next({ request: { headers } });
}
```

- `src/server/language.ts`: `getPageLanguage` gives `getBrowserLanguage()` when the request has that header (`x-no-session`), and does not call `getUser`. The constant lives in `src/lib/no-session.ts`.
- Someone who sends the header by themselves to another page only gets the texts of the root layout in the language of their own browser. It gives no access, and no check reads it.
- `/tv/[orgId]`, `/tv/[orgId]/data`, `/tv/open` without a token and everything else go on as today.

### 3.8 Data access

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `sales` | as today, decided once for each query | as today | as today | as today |
| `sale_items`, `sale_returns`, `sale_return_items` | as today, through `sales` | as today | as today | as today |

**Rollback SQL** (kept here only):

```sql
begin;
alter policy "Owners and managers read all sales, sellers their own" on public.sales
  using (private.has_role(organization_id, 'manager') or private.is_self(seller_id));
drop function private.managed_organizations();
drop function private.own_memberships();
-- create or replace function private.audit_entries: the whole statement of
-- 20270106120000_blocked_attempts.sql, lines 287 on, which does not change grants.
commit;
```

The implementation runs it over the throwaway copy and compares the catalog with the one before the migration.

### 3.9 Files

| File | New/changed | Why |
| --- | --- | --- |
| `supabase/migrations/20270107120000_performance.sql` | new | FR-1, FR-2 |
| `src/app/org/[orgId]/dashboard/{chart-card,charts}.tsx`, `chart-legend.tsx` | changed, new | FR-3 |
| `src/texts/dashboard.tsx` | changed | FR-3, one sentence |
| `src/lib/live.ts` | changed | FR-4, FR-5 |
| The six files of §3.5 | changed | FR-6 |
| `src/app/page.tsx` | changed | FR-7 |
| `src/server/supabase/session.ts`, `src/server/language.ts`, `src/lib/no-session.ts` | changed, new | FR-8 |
| `supabase/tests/{sales,audit,attempts}.test.sql` | changed | §5.2 |
| `tests/lib/live.test.ts`, `tests/bundles.test.ts`, `tests/app/home.test.ts` | new | §5.3 |
| `tests/server/language.test.ts`, `tests/server/tv/session.test.ts` | changed | §5.3 |
| `README.md`, `docs/PROJECT_BRIEF.md` | changed | FR-9 |

`src/types/database.ts` does not change: the new functions are in `private`.

README: in "TV mode", that the question of every minute waits while the tab is hidden, that a hidden tab without connection hears nothing until then, and that returning to it asks at once. In "Architecture decisions", that a policy of a table with many rows reads the memberships once, with the reason, and that a new one should do the same. Brief: this story in §6, after the blocked attempts.

## 4. Acceptance criteria (story numbering)

| AC | Covered by | Verified by |
| --- | --- | --- |
| AC1 | FR-1, FR-2, NFR-1 | §5.1 |
| AC2 | FR-3, FR-4 | §5.1, §5.3 |
| AC3 | FR-3, NFR-2 | §5.4 |
| AC3a | FR-4 | §5.3, §5.4 |
| AC4 | FR-1 | §5.2 |
| AC5 | FR-2 | §5.2 |
| AC6 | FR-1, CON-3 | §5.2 |
| AC7 | FR-6 | §5.3, §5.4 |
| AC8 | FR-7 | §5.3, §5.4 |
| AC9 | FR-5 | §5.3, §5.4 |
| AC10, AC11 | FR-8 | §5.3, §5.4 |
| AC12 | CON-2 | §5.5 |
| AC13 | all | §5.1, §5.5 |

## 5. Test plan

### 5.1 Measures, before and after
On the same day, one after the other, with no other build or test running. Scripts stay outside the repository.
- **Volume:** a throwaway Postgres with a copy of the local database, filled as D3 says, and a PostgREST in front of it that checks tokens with the public keys of the local Auth. A small local proxy sends `/auth` to the local Auth and `/rest` to this PostgREST. The production build starts with `NEXT_PUBLIC_SUPABASE_URL` pointing to the proxy. The database of the user is only read. Containers and proxy are removed at the end.
- **Time:** the 7 answers of D3 for each page and filter of AC1, as owner and as seller. For the filters: each subject, each kind of "Done by" and a person, without a period, with December 2026 and with the year 2026. → Every median up to 300 ms. The first answer after PostgREST starts is written down too (R2).
- **JavaScript:** sum of the compressed scripts in the HTML of each page. → Dashboard up to 330 KB, others at least 50 KB less than in §2 of the story, and neither Recharts nor the Supabase client among them.
- If a page does not reach its goal → stop and bring it to the user (R3).

### 5.2 Database (pgTAP)
- `sales.test.sql`: for owner, manager, each seller, someone outside, someone who is a manager in one organization and a seller in another, and a signed-in call without a person (`authenticated` without `sub`), the ids read in `sales`, `sale_items`, `sale_returns` and `sale_return_items` are equal to the ones that the rule of before gives, worked out as `postgres` with `has_role` and `is_self` in the name of that person. Not empty where the person has sales. Signed-out callers (`anon`) get an error, which `tenant_isolation.test.sql:337-341` already tests. *(AC4)*
- `sales.test.sql`: `explain` of a reading of `sales` has no call of a function with a column of the row, except `note_hidden`. It fails if the policy goes back to one call for each row. *(FR-1)*
- `audit.test.sql`: for owner, manager and another manager, with attempts of each one, `audit_entries` gives the same ids as a direct reading of `audit_log`. It comes before the test that adds 100 entries, because the function gives at most 100. A seller is refused by the first and reads nothing in the second. *(AC5)*
- `audit.test.sql`: in America/Havana, with entries in the two midnights, each of the days around, as the start, the end and both → the same as comparing the day of each entry. *(AC5)*
- `attempts.test.sql`: `managed_organizations` and `own_memberships` join the list of CON-3. *(CON-3)*
- The other existing tests, without changes: isolation, direct writes, order of the checks and "midnight happens twice". *(AC6, CON-3)*

### 5.3 Unit
- `live.test.ts`, with false timers, page and client: asks at once and every minute without the client; a failed load is tried again at the minute and on returning to the tab, and only one at a time; once loaded, hears the topics wanted by then; a hidden tab does not ask every minute, but asks after an announcement and on returning; closing before the load ends creates no client. *(AC3a, AC9)*
- `bundles.test.ts`: reads `src/`. Only `charts.tsx` imports `recharts`, and it is only imported with `import()`. No file of the browser imports `@supabase/supabase-js` except as a type or with `import()`. The links and forms of §3.5 have `prefetch={false}`. *(AC2, AC7)*
- `home.test.ts`: dashboard, Sales without permission for the dashboard, and onboarding. *(AC8)*
- `session.test.ts`: the addresses of the TV of the link do not call `getClaims` and carry the header; the others call it as before. `language.test.ts`: with the header, the language of the browser without reading the user. *(AC10, AC11)*

### 5.4 In the browser
Production build, port 3123.
- Dashboard in both languages and themes at 360, 1024 and 1440 px: the charts come by themselves, and the layout shift measured by the browser is 0 when they do. With their file blocked → the sentence, and the rest and the table work. *(AC3)*
- With the file of the Supabase client blocked: notices and both TV modes update at the minute. Unblocked → announcements work without reloading. *(AC3a)*
- The requests of opening the dashboard, sales, goals and the audit → only the ones of AC7. Every link and filter with a click and with the keyboard. *(AC7)*
- `/` and signing in → one redirect after `/`. *(AC8)*
- An attempt with the page open → notice without reloading, also with the tab hidden. *(AC9)*
- Auth stopped (only the container of the local project) and a session that expired → `/tv` in up to 2 s, twice in a row, in the language of the browser. With Auth still down and the page open, a sale recorded straight in the local database changes its numbers, by the announcement and, with the channel blocked, at the minute. Auth back → the person is still signed in. *(AC10)*

### 5.5 Commands
`npm run lint`, `typecheck`, `npm test`, `build`, `supabase db reset`, `test:db`, `test:parity`. The ones that do not depend on each other run at the same time, except during the measures.

### 5.6 Manual (user)
1. Stop `npm run dev`. Run `npm run build` and `npm start`, and use the app for some minutes as owner and as seller. Then the same with `npm run dev`, to tell which of the two was slow.
2. Dashboard: the charts appear by themselves, and nothing jumps. Change the view, the month and the order.
3. Sales: filters, pages, and a sale opened from the list.
4. Audit: filters by person and period.
5. Record a sale in one window with TV mode open in another: the TV updates by itself.

## 6. Risks and points of attention

- Story R1 to R5.
- **A file of an older deploy** may not exist anymore for a page that stayed open, such as a TV that had no announcements yet. It goes on with the question of every minute, as AC3a asks.
- **A hidden tab that loses its connection** hears nothing until the person returns. Accepted: nobody is looking, and the return asks at once.
- **`set-returning` helpers in `private`** give a person only their own ids, and the API does not expose that schema.
- **Order with the deploy:** the migration and the app do not depend on each other. Any order works.
- **Remote project:** the user applies the migration. Nothing to configure.

## 7. Out of scope

Story §6.

## 8. Critique resolution

**Round 1** (BLOCKED, 4.2)
- C1 → fixed: CON-3, §5.2, §3.9.
- C2 → fixed: §5.2. C3 → fixed: §5.4. C4 → fixed: §3.9.

**Round 2** (APPROVED, 4.9; C1 to C4 solved)
- C5 → fixed: §3.4, §3.9, §6, and AC9 and D10 of the story. The note about the 100 entries is in §5.2.
