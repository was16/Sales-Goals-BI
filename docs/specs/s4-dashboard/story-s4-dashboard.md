# Story — Dashboard (S4)

> **Status:** Ready for user review (2026-12-27). Rev. 3. [Spec](spec-s4-dashboard.md) approved in round 2, score 4.8. Story analysis: GO in round 2, 10/10; rev. 3 applies its five LOW findings
> **Branch:** `feat/s4-sales` (already created by the user)
> **Original request:** "fiz o merge, pode iniciar-demanda S4 na branch nova". Brief, `docs/PROJECT_BRIEF.md` §6: "**S4 — Dashboard** - Month progress vs. company goal, per-seller progress, ranking and a daily sales chart. - Acceptance: numbers match the seed data in a test; page works on mobile and desktop."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — a function that shows sellers data they cannot read row by row, a new permission with a warning, the first charts, and a demo that follows the calendar.

---

## 1. Objective

Goals and sales exist, but no page compares them. The dashboard shows how the month is going: the company against its goal, each seller against their own, who is ahead, and how sales came in day by day.

It becomes the page that opens first. It is also the last story of the MVP, so the demo must always have data for the current month.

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

**Roles affected:** owners and managers always see the dashboard. Sellers see it with the new permission. A non-member gets the same 404 page as for an organization that does not exist.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The dashboard shows one month at a time: the company against its goal, the sellers in a ranking with their progress, sales per day, and the accumulated total against the goal. | Brief and the user's choice of charts. | brief; user, 2026-12-27 |
| D2 | Amounts are net, as in S3a: sales minus returns, without canceled ones. A return counts on the day and in the month it was registered, against the seller of the sale. | The same number as on the Sales page. | user, 2026-12-26 (S3a) |
| D3 | The number of sales counts the sales of the month that were not canceled. A return, even a full one, does not reduce it. | The sale did happen; its value is already corrected by the amount. | technical proposal |
| D4 | The ranking can be sorted by amount sold, percentage of the goal, or number of sales. It opens by amount sold. All three numbers are always visible. | The user's choice. | user, 2026-12-27 |
| D5 | Each person chooses the order for themselves, on the page. The choice stays in the address, is kept when changing months, and is not saved. | Works for everyone without a new setting, and a link opens the same view. | technical proposal |
| D6 | Sellers with the same number share the position, and the next one is skipped (1, 1, 3). Ties are listed by name. By percentage, sellers without a goal come last, without a position. | Nobody is ahead by alphabetical order. Without a goal there is nothing to compare. | technical proposal |
| D7 | The ranking lists every seller, also those without sales or without a goal ("No goal"). | Shows who has not started, and matches the Goals page. | technical proposal |
| D8 | Percentages are whole numbers, without rounding up: 99.9% shows as 99%. The order uses the exact value. Above 100% the number continues, and the bar stays full. Negative percentages also lose their decimals (-12.7% shows as -12%, and -0.5% as 0%), with an empty bar. | "100%" must mean that the goal was reached. | technical proposal |
| D9 | The company card shows the net total, the goal, the percentage, what is left or how much it is above, and the number of sales. Without a company goal, it shows the total and says that there is no goal. | Brief: "month progress vs. company goal". | brief; details: technical proposal |
| D10 | The first chart has one bar per day of the month with the net amount of the company. A day with more returns than sales goes below zero. | The user's choice. | user, 2026-12-27 |
| D11 | The second chart has the accumulated total as a line, up to today (or to the last day with a sale or return, if a time zone change left one after today), and a dashed line that reaches the goal at an even pace on the last day of the month. Without a company goal, only the first line appears. | The user chose the comparison with the goal, to see if the month is on pace. A horizontal line at the goal would not show the pace. | user, 2026-12-27 (even pace: technical proposal) |
| D12 | The dashboard has its own permission, "Dashboard", in the View group. It is on for new sellers. | The user's choice; the brief gives the dashboard to every role. | user, 2026-12-27; brief |
| D13 | That permission alone shows the whole dashboard: names, totals, goals and percentages of the team, even if Goals or Members are off. It never lists the sales of other sellers. | The user wants the dashboard to have its own permission, and a warning instead of hidden numbers. One permission for the page is the simplest way to do it. | user, 2026-12-27 (one permission for the whole page: technical proposal) |
| D14 | The permissions page warns when one permission shows what another one hides: Dashboard on with Goals or Members off, and Goals on with Members off (that page shows the names). A pop-up opens when a change creates the conflict and offers a way out that fits the change, or to keep the choice: after turning a page on, to turn on what it shows too; after turning something off, to turn off the pages that still show it. Saving is never blocked. While the conflict exists, a note stays on the page. | The user wants the manager to know, without being forced. Goals with Members off is the same case and already exists today. | user, 2026-12-27 (list of cases and permanent note: technical proposal) |
| D15 | Existing sellers get the Dashboard permission only if they already have both Goals and Members. | Otherwise the update would show to a seller what a manager chose to hide, without any warning. | technical proposal |
| D16 | An organization opens on the dashboard, instead of on Sales (replaces S3a D23). A seller without the permission opens on Sales. Someone without the permission who opens the address of the dashboard gets a 404, as on the other pages. | The user's choice. | user, 2026-12-27 (404: S3a pattern) |
| D17 | Months go up to the current one. An invalid or future month opens the current one. The SQL function applies this too, so a direct call never returns goals of future months. | Same as the Sales page (S3a D24). A seller without Goals must not see more than the dashboard shows. | technical proposal |
| D18 | One SQL function checks the permission and returns only the names of the sellers, the totals of the month (per seller and per day) and the goals, read at the same moment. | The parts of the page always add up, and no list of sales leaves the database. | technical proposal |
| D19 | When the seed is loaded, its sales and returns move by whole days so that the last day is today in each organization. Amounts, sellers and order never change. A time later than the moment of the load becomes that moment. The generated file stays the same on every run. Goals keep their months. | The user's choice. | user, 2026-12-27 (method: technical proposal) |
| D20 | An automated test compares the dashboard with fixed numbers of the seed, calculated separately from the SQL functions. As D19 changes the months, the test first moves the seeded dates back to the generated ones, inside its own transaction. It only works with the data of the seed, so it first checks that sales, returns and goals were not changed since the last reset, and otherwise says to reset. | Brief: "numbers match the seed data in a test". | brief |
| D21 | Recharts draws the charts. `react-is`, which it requires, is installed in the same version as React. | Named in the brief's stack, and both approved by the user. | brief; user, 2026-12-27 |
| D22 | One accent color, blue, for bars and lines, as a theme color that other pages can use later. Nothing depends on color alone. Each chart has its numbers in a table that can be opened. | The user wants the dashboard to look good now and the other pages in their own story. Charts alone do not work for screen readers. | user, 2026-12-27; accessibility: technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** For the current month and any past one, the company card shows what D9 lists. Its total equals the net total that a manager sees on the Sales page, the sum of the sellers, and the sum of the days.
- [ ] **AC2** With the seed, and its dates moved back as in D20, an automated test finds the expected numbers of December 2026 for both organizations: company total, goal and number of sales, the same for each seller, and the total of chosen days.
- [ ] **AC3** The ranking lists every seller with position, amount, percentage, goal and number of sales. It opens by amount, and can be sorted by the three numbers. Ties, sellers without a goal and sellers without sales follow D6 and D7. The order is kept when changing months.
- [ ] **AC4** Percentages follow D8, including 99.9%, exactly 100%, above 100%, and both negative examples.
- [ ] **AC5** The daily chart shows every day of the month, including days without sales, negative days, and days of the current month that have not come yet (empty, except in the case of D11).
- [ ] **AC6** The accumulated chart covers the whole month. The line of the accumulated total ends today in the current month, with the exception of D11, and on the last day in past ones, at the same total as the company card. The dashed line goes to the last day (D11), and disappears without a company goal.
- [ ] **AC7** Canceled sales and canceled returns never count. A return counts on its own day and month, also when the sale is from another month.
- [ ] **AC8** Owners and managers always see the dashboard. A seller with the permission sees everything in it, even with Goals and Members off. Through the API, that seller still cannot read the tables of goals and members without those permissions, nor the sales of others. The function gives them only what the page shows.
- [ ] **AC9** A seller without the permission has no link to the dashboard and gets a 404 there. The function refuses that seller, a member of another organization and an unknown organization with the same error, and signed-out callers cannot run it.
- [ ] **AC10** New sellers get the permission. After the migration, existing sellers have it only if they had both Goals and Members.
- [ ] **AC11** On the permissions page, each change that creates a conflict of D14 opens the pop-up, which names what will still be visible. It works in both directions (turning on and turning off), with both answers, also with the keyboard. The note stays while the conflict exists, and saving works in every case.
- [ ] **AC12** Sign-in, a new organization, an accepted invitation, the link of an invitation already used by a member, and the organization switcher open the dashboard, or Sales for a seller without the permission.
- [ ] **AC13** An invalid or future month in the address opens the current month, also when the function is called directly, and an invalid order opens by amount.
- [ ] **AC14** After `supabase db reset` on any day, the last sales are from today in each organization, no seeded sale, return or cancellation has a day or time in the future, and amounts, sellers and numbers of the sales are the same as before. Running `npm run db:seed` twice writes the same file.
- [ ] **AC15** The page works at 375 px and at 1280 px, without scrolling sideways, and with the keyboard. This includes the navigation of an owner, who has the most links. The numbers of both charts are also in tables. An organization without sellers, goals or sales gets a readable page.
- [ ] **AC16** Lint, typecheck, Vitest, pgTAP and build are green, with new tests covering AC1 to AC10, AC12, AC13 and the rules of AC11 and AC14. Two checks need a specific moment and are done once by hand: existing sellers in AC10 (a database that already had sellers before the migration) and "today" in AC14 (right after a reset).

## 5. Tasks

- [ ] Migrations — the new permission; its default, the existing sellers and the dashboard function. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1, AC7-AC10)
- [ ] `scripts/generate-seed.ts` and `supabase/seed.sql` — dates that follow the day of the reset (AC14)
- [ ] `src/server/dashboard/` — reading, order, positions, percentages and days (AC1, AC3-AC6, AC13)
- [ ] `src/app/org/[orgId]/dashboard/` — cards, ranking and charts; `package.json` (Recharts and `react-is`); chart color in `src/app/globals.css`; `src/components/month-nav.tsx`, to keep the order (AC1, AC3-AC6, AC15)
- [ ] `src/app/org/[orgId]/page.tsx`, `src/lib/paths.ts` and `organization-nav.tsx`, with six links at 375 px (AC9, AC12, AC15)
- [ ] `src/lib/permissions.ts`, the permissions form and a dialog component — new permission and warnings (AC11)
- [ ] `src/types/database.ts` (generated)
- [ ] pgTAP: dashboard function, seed numbers, permission defaults, isolation (AC1, AC2, AC7-AC10, AC14)
- [ ] Vitest: view rules, service, conflicts, landing page (AC3-AC6, AC11-AC13)
- [ ] Documentation — README (features, stack, demo dates, permissions, and when the tests need a reset) and `docs/PROJECT_BRIEF.md` (permission list and roles table)
- [ ] Manual test (spec §5)

**File List:** filled in during implementation.

## 6. Out of scope

- TV mode, updates in real time and highlights when a goal is reached (S5). The page shows the numbers of the moment it opens.
- Charts per seller, comparison between months, forecasts, exporting, and webhook versus manual sales.
- Saving the preferred order, per person or per organization.
- The visual review of the other pages, a dark mode switch, the deploy, and the README screenshots.
- Warnings about other combinations of permissions.

## 6.1 Dependencies and risks

- Depends on S2, S3a and S3b, all merged. S5 will reuse the ranking.
- **R1** Sellers now see the results and goals of colleagues. → It is the purpose of a ranking, and the brief says so. The permission turns it off, and D14 and D15 avoid surprises. When a seller has one sale in the month, or the company one in a day, the total is the value of that sale.
- **R2** An existing seller without Goals or Members does not get the dashboard, although the brief shows it to everyone. → A manager can turn it on.
- **R3** On the first days of a month, the demo has little data in the current month. The seed covers 54 days, so from about the 24th on, the first days of the previous month are missing (up to 8). → Expected. More days would change the demo data, and the user chose to change only the dates.
- **R4** A published demo gets old after the day it was loaded. → The README says how to load it again. An automatic reload can come with the deploy.
- **R5** Goals of the seed end in December 2027. → Known since S2.
- **R6** Recharts adds weight to one page. → Only the dashboard loads it.
- **R7** After a time zone change, a sale can be dated tomorrow (S3a R3). → The charts include its day, so the totals still match.
- **R8** Postgres cannot remove a value from an enum. → The rollback removes the function, the default and the granted rows, and leaves an unused value in the type.

## 7. Analysis resolution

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
