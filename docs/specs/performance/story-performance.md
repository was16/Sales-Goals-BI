# Story — A faster app

> **Status:** In progress (2027-01-02). Rev. 4, accepted by the user. Analysis: GO in round 2, 10/10. [Spec](spec-performance.md) approved in round 2, score 4.9
> **Branch:** `feat/performance`
> **Original request:** "fiz o merge, pode iniciar-demanda de performance na branch nova". The need behind it (user, 2026-12-31): "precisamos melhorar esse desempenho do sistema, está muito lento e pesado, fica para uma última etapa". The brief has no story for it yet.
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** STANDARD — one migration that changes how a policy and a function decide, without changing what they decide, and small changes in how pages load.

---

## 1. Objective

The user finds the app slow and heavy. Measured in the production build, the server answers fast with the sample data, so the work goes where the weight really is: the JavaScript that every page downloads, readings that get slow in an organization with many sales, requests that bring nothing, and the TV when the sign-in service is down.

Nothing changes in what the app shows, in its numbers, or in who can see them.

## 2. Findings

Measured on 2027-01-02, on `main` after PR #14, with `next build` and `next start` on the machine of the user, which had about 1.5 GB of free memory.

**Pages, with the sample data (644 sales)**
- Every page answers in 16 to 57 ms (median of 7): dashboard 39 ms, sales 42 ms, audit 29 ms. On 2026-12-31, `npm run dev` took 0.5 to 1.9 s for a visited page and 5 to 15 s for the first visit, which compiles it. So most of what the user felt is probably the development mode. The user cannot tell which of the two they felt.

**JavaScript**

| Page | Scripts of the page, compressed |
| --- | --- |
| Dashboard | 444 KB |
| Sales, goals, members, products, integrations, audit, company, profile | 310 to 319 KB |
| TV mode | 274 KB |
| Sign-in | 205 KB |

- Recharts is one file of 122 KB, only on the dashboard, imported by `src/app/org/[orgId]/dashboard/chart-card.tsx:11`. A chart needs the browser to know its size, so the server sends none.
- The Supabase client is one file of 64 KB on every page of an organization and on TV mode. The browser uses it only to hear announcements, in `src/lib/live.ts:1`, for the notices and for TV mode. Sellers, who get no notices, download it too.

**Many sales**, in a throwaway copy of the local database with 24,000 more sales, 48,000 lines, 1,200 returns and 24,000 audit entries, through PostgREST 16.8 (median of 8):

| Reading | Spread over 2 years | 24,000 sales in one month | One month, with the rule decided once |
| --- | --- | --- | --- |
| List of sales, owner | 21 ms | 603 ms | 42 ms |
| List of sales, seller | 43 ms | 667 ms | 22 ms |
| List of sales with a product, seller | 51 ms | 714 ms | 36 ms |
| Total of the month, owner | 20 ms | 298 ms | 28 ms |
| Total of the month, seller | 40 ms | 614 ms | 16 ms |
| Dashboard, owner and seller | 16 and 14 ms | 135 and 176 ms | 136 and 177 ms |
| TV mode, owner and seller | 7 and 8 ms | 9 and 12 ms | 17 and 10 ms |

- The policy of `sales` (`supabase/migrations/20261227120000_sales_and_permissions.sql:542-544`) calls `private.has_role` and `private.is_self` again for each row. The last column is an experiment in which the organizations and memberships of the person are read once for the whole query. The counts of rows were the same.
- The policies of `sale_items`, `sale_returns` and `sale_return_items` read `sales`, so they gain too. Every page that reads sales filters by month, except the details of one sale and the check of the currency in Settings, which stop at one row (4 to 7 ms).
- The tab Returns, with 1,200 returns in one month: 31 ms for the owner and 12 ms for a seller. `attempts()`, which answers `/notices`: 7 ms, without attempts to count.
- Audit, owner, with the 24,000 entries in one month:

| Filter | Today | Access decided once | And the day worked out only at the edges of the period |
| --- | --- | --- | --- |
| None | 8 ms | 9 ms | 7 ms |
| The month with the entries | 777 ms | 9 ms | 8 ms |
| One person | 9 ms | 9 ms | 7 ms |
| "Webhook", which finds nothing | 406 ms | 52 ms | 45 ms |
| "Someone outside", one year, which finds nothing | 569 ms | 374 ms | 34 ms |

- Two things run for each entry: `private.can_read_entry` (`supabase/migrations/20270106120000_blocked_attempts.sql:345`) and `private.day_at`, which works out its day when the filter has a period.

**Requests**, in headless Chrome
- Opening a page also asks for its links in advance: 7 requests on the dashboard, 10 on sales and 10 on goals, most of them twice. Each one goes through `src/proxy.ts` and brings about 1 KB, without the content of the page, so the click still waits for the server. Saving the profile repeats them, because it renews every page (`src/server/profile/actions.ts:25`).
- Opening the app goes through `/`, then `/org/[id]`, then `/dashboard` (`src/app/page.tsx:7`, `src/app/org/[orgId]/page.tsx:8`). The organization switcher has the same extra step (`src/app/org/[orgId]/organization-switcher.tsx:45`), and so do accepting an invitation, creating an organization and the link for who is already a member. Each step reads the memberships again.
- `/notices` is asked once when a page opens and again when the channel connects (`src/lib/live.ts:84`), so that nothing announced in between is lost. Then once a minute (`:95`), also in tabs that nobody is looking at. Going from page to page inside the app does not ask again.

**TV of the secret link with Auth down**
- With an expired session of a person in the same browser, `/tv` took 84.6 s and 48.0 s (V5 validation, note 1). Without a session, 0.2 s. The TV of the link does not need the session, but two places try to renew it, for up to 30 s each time: the proxy, before it checks that the address is public (`src/server/supabase/session.ts:41-44`), and the root layout, for the language (`src/app/layout.tsx:29,34`).

**Roles affected:** all of them load pages faster. What each one can see or do stays the same.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The story covers four things: the JavaScript, organizations with many sales, repeated requests, and the TV with Auth down. One PR. | Choice of the user among the measured points. | user, 2027-01-02 |
| D2 | Goals, in the production build on the machine of the user: with 25,000 sales every page answers in up to 300 ms, and the dashboard downloads at most 330 KB of JavaScript before the charts. | Clear end for the work. | user, 2027-01-02 |
| D3 | The 300 ms hold in the hard case: the seed plus 24,000 sales spread over the days of December 2026, a closed month, in one organization, shared equally by its sellers, with two lines each, 1,200 of them with a return in that month, 480 canceled, and one audit entry for each sale on its day. Besides them, 300 blocked attempts that were not dismissed. The time is the median of 7 answers of the server, after one that does not count, for owner and seller. | Spread over two years, the sales already meet the goal and the measure would prove nothing. | technical proposal |
| D4 | The charts load after the rest of the dashboard, by themselves. Until then, their place keeps its size, and the page does not move. | 122 KB less before the page can be used. | technical proposal |
| D5 | The Supabase client of the browser also loads after the page, and only where something listens: notices of owners and managers, and TV mode. Only hearing announcements waits for it: the first question, the one of every minute and the one of returning to the tab start with the page, as today. If its file does not load, it tries again at the next question of the minute and on returning to the tab. | 64 KB less on every page. A TV stays open for days, and nobody clicks on it to fix it. | technical proposal |
| D6 | The policy of `sales` reads the organizations and the memberships of the person once for each query. Who reads which row does not change. | The same rule, 11 to 38 times faster in a busy month. | technical proposal |
| D7 | The audit decides once for each call what the person can read, and works out the day of an entry only near the edges of the period: one full day on each side of its first and last day, because midnight can happen twice. Same entries as today. The policy of `audit_log`, `attempts` and `dismiss_attempts` keep `can_read_entry`, and a test compares the audit with a direct reading of the table for each role, so that the two stay equal. | §2: three filters are above the goal. The first change is enough for two of them, and "Someone outside" needs both. | technical proposal |
| D8 | These are not asked for in advance: links to the same page with other parameters (months, order, tabs of the list, pages, views of TV mode), the two filter forms (Sales and Audit), the rows of sales, and the organizations of the switcher. The menu, the tabs of Settings and the other links to another page still are. | The answer in advance has no content, only the JavaScript of the other page, which the same page already has. The rows lead to another page, but there are up to 20 of them, all with the same JavaScript, so the first click loads it once. | technical proposal |
| D9 | `/`, where signing in leads, goes straight to the first page of the person. `/org/[id]` keeps working, and the switcher, invitations and a new organization still go through it. | One step less to open the app. The switcher would work out the address before the click, and could lead to a 404 after a permission was removed; the others are rare. | technical proposal |
| D10 | The question of every minute waits while the tab is hidden, for the notices and for TV mode. Announcements are still heard while the connection holds, and returning to the tab asks at once, as today. | Nobody is looking, and the other ways still work. | technical proposal |
| D11 | The second question, when the channel connects, stays. | Without it, an attempt announced between the two would wait a minute. | technical proposal |
| D12 | The addresses of the TV of the link (`/tv`, `/tv/data`, `/tv/open/…`) never read or renew the session, neither in the proxy nor in the root layout. They follow the browser, as today. | The TV does not need it. It also avoids renewing a session in a place that cannot save it. | technical proposal |
| D13 | No new runtime dependency, and no weaker check of access on the page or in the database. | Project rules. | user, 2026-12-28; `CLAUDE.md` |

## 4. Acceptance criteria

- [ ] **AC1** Given the volume of D3, when an owner and a seller open each page of an organization and TV mode, also the lists of sales and of returns with each filter, the audit with each filter of subject and of person, with and without a period, and `/notices`, then each one answers in up to 300 ms (D2).
- [ ] **AC2** The dashboard downloads at most 330 KB of compressed JavaScript before the charts, and the other pages of an organization at least 50 KB less than today. The file of the charts is not among the scripts of the page, and the one of the Supabase client is not either.
- [ ] **AC3** The charts appear without a click, in both themes and languages, and nothing on the page moves when they do. The table of numbers works without waiting for them. If their file fails to load, the rest of the dashboard keeps working.
- [ ] **AC3a** With the file of the Supabase client blocked, the notices and TV mode, signed in and with the link, still update every minute and on returning to the tab. When the file can load again, announcements work without reloading the page.
- [ ] **AC4** Owner, manager, seller, someone outside and someone in two organizations with different roles read exactly the same sales, lines, returns and lines of returns as before, also with a direct call to the database. A test compares them.
- [ ] **AC5** The audit gives the same entries as before for every filter and role, also on the first and last day of a period and where midnight happens twice in a day, and a manager still does not find their own attempts.
- [ ] **AC6** Direct writes to `sales` are still refused and recorded as before, and the answer still does not tell whether a hidden row exists.
- [ ] **AC7** Opening a page asks in advance only for the menu, the tabs of Settings and the other links of D8 that lead to another page. Nothing is asked for in advance for months, order, lists, pages, filters, rows of sales and the switcher. Every link and filter works with a click, the keyboard and in a new tab.
- [ ] **AC8** Opening `/` signed in makes one redirect, to the dashboard or to Sales according to the permissions. Without an organization, it still leads to the onboarding.
- [ ] **AC9** A hidden tab does not ask for notices or numbers every minute. An announcement still updates it while its connection holds, and returning to it always asks at once. An attempt still gives a notice without reloading.
- [ ] **AC10** With Auth down and an expired session in the browser, `/tv` opens in up to 2 s in the language of the browser, and its numbers keep updating. The session is not lost: with Auth back, the person is still signed in.
- [ ] **AC11** Every other address answers as before without a session, also with Auth down. In particular `/tv/[orgId]`, its `/data` and `/tv/open` without a token do not become free.
- [ ] **AC12** The numbers of the dashboard, TV mode and sales do not change: `test:parity` is green.
- [ ] **AC13** Lint, typecheck, build, `npm test` and `test:db` are green, with new tests for D5 to D10 and D12. The delivery has a table with the measures before and after.

## 5. Tasks

- [ ] Migration, with the rollback SQL in the spec — policy of `sales`, its helpers in `private`, `audit_entries`. Applied locally by the agent, remotely by the user
- [ ] `src/app/org/[orgId]/dashboard/` — charts after the page
- [ ] `src/lib/live.ts` and who uses it — client after the page, hidden tabs
- [ ] Links of `src/components/month-nav.tsx`, dashboard, sales, audit, TV mode and the switcher, and the filter forms of sales and audit
- [ ] `src/app/page.tsx`
- [ ] `src/server/supabase/session.ts`, `src/server/language.ts` — addresses of the TV of the link
- [ ] Tests — pgTAP for the same rows by role, Vitest for the rest
- [ ] Measures before and after, with the volume only in a throwaway copy of the database
- [ ] Documentation — `README.md`, and this story in `docs/PROJECT_BRIEF.md` §6
- [ ] Manual test (spec §5)

**File List:** *(filled in during implementation)*

## 6. Out of scope

- The speed of `npm run dev`. Compiling is part of it, and people who use the app never see it. The manual test compares both modes, so that the user can tell what they felt.
- Loading screens between pages, new screens, and caching numbers, which would show old ones.
- Policies of the other tables. They have few rows for each organization, or are not read directly by the app.
- The dashboard function, unless R3 happens.
- `/sign-in` and pages of members while Auth is down. They need it.
- A sample database with more sales, publishing the app, and the distance to a remote Supabase, which comes with the deploy.
- The Period field that passes the edge of the card on narrow screens.

## 6.1 Dependencies and risks

- Needs the notice of every blocked attempt, which is in `main` (PR #14).
- **R1** A mistake in the policy of `sales` would show sales to the wrong person. → AC4 compares every role with the rule of before, besides the isolation tests that exist.
- **R2** How Postgres plans the query decides the gain. → Measured on new connections too, with few and with many sales.
- **R3** In the hard case, the dashboard of a seller takes 177 ms in the database alone, and its first call 269 ms. → Measured whole, as a page. If this page or any other, such as the audit, does not reach 300 ms, its function enters the story, with the user informed.
- **R4** The measures vary with the free memory of the machine. → Before and after on the same day, one after the other.
- **R5** Without the answer in advance, a link whose JavaScript was not loaded yet waits for it on the first click. → Only links to the same page and the rows of sales lose it.

## 7. Analysis resolution

**Round 1** (NO-GO, 8/10)
- C1 → fixed: D5, AC3a.
- C2 → measured and fixed: §2 (audit, returns, notices), D3, D7, AC1, §6, R3. The critique was right about the audit: deciding the access once was not enough for one filter, so D7 has a second change.
- C3 → fixed: D8, AC7, tasks.
- C4 → fixed: D9 is now only `/`. The switcher stays as it is, without asking in advance.
- C5 → fixed: D6. C6 → fixed: AC11. C7 → fixed: D7, with a test.

**Round 2** (GO, 10/10; C1 to C7 solved)
- C8 → fixed: D7. C9 → fixed: D5, AC13. C10 → fixed: D3, AC1.

**From the critique of the spec** (rev. 4)
- C5 → D10 and AC9 say what happens when a hidden tab loses its connection.
