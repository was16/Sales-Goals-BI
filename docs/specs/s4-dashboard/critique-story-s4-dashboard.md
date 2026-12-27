# Critique — Dashboard (S4)

## Round 1 — 2026-12-27 — story rev. 1

**Verdict:** NO-GO — score 8/10

The story follows the brief and the user's six answers, marks its own proposals, and its `file:line` references are correct. Two MEDIUM findings block it. The seed test expects fixed numbers for December 2026, but D19 moves the sales, so those numbers change with the day of the reset (C1). The new function can also show goals of future months to a seller who may not see goals (C2). Both are corrections. One LOW finding needs the user's explicit yes: the `react-is` dependency (C9).

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | no | AC2 contradicts AC14 (C1); AC5 and AC6 contradict R7 (C4) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S2, S3a and S3b are merged |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | no | R3 is wrong (C3); the enum rollback is missing (C8) |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | |

### Findings

#### C1 — MEDIUM — correction — AC2 expects fixed numbers for December 2026, but D19 moves the sales out of place

- **Evidence:** AC2 says "With the seed, an automated test finds the expected numbers of December 2026". D19 and AC14 move every sale so that the last one is today, while goals keep their months. The net total of December 2026, calculated from `supabase/seed.sql`:

  | Sales moved by | Aurora Home Stores | Harbor Sports |
  | --- | --- | --- |
  | 0 days (as generated) | 131,661.47 (159 sales) | 89,192.91 (107 sales) |
  | 3 days (reset on 2026-12-27) | 150,185.03 (180 sales) | 100,112.13 (121 sales) |
  | 14 days (reset on 2027-01-07) | 188,728.18 (216 sales) | 116,436.99 (134 sales) |

- **Why it matters:** this is the brief's acceptance criterion for S4. CI loads the seed on the day it runs (`.github/workflows/ci.yml`, `supabase db start`), so a test written as AC2 says would pass one day and fail the next.
- **Fix:** decide in D20 how the test gets a fixed calendar. For example, inside its transaction it moves the seeded sales and returns back to the generated dates, then compares. Say also what happens in a local database where someone has recorded sales since the reset: the test should count only seeded rows, or the README should say to reset first.

#### C2 — MEDIUM — correction — The function can show goals of future months to a seller without the Goals permission

- **Evidence:** D13 lets the Dashboard permission show goals even with Goals off. D17 limits the page to the current month, but says nothing about the function in D18. Sellers can call functions directly through the API, and goals exist for future months (the seed has all of 2027, `scripts/generate-seed.ts:27`). No AC covers a future month in a direct call.
- **Why it matters:** a manager who turned Goals off accepted that the seller sees the goals on the dashboard, not the goals of the next months. AC8 promises that this seller cannot read goals through the API.
- **Fix:** say in D17 or D18 that the function itself refuses months after the current one in the organization's time zone, and add the direct call to AC9 or AC13. Reword AC8, because the function does return the goals that the page shows.

#### C3 — LOW — correction — R3 is wrong about when the previous month is incomplete

- **Evidence:** R3 says the previous month is complete "except on the 31st". The seed covers 54 days (2026-11-01 to 2026-12-24, `scripts/generate-seed.ts:32-33`), so the first day with sales is 53 days before the reset. Loaded on 2027-01-24, the data starts on December 2; on 2027-01-31, on December 9; on 2027-03-31, on February 6. The gap appears from about the 24th to the 27th, depending on the month, and grows to 8 days.
- **Fix:** correct R3. Generating more days would close the gap, but it changes what is in the seed, and the user's answer was "same values, only dates change". It would need a new question.

#### C4 — LOW — correction — A sale dated tomorrow breaks D11, AC5 and AC6

- **Evidence:** §2 and R7 accept that a sale can be dated one day after today, and R7 says "the charts include its day, so the totals still match". D11 says the line goes "up to today", AC6 says it "ends today" at the same total as the company card, and AC5 says the days to come are empty. With such a sale, these cannot all be true.
- **Fix:** put the exception in D11, AC5 and AC6: the line and the bars go up to today, or to the last day with a sale or return if that is later.

#### C5 — LOW — correction — "No sale in the future" is false for the time of the sale

- **Evidence:** AC14 says "no seeded sale or return is in the future". The generated times are between 15:00 and 21:00 UTC (`scripts/generate-seed.ts:141-146`), which is noon to 18:00 in São Paulo. D19 moves by whole days, so after a reset in the morning, today's sales have an `occurred_at` later than now. The Sales page orders returns by `returned_at` (`src/server/sales/service.ts`, `getSales`), so a return registered that morning could appear below a seeded one of the same day.
- **Fix:** say that the rule is about the day (`sold_on`, `returned_on`), and accept the times in a risk, or decide to limit them to the moment of the reset.

#### C6 — LOW — correction — The pop-up has no useful answer when the manager is hiding something

- **Evidence:** D14 opens the pop-up on any change that creates the conflict, and offers "to turn the hidden ones on too, or to keep the choice". This fits the user's example (turning Dashboard on). When the manager turns Goals off with Dashboard on, the first answer only undoes the click. The manager wants to hide the goals, and turning Dashboard off as well is not offered.
- **Fix:** decide what the pop-up offers in each direction. When something is turned off, offer to turn off the page that still shows it. Update AC11 ("Both answers work").

#### C7 — LOW — correction — Rounding of negative percentages is not decided

- **Evidence:** D8 says "without rounding up", and "a negative result shows its real number". For -0.5%, rounding down gives -1%, and dropping the decimals gives 0%. AC4 requires a test of negative percentages.
- **Fix:** choose one and give an example in D8.

#### C8 — LOW — correction — The rollback of the new permission is harder than the story suggests

- **Evidence:** the task asks for "Rollback SQL in the spec". §2 covers adding a value to the enum, but Postgres has no command to remove one. The type is used by the `seller_permissions` column, by `private.can`, `private.lock_organization_for` and `set_seller_permissions`, and by the policies on `goals` and `memberships` (`20261227120000_sales_and_permissions.sql:46-55`, `:70`, `:106`, `:375-379`, `:558-572`).
- **Fix:** add a risk. The simple rollback removes the function, the default and the rows, and leaves the unused value in the type.

#### C9 — LOW — user decision — `react-is` is a new runtime dependency

- **Evidence:** `CLAUDE.md` says "No new runtime dependency without asking". The brief approves Recharts (§3), but not `react-is`, and D21 marks it as a technical proposal. The reason given is sound: the lockfile only has 16.13.1.
- **Question for the user:** "Recharts needs the `react-is` package in the same version as React. Can it be added to the dependencies?" Options: (a) yes, Recharts with `react-is` (recommended); (b) no, draw the two charts by hand with SVG, without Recharts.

#### C10 — LOW — correction — The navigation will probably not fit at 375 px

- **Evidence:** the links are in one row that does not wrap (`src/app/org/[orgId]/organization-nav.tsx`, `flex w-full max-w-4xl gap-4 px-4`). An owner already has five: Sales, Goals, Members, Settings and Integrations. By my estimate they take about 360 px, and "Dashboard" adds about 85 px. I did not measure it in a browser. AC15 forbids sideways scrolling at 375 px.
- **Fix:** add this to §2 and to the navigation task, and make AC15 say that it is checked as an owner, who has the most links.

#### C11 — LOW — correction — Totals can still reveal a single sale

- **Evidence:** D13 says the dashboard "never shows single sales of other sellers", and D18 says "no single sale leaves the database". The ranking shows the amount and the number of sales, so a seller with one sale in the month has its exact value on the page. The same happens on a day with one sale in the company.
- **Fix:** say that no list or detail of sales is returned, and add this limit to R1.

#### C12 — LOW — correction — Some files are missing from the tasks

- **Evidence:** `MonthNav` must keep the order (D5, AC3), and §2 notes that it only puts the month in the address, but no task names `src/components/month-nav.tsx`. The same goes for the accent color in `src/app/globals.css` (D22), the new dialog component (D14), and `package.json` (D21). `globals.css` already has an `--accent` variable, a gray used by the shadcn components, so the new color needs another name.
- **Fix:** add them to §5.

### What is good

- The user's answers are all there, and details that he did not choose are marked as technical proposals.
- §2 found the real obstacles: RLS on sales, goals and names, the enum rule, the 1,000-row limit, and all five uses of `organizationHome`.
- D15 avoids showing existing sellers something that a manager chose to hide, and R2 states its cost.
- AC1 checks the same total in four ways: card, Sales page, sellers and days.
- D6, D7 and D9 settle ties, sellers without a goal, and a company without a goal before the spec.

## Round 2 — 2026-12-27 — story rev. 2

**Verdict:** GO — score 10/10

All twelve findings of round 1 are resolved, and none of the fixes creates a blocking problem. Five LOW findings are open, all corrections to wording or to how a rule is tested. They can be applied before or while the spec is written.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | yes | Half of AC10 needs its own way to be tested (C13); AC6 has a loose sentence (C15) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S2, S3a, S3b, Recharts and `react-is` |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | yes | R3 corrected, R8 added |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | One source to mark better (C16) |

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D20 and AC2 move the dates back inside the transaction of the test. This works: both organizations have sales on 2026-12-24 in `supabase/seed.sql`, so the distance can be found from the last day. December 2026 is never a future month, so the limit of D17 does not affect the test. |
| C2 | RESOLVED | D17 puts the limit in the SQL function, AC13 covers the direct call, and AC8 now says what the function returns. |
| C3 | RESOLVED | R3 is right: with 54 days, the gap starts between the 24th and the 27th, depending on the month before, and reaches 8 days on a 31st after a month of 31 days. |
| C4 | RESOLVED | D11, AC5 and AC6 have the exception. |
| C5 | RESOLVED | D19 limits the times to the moment of the load, and AC14 includes cancellations. |
| C6 | RESOLVED | D14 has one answer for each direction, and AC11 tests both. I went through the combinations of the three permissions: no answer creates a new conflict. |
| C7 | RESOLVED | D8 drops the decimals, with two examples, and AC4 tests them. |
| C8 | RESOLVED | R8. |
| C9 | RESOLVED | The user answered "Sim, os dois"; D21 records it. |
| C10 | RESOLVED | §2, AC15 and the navigation task. |
| C11 | RESOLVED | D13 and D18 speak of lists of sales, and R1 states the limit. |
| C12 | RESOLVED | §5 names `month-nav.tsx`, `globals.css`, `package.json` and the dialog component. |

### Findings

#### C13 — LOW — correction — The rule for existing sellers cannot be tested by the usual pgTAP tests

- **Evidence:** AC10 says that "after the migration, existing sellers have it only if they had both Goals and Members", and AC16 asks for new tests covering AC1 to AC10. Locally and in CI, migrations run on an empty database, before the seed (`.github/workflows/ci.yml`, `supabase db start`). The migration finds no sellers there, so pgTAP can only see the result of the trigger.
- **Fix:** say how this half is checked. For example, in the manual test: apply the migration to a local database that already has sellers with different permissions, then compare. Or exclude it from AC16 explicitly.

#### C14 — LOW — correction — The seed tests also depend on the day, not only on extra sales

- **Evidence:** AC16 asks for tests of "the rules of AC14", and AC14 says the last sales are from today. Such a test in `npm run test:db` passes on the day of the reset and fails the next day, on the same database. D20 only detects "other sales", but canceling or returning a seeded sale, or changing a goal, also changes the numbers. Today `README.md` only asks that local Supabase is running for `npm run test:db`.
- **Fix:** extend D20 to every test that reads the seed. State when they need a reset, and give a clear message in each case. Alternatively, test the dates in a way that does not depend on the day (both organizations end on their load day, nothing is in the future). Add the need for a reset to the README task.

#### C15 — LOW — correction — AC6 says the chart ends today, but the dashed line goes to the end of the month

- **Evidence:** AC6: "The accumulated chart ends today in the current month". D11: the dashed line "reaches the goal at an even pace on the last day of the month". Read literally, a chart that ends today would never show the goal.
- **Fix:** "The line of the accumulated total ends today…; the chart always covers the whole month."

#### C16 — LOW — correction — D13 gives the user as the source of a detail that he did not state

- **Evidence:** he said "dashboard deve ter as permissoes proprias" (plural) and gave the example of Dashboard with Goals. One permission for the whole page fits the example, and D12 and D13 are a reasonable reading. But "The permission controls the page, not each number on it" is an interpretation, and D13 has only "user" as its source.
- **Fix:** mark that part as a technical proposal, and point it out when the user approves the story, so that he can ask for separate permissions if that is what he meant.

#### C17 — LOW — correction — Small gaps in the text

- AC12 leaves out the "Open the organization" link for someone who is already a member (`src/app/invite/[token]/page.tsx:25`), although §2 lists it.
- D16 replaces S3a D23 (Sales as the landing page) and should say so, as S3a D23 did with S2 D24.
- D18 lists what the function returns without the names of the sellers. D13 needs them, because a seller without Goals and Members cannot read them in `memberships`.
- §2 cites `:565-572` for both policies. The one for `goals` is at `:558-561`.

### What is good

- The limit on future months is in the function itself, so the page and the API follow the same rule.
- The pop-up now helps a manager who is hiding something, instead of only undoing the click.
- D19 states what never changes in the demo data, and AC14 checks it.
- R1, R2 and R8 say plainly what the choices cost.
