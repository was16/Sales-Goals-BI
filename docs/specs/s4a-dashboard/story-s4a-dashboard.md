# Story — Dashboard (S4a)

> **Status:** Done (implemented, tested and merged by the user, 2026-12-27). The user asked the agent to run the manual test. Rev. 5. The user reviewed rev. 3 and asked for the implementation after their changes. [Spec](spec-s4a-dashboard.md) approved in round 3, score 4.6. Story analysis: GO in round 3, 10/10; rev. 5 applies its three LOW findings
> **Branch:** `feat/s4-sales` (already created by the user)
> **Original request:** "fiz o merge, pode iniciar-demanda S4 na branch nova". Brief, `docs/PROJECT_BRIEF.md` §6: "**S4 — Dashboard** - Month progress vs. company goal, per-seller progress, ranking and a daily sales chart. - Acceptance: numbers match the seed data in a test; page works on mobile and desktop." After reviewing rev. 3: "fiz o commit e o push, pode implementar a S4, apos os ajustes que passei"
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — a function that shows sellers data they cannot read row by row, four new permissions with warnings, the first charts, and a demo that follows the calendar.

---

## 1. Objective

Goals and sales exist, but no page compares them. The dashboard shows how the month is going: the company against its goal, each seller against their own, who is ahead, and how sales came in day by day.

It becomes the page that opens first, and the demo must always have data for the current month.

The user split S4 in two. **S4a** (this story) has the dashboard, its permissions, the ranking and the charts, with an even pace over all days of the month. **S4b** comes next: the working days and holidays of each organization, chosen by the owner or a manager, and a daily goal that grows after a day below it and shrinks after a day above it. It closes the MVP.

## 2. Findings

**Database**
- Sellers only read their own sales and returns (`supabase/migrations/20261227120000_sales_and_permissions.sql:542-552`), and `sales_total` follows that (`:445-468`). The ranking needs a function that returns only totals, as S3a D10 expected.
- Goals and the names of the sellers are also behind permissions: `view_goals` for `goals`, `view_members` or `view_goals` for `memberships` (`:558-572`).
- `seller_permission` is an enum (`:4-5`). Postgres does not allow a new enum value to be used in the transaction that adds it.
- A trigger gives new sellers their default permissions (`:165-183`).
- `target_amount` is always above zero (`20261226120000_goals_and_settings.sql:25`), so a percentage never divides by zero. A month total can be negative (S3a R2).
- A sale keeps its day after a time zone change (S3a D8), so a sale can be dated one day after "today".
- The API returns at most 1,000 rows, so a page cannot add up a month of sales by itself.
- Nothing removes a member or changes a role today, so every sale belongs to a current seller.

**App**
- `organizationHome` returns the Sales page because every member can see it (`src/lib/paths.ts:1-4`). It is used in five places: `src/app/page.tsx:7`, `src/app/invite/[token]/page.tsx:25`, `src/app/org/[orgId]/organization-switcher.tsx:20`, `src/server/invitations/actions.ts:38` and `src/server/organizations/actions.ts:17`. There is no page at `/org/[orgId]`.
- The permissions form gets its options from one list (`src/lib/permissions.ts:5-25`), and an option can have a note. There is no dialog component yet, but `radix-ui`, already a dependency, has one.
- `MonthNav` (`src/components/month-nav.tsx`) builds links with only the month in the address.
- The chart colors in `src/app/globals.css` are all gray, and `--accent` there is already a gray used by the components.
- The links of the organization are in one row that does not wrap (`src/app/org/[orgId]/organization-nav.tsx`). An owner already has five, so a sixth probably does not fit at 375 px.
- Recharts is part of the stack in the brief (`docs/PROJECT_BRIEF.md` §3) but is not installed. It needs `react-is` in the same version as React; the lockfile only has 16.13.1, from another package.

**Demo data**
- The seed has sales from 2026-11-01 to 2026-12-24 (`scripts/generate-seed.ts`), so the dashboard would open empty from January on (S3a R7). Goals cover all months of 2026 and 2027.
- The generator must write the same file every time, because the file is in Git.

**Roles affected:** owners and managers always see the whole dashboard. Sellers see the parts they have permission for. A non-member gets the same 404 page as for an organization that does not exist.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The dashboard shows one month at a time, in four parts: **Own progress** (only for sellers: their sales against their goal), **Company progress** (the company against its goal), **Ranking** (every seller and their progress) and **Charts** (sales per day, and the accumulated total against the goal). | Brief, and the user's choice of charts and parts. | brief; user, 2026-12-27 |
| D2 | Three amounts are always shown apart: sold (sales that were not canceled), returned (returns that were not canceled), and net, which is sold minus returned. Goals, percentages and the order by amount use the net. A return counts on the day and in the month it was registered, against the seller of the sale. | The user wants these numbers clearly visible. The net is the same number as on the Sales page. | user, 2026-12-27; S3a |
| D3 | Two counts are shown: sales and returns of the month, both without canceled ones. The order by number of sales takes away the sales returned in full, in the month of the return that completed it; one returned in part still counts. The result can be negative, as the net can. The page says so when that order is chosen. | The user's choice: only the totals on the page, and a returned sale does not help the position. | user, 2026-12-27 (notice, and the month of the return: technical proposal) |
| D4 | The ranking can be ordered by net amount, percentage of the goal, or number of sales, from highest to lowest or from lowest to highest. It opens by net amount, highest first. Sold, returned, net, percentage, and the numbers of sales and returns are always visible. | The user's choice. | user, 2026-12-27 |
| D5 | Each person chooses the order for themselves, on the page. The choice stays in the address, is kept when changing months, and is not saved. | Works for everyone without a new setting, and a link opens the same view. | user, 2026-12-27 |
| D6 | Position 1 is always the highest number, also in the order from lowest to highest, which only turns the list around. Sellers with the same number share the position, and the next one is skipped (1, 1, 3). Ties are listed by name, from A to Z in both directions. By percentage, sellers without a goal come last in both directions, without a position. | Nobody is ahead by alphabetical order, and the position does not change with the view. | technical proposal |
| D7 | The ranking lists every seller, also those without sales or without a goal ("No goal"). | Shows who has not started, and matches the Goals page. | technical proposal |
| D8 | Percentages have two decimals and are never rounded up: 99.999% shows as 99.99%. The order uses the exact value. Above 100% the number continues, and the bar stays full. Negative percentages also only lose the other decimals (-0.567% shows as -0.56%, and -0.001% as 0.00%), with an empty bar. | "100%" must mean that the goal was reached. | user, 2026-12-27 (two decimals); technical proposal |
| D9 | Own progress and Company progress show the numbers of D2 and D3, the goal, the percentage, and what is left or how much it is above. Without a goal, they show the other numbers and say that there is no goal. Own progress never shows anything of another person. | The user's example: what the seller sold, their goal, and how much is left. | user, 2026-12-27 |
| D10 | The first chart has one bar per day of the month with the net amount of the company. A day with more returns than sales goes below zero. | The user's choice. | user, 2026-12-27 |
| D11 | The second chart has the accumulated total as a line, up to today (or to the last day with a sale or return, if a time zone change left one after today), and a dashed line that reaches the goal at an even pace on the last day of the month. Without a company goal, only the first line appears. | The user chose the comparison with the goal, to see if the month is on pace. A horizontal line at the goal would not show the pace. | user, 2026-12-27 (even pace: technical proposal) |
| D12 | Each of the four parts has its own permission, in a new Dashboard group of the permissions page. All are on for new sellers. | The user's choice: a seller can see one part and not another. | user, 2026-12-27 |
| D13 | Each permission alone shows its whole part, including the goals and names in it, even if Goals or Members are off. No part lists the sales of other sellers. The database sends only the parts that the person can see. | The user wants a warning instead of hidden numbers. | user, 2026-12-27 |
| D14 | The permissions page warns when a permission shows what another one hides: Own progress, Company progress, Ranking and Charts show goals; Ranking and Goals show the names of other sellers; Ranking also shows the seller's own numbers; Charts also show the company total. A pop-up opens when a change made by the person creates a conflict and offers a way out that fits the change, or to keep the choice: after turning something on, to turn on what it shows too; after turning something off, to turn off what still shows it. Saving is never blocked. While there are conflicts, also those that accepting created, a note lists them and stays on the page. | The user wants the manager to know, without being forced. | user, 2026-12-27 (list of cases and permanent note: technical proposal) |
| D15 | Existing sellers get each of the four permissions only if they already have Goals and, for the ranking, also Members. | Otherwise the update would show to a seller what a manager chose to hide, without any warning. | user, 2026-12-27 (which part needs which: technical proposal) |
| D16 | An organization opens on the dashboard, instead of on Sales (replaces S3a D23). The page and its link exist for whoever has at least one of the four permissions. Without any, the organization opens on Sales, and the address of the dashboard is a 404. | The user's choice. | user, 2026-12-27 (404: S3a pattern) |
| D17 | Months go up to the current one. An invalid or future month opens the current one. The SQL function applies this too, so a direct call never returns goals of future months. | Same as the Sales page (S3a D24). A seller without Goals must not see more than the dashboard shows. | technical proposal |
| D18 | One SQL function checks the permissions and returns only totals, goals and names of sellers, read at the same moment. | The parts of the page always add up, and no list of sales leaves the database. | technical proposal |
| D19 | When the seed is loaded, its sales and returns move by whole days so that the last day is today in each organization. Amounts, sellers and order never change. A time later than the moment of the load becomes that moment. The generated file stays the same on every run. Goals keep their months. | The user's choice. | user, 2026-12-27 (method: technical proposal) |
| D20 | An automated test compares the dashboard with fixed numbers of the seed, calculated separately from the SQL functions. As D19 changes the months, the test first moves the seeded dates back to the generated ones, inside its own transaction. It only works with the data of the seed, so it first checks that sales, returns and goals were not changed since the last reset, and otherwise says to reset. | Brief: "numbers match the seed data in a test". | brief |
| D21 | Recharts draws the charts. `react-is`, which it requires, is installed in the same version as React. | Named in the brief's stack, and both approved by the user. | brief; user, 2026-12-27 |
| D22 | One accent color, blue, for bars and lines, as a theme color that other pages can use later. Nothing depends on color alone. Each chart has its numbers in a table that can be opened. | The user wants the dashboard to look good now and the other pages in their own story. Charts alone do not work for screen readers. | user, 2026-12-27; accessibility: technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** For the current month and any past one, Company progress shows what D9 lists. Its net equals the net total that a manager sees on the Sales page, the sum of the sellers, and the sum of the days.
- [ ] **AC2** With the seed, and its dates moved back as in D20, an automated test finds the expected numbers of December 2026 for both organizations: sold, returned, net, both counts and goal, of the company and of each seller, the sales of each seller returned in full, and the net of chosen days.
- [ ] **AC3** The ranking lists every seller with position, sold, returned, net, percentage, goal, and number of sales and returns. It opens by net amount, highest first, and can be ordered by the three numbers of D4 in both directions. Positions, ties, sellers without a goal, sellers without sales and sales returned in full follow D3, D6 and D7. The order is kept when changing months.
- [ ] **AC4** Percentages follow D8, including 99.999%, exactly 100%, above 100%, and negative.
- [ ] **AC5** The daily chart shows every day of the month, including days without sales, negative days, and days of the current month that have not come yet (empty, except in the case of D11).
- [ ] **AC6** The accumulated chart covers the whole month. The line of the accumulated total ends today in the current month, with the exception of D11, and on the last day in past ones, at the same net as Company progress. The dashed line goes to the last day (D11), and disappears without a company goal.
- [ ] **AC7** Canceled sales and canceled returns never count. A return counts on its own day and month, also when the sale is from another month.
- [ ] **AC8** Owners and managers always see the company, the ranking and the charts. A seller sees exactly the parts they have permission for, even with Goals and Members off, and the function sends nothing about the others. Through the API, that seller still cannot read the tables of goals and members without those permissions, nor the sales of others.
- [ ] **AC9** A seller without any of the four permissions has no link to the dashboard and gets a 404 there. The function refuses that seller, a member of another organization and an unknown organization with the same error, and signed-out callers cannot run it.
- [ ] **AC10** New sellers get the four permissions. After the migration, existing sellers have only those of D15.
- [ ] **AC11** On the permissions page, each change made by the person that creates a conflict of D14 opens the pop-up, which names what will still be visible. It works in both directions (turning on and turning off), with both answers, also with the keyboard. Accepting opens no second pop-up. The note lists every conflict while it exists, and saving works in every case.
- [ ] **AC12** Sign-in, a new organization, an accepted invitation, the link that a member sees when opening another invitation to the same organization, and the organization switcher open the dashboard, or Sales for a seller without any of the four permissions.
- [ ] **AC13** An invalid or future month in the address opens the current month, also when the function is called directly. An invalid order opens by net amount, and an invalid direction, highest first.
- [ ] **AC14** After `supabase db reset` on any day, the last sales are from today in each organization, no seeded sale, return or cancellation has a day or time in the future, and amounts, sellers and numbers of the sales are the same as before. Running `npm run db:seed` twice writes the same file.
- [ ] **AC15** The page works at 375 px and at 1280 px, without scrolling sideways, and with the keyboard. This includes the navigation of an owner, who has the most links. The numbers of both charts are also in tables. An organization without sellers, goals or sales gets a readable page.
- [ ] **AC16** Lint, typecheck, Vitest, pgTAP and build are green, with new tests covering AC1 to AC10, AC12, AC13 and the rules of AC11 and AC14. Two checks need a specific moment and are done once by hand: existing sellers in AC10 (a database that already had sellers before the migration) and "today" in AC14 (right after a reset).

## 5. Tasks

- [x] Migrations — the new permissions; their defaults, the existing sellers and the dashboard function. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1, AC7-AC10)
- [x] `scripts/generate-seed.ts` and `supabase/seed.sql` — dates that follow the day of the reset (AC14)
- [x] `src/server/dashboard/` — reading, order, positions, percentages and days (AC1, AC3-AC6, AC13)
- [x] `src/app/org/[orgId]/dashboard/` — cards, ranking and charts; `package.json` (Recharts and `react-is`); chart color in `src/app/globals.css`; `src/components/month-nav.tsx`, to keep the order (AC1, AC3-AC6, AC15)
- [x] `src/app/org/[orgId]/page.tsx`, `src/lib/paths.ts` and `organization-nav.tsx`, with six links at 375 px (AC9, AC12, AC15)
- [x] `src/lib/permissions.ts`, the permissions form and a dialog component — new permissions and warnings (AC11)
- [x] `src/types/database.ts` (generated)
- [x] pgTAP: dashboard function, seed numbers, permission defaults, isolation (AC1, AC2, AC7-AC10, AC14)
- [x] Vitest: view rules, service, conflicts, landing page (AC3-AC6, AC11-AC13)
- [x] Documentation — README (features, stack, demo dates, permissions, and when the tests need a reset) and `docs/PROJECT_BRIEF.md` (S4a and S4b, permission list and roles table)
- [x] Manual test (spec §5), run by the agent at the user's request (2026-12-27)

**File List:**

- New: `supabase/migrations/20261229120000_dashboard_permissions.sql`, `supabase/migrations/20261229120100_dashboard.sql`, `supabase/tests/dashboard.test.sql`, `supabase/tests/dashboard_seed.test.sql`
- New: `src/server/dashboard/{schema,service,view}.ts`, `src/app/org/[orgId]/page.tsx`, `src/app/org/[orgId]/dashboard/{page,charts,progress-bar,progress-card}.tsx`, `src/components/ui/alert-dialog.tsx`
- New: `tests/server/dashboard/{service,view}.test.ts`, `tests/lib/permissions.test.ts`
- Changed: `scripts/generate-seed.ts`, `supabase/seed.sql` and `src/types/database.ts` (generated), `supabase/tests/{permissions,sales,tenant_isolation}.test.sql`
- Changed: `src/lib/{money,paths,permissions}.ts`, `src/server/goals/summary.ts`, `src/server/sales/view.ts`, `src/server/organizations/service.ts`, `src/components/month-nav.tsx`, `src/app/globals.css`, `src/app/org/[orgId]/{layout,organization-nav}.tsx`, `src/app/org/[orgId]/members/[sellerId]/permissions/permissions-form.tsx`
- Changed: `tests/lib/{money,paths}.test.ts`, `tests/server/actions.test.ts`, `tests/server/organizations/service.test.ts`, `tests/server/permissions/schema.test.ts`
- Changed: `package.json`, `package-lock.json`, `README.md`, `docs/PROJECT_BRIEF.md`
- Outside Git: none in the repository

## 6. Out of scope

- TV mode, updates in real time and highlights when a goal is reached (S5). The page shows the numbers of the moment it opens.
- Charts per seller, comparison between months, forecasts, exporting, and webhook versus manual sales.
- Saving the preferred order, per person or per organization.
- S4b, already decided by the user (2026-12-27): owners and managers choose the working days of the week and the holidays; Monday to Friday until they change it, also in existing organizations; days off have no goal; the daily goal is what is left divided by the working days left.
- The visual review of the other pages, a dark mode switch, the deploy, and the README screenshots.
- Warnings about other combinations of permissions.

## 6.1 Dependencies and risks

- Depends on S2, S3a and S3b, all merged. S4b changes the pace of the charts, and S5 will reuse the ranking.
- **R1** Sellers now see the results and goals of colleagues. → It is the purpose of a ranking, and the brief says so. Permissions turn it off, and D14 and D15 avoid surprises. Some numbers can still be worked out: the ranking adds up to the company total, and with one sale in a day or month the total is the value of that sale.
- **R2** An existing seller without Goals or Members does not get every part, although the brief shows the dashboard to everyone. → A manager can turn them on.
- **R3** On the first days of a month, the demo has little data in the current month. The seed covers 54 days, so from about the 24th on, the first days of the previous month are missing (up to 8). → Expected. More days would change the demo data, and the user chose to change only the dates.
- **R4** A published demo gets old after the day it was loaded. → The README says how to load it again. An automatic reload can come with the deploy.
- **R5** Goals of the seed end in December 2027. → Known since S2.
- **R6** Recharts adds weight to one page. → Only the dashboard loads it.
- **R7** After a time zone change, a sale can be dated tomorrow (S3a R3). → The charts include its day, so the totals still match.
- **R8** Postgres cannot remove a value from an enum. → The rollback removes the function, the default and the granted rows, and leaves an unused value in the type.

## 7. Analysis resolution

**User's review of rev. 3 (rev. 3 → rev. 4, 2026-12-27)**

- One permission for each part of the dashboard, instead of one for the page → D1, D9, D12 to D16, AC8 to AC12.
- Ranking from highest to lowest and from lowest to highest → D4, D6, AC3, AC13.
- Sold, returned and net clearly visible, and returned sales in the order by number of sales → D2, D3, AC1 to AC3.
- Two decimals in percentages → D8, AC4.
- Working days, holidays and a daily goal that adjusts itself → S4b.

**Round 3 (rev. 4 → rev. 5)**

- C18 → D3, D4, AC2.
- C19 → D14, AC11.
- C20 → D6, D8. The company total from the ranking stays in R1, without a warning. D15 is marked as a proposal and was pointed out to the user.

**Round 1 (rev. 1 → rev. 2)**

- C1 → D20 and AC2: the test moves the dates back first.
- C2 → D17, AC8 and AC13: the function never goes past the current month.
- C3 → R3 corrected.
- C4 → D11, AC5 and AC6 have the exception.
- C5 → D19 and AC14: times are limited to the moment of the load.
- C6 → D14 and AC11: each direction has its own answer.
- C7 → D8 and AC4: decimals are dropped, with examples.
- C8 → R8.
- C9 → D21: the user approved both packages on 2026-12-27.
- C10 → §2, AC15 and the navigation task.
- C11 → D13, D18 and R1.
- C12 → §5.

**Round 2 (rev. 2 → rev. 3)**

- C13 and C14 → AC16 names the two checks done by hand; D20 checks the seeded data first; README task.
- C15 → AC6.
- C16 → D13 separates what the user chose from the proposal.
- C17 → AC12, D16, D18 and §2.
