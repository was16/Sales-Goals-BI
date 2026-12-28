# Story — Working days and daily goal (S4b)

> **Status:** Done (implemented, tested and merged by the user, 2026-12-27). The user asked the agent to run the manual test. Validation: approved in round 1. Rev. 4. Story analysis: GO in round 2, 9/10; rev. 4 clarifies D11 and D15 after the spec review. [Spec](spec-s4b-working-days.md) approved in round 2, score 4.65
> **Branch:** `feat/s4b-sales` (already created by the user)
> **Original request:** "fiz o merge, pode iniciar-demanda S4b na branch nova". Brief, `docs/PROJECT_BRIEF.md` §6: "**S4b — Working days and daily goal** - Owner/manager chooses the working days of the week and the holidays of the organization. - The daily goal is what is left of the monthly goal divided by the working days left, so it adjusts itself every day. - Acceptance: days off have no goal; the daily goals always add up to what is left of the monthly goal." From the review of S4a: "é interessante para mostrar uma meta variavel, se ficar abaixo da meta em um dia no proximo a meta tem que ser maior para compensar o dia perdido, com essa linha da pra prever se a meta sera batida" and "dias uteis definidos pelo owoner e manager, assim permitidno seleciona os feriados caso tenham, um dia n trabalhado n deve contar meta pois n irao vender"
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — two histories (calendar and monthly goals) so that past days never change, new settings, and new rules in every part of the dashboard that shows a goal.

---

## 1. Objective

The dashboard says how much of the month is left, but not what to sell today. Its even pace also counts Sundays and holidays, when nobody sells.

With S4b, owners and managers say on which days the organization works. Each working day then gets a goal: what is left of the month, divided by the working days left. A bad day makes the next goals higher and a good day makes them lower. A forecast says where the month ends at the current rate.

It closes the features of the MVP. The design review, the deploy and the screenshots come after.

## 2. Findings

**Database**
- `public.dashboard` returns the totals of a month, the goal, and the net of each day that had sales or returns (`supabase/migrations/20261229120100_dashboard.sql:44-173`). A part that the person cannot see is null. It is the only source of the page.
- `goals` keeps only the current amount: `set_goal` overwrites it (`20261226120000_goals_and_settings.sql:172-174`) and `remove_goal` deletes the row (`:203-207`). The old amounts exist only inside the payload of `audit_log`, so today nothing can tell the page which goal a past day had.
- Closed months refuse goal changes (SG003, `:138` and `:199`).
- The net of a past day never changes: sales and returns can be canceled only on their own day (`20261227120000_sales_and_permissions.sql:264` and `:355`), and a return counts on the day it is registered (`:320`). The exception is a time zone change, which can leave a sale dated tomorrow (S3a R3).
- Writes to settings go through functions that call `private.lock_organization`, which refuses sellers and non-members with one error (`20261226120000_goals_and_settings.sql:73-94`), and log with `private.write_audit` (`:96-116`). SG019 is the last error code in use.
- Members cannot read the time zone (`:341-343`), so "today" must come from the database.
- An organization is created by a function (`:279-309`), but the seed and most pgTAP files insert it directly. They also insert goals directly (`scripts/generate-seed.ts:234-238`, `supabase/tests/dashboard.test.sql`).
- Reading `goals` needs the permission `view_goals` (`20261227120000_sales_and_permissions.sql:558-572`).

**App**
- The rules of the page are in `src/server/dashboard/view.ts`. `listDays` spreads the goal over all days of the month (`:87-109`), which D11 of S4a left for this story to change.
- The note of each permission says what its part shows. "Company progress" says "The company total and goal." (`src/lib/permissions.ts:29-33`).
- `ProgressCard` (`src/app/org/[orgId]/dashboard/progress-card.tsx`) is shared by "Your month" and "Company". `DailyChart` has only bars, and `AccumulatedChart` has the accumulated line and "Even pace to the goal" (`charts.tsx:66-166`). Each chart has its numbers in a table (`page.tsx:170-246`).
- The Settings page is only for owners and managers (`getSettings` calls `requireManager`, `src/server/organizations/service.ts:108-109`). Its forms follow one pattern (`src/app/org/[orgId]/settings/settings-forms.tsx`).

**Demo data**
- The seed has sales on every day of the week (`scripts/generate-seed.ts:152`), and moves them so that the last one is today. Goals keep their months and are inserted at load time, for 2026 and 2027 (`:28`, `:123-132`).

**Roles affected:** owners and managers edit the calendar and see everything. Sellers see daily goals and forecasts only inside the parts of the dashboard that they already see, and have no access to the calendar settings, neither on the page nor through the API. A non-member gets the same 404 as today.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | Owners and managers choose the working days of the week in Settings. It is Monday to Friday until they change it, also in existing organizations. At least one day must be chosen. | The user's choice. Without any working day there is no daily goal. | user, 2026-12-27 (at least one day: technical proposal) |
| D2 | They also keep a list of dates. Each has a date from 2000 to 2099, a name of 1 to 80 characters and a type: **Day off** (a holiday) or **Work day** (for example, the Sunday before Christmas). A day off can repeat every year. | The user's choice. An extra working day rarely falls on the same date every year, so only days off repeat. 2099 is already the last year of the month pages. | user, 2026-12-27 (repeat only for days off, and limits: technical proposal) |
| D3 | A single date wins over a yearly one, which wins over the day of the week. The list has at most one single date per day and one yearly date per day and month. | A "Work day" can then cancel a yearly holiday for one year. Two rules for the same day would contradict each other. | technical proposal |
| D4 | A yearly date applies from its first date on, on the same day and month. Its first date can be in the past, so Christmas can be added on December 27 with the date of this year; by D5, it only counts from its next occurrence. February 29 applies only in leap years. | Moving February 29 to another day would be a guess. | technical proposal |
| D5 | Changes to the calendar apply from today on. Past days keep the goal that they had, and also stay working days or days off as they were. A single date before today cannot be added. Removing a date does not change the days before today. Single dates that have passed leave the list, but still count for their month. A yearly date shows its next occurrence. | The user's choice. | user, 2026-12-27 (list: technical proposal) |
| D6 | The same holds for the monthly goal: when it is set, changed or removed during the month, past days keep their daily goal, and the difference is spread from today on. | The user's choice. | user, 2026-12-27 |
| D7 | The daily goal of a working day is what was left of the monthly goal at the start of that day, divided by the working days left, that day included. "Left" is the goal minus the net of the days before. It uses the goal and the calendar as they were at the end of that day or, for today, as they are now. | Brief. The goal of today does not move while the team sells, only when a manager changes the goal or the calendar. | brief; user, 2026-12-27 (start of the day: technical proposal) |
| D8 | From today to the end of the month, the working days share what is left equally. Cents that cannot be divided go to the first days, one each, so the sum is exact. | Brief: the daily goals always add up to what is left. | brief (cents: technical proposal) |
| D9 | A day off has no goal. Its sales still count in every total, and so reduce the next daily goals. | The user's choice: nobody sells on a day off. If someone does, the sale is real. | user, 2026-12-27 (sales on days off: technical proposal) |
| D10 | When nothing was left at the start of a day, its daily goal is zero, shown as "Reached". If returns bring the net below the goal again, the next days have a goal again. | A negative goal makes no sense. | technical proposal |
| D11 | In the current month, "Your month" and "Company" show the goal of today, the net of today, and the number of working days left, today included. On a day off they say so, and show the net of today and the daily goal of the next working days. In three cases they show no daily goal and say why: the goal was reached before today, the goal was reached with the sales of today, or something is left but there are no working days left. If returns of today reopen a goal that was reached before today, they say that the daily goals start again on the next working day, if there is one. Without a monthly goal, they show the net of today, the working days left and the forecast amount, and no daily goal. | It is what a seller needs to know in the morning. With the month already reached, another goal for tomorrow would contradict the card. | user, 2026-12-27 (contents: technical proposal) |
| D12 | They also show a forecast: the net until yesterday divided by the working days that have passed, for all working days of the month, with its percentage of the goal. The net includes sales on days off, as every total does (D9). For example, "At the current rate: R$163,000.00, 93.14% of the goal". | The user's choice. | user, 2026-12-27 (sales on days off: technical proposal) |
| D13 | The forecast is the net until yesterday plus that average for each working day left, today included. It is never below the net so far. It appears only when at least one working day has passed and at least one is left. Without a goal, it has no percentage. | Counting today's partial sales would make the forecast fall every morning. With no days behind or ahead there is nothing to project. | technical proposal |
| D14 | Months that are over show no daily goal and no forecast in the two cards. Their charts show the daily goals that each day had. | The month has a result, not a forecast. | technical proposal |
| D15 | The chart of sales per day marks the daily goal of the company on each working day, over the bars, including the days that have not come. Days off have no mark. If the goal of the month was already reached, also with the sales of today, the coming days have a goal of zero (D10). If returns of today reopened it, the coming working days share what is left now. The table has the same numbers, and says "Day off". | The user wants to see the goal vary, and to foresee whether it will be reached. | user, 2026-12-27 (drawing: technical proposal) |
| D16 | The even pace of the accumulated chart changes only on working days. If the goal or the calendar changes during the month, the line keeps its past points and goes from there, in equal steps, to the current goal on the last working day. It falls if the new goal is below it. When a goal is set during the month, the line starts from the net at the end of the day before. It stops when the goal is removed. | Same rule as D5 and D6. Without changes it is the goal divided by all working days. Starting at zero in the middle of the month would ask for what was already sold. | user, 2026-12-27 (method: technical proposal) |
| D17 | The ranking does not change. | It compares results of the month. | technical proposal |
| D18 | No new permission. The daily goal and the forecast belong to the part where they appear. The only number that a part did not show before is the net of today, in Company progress: a seller without Charts now sees it, and the note of that permission says so. The names of the dates are sent only to owners and managers. | The user's choice: the goal of today only makes sense beside what was sold today, and the manager decides knowing it. | user, 2026-12-27 (net of today); technical proposal |
| D19 | To keep the past, the database stores since when each version of the calendar and of the monthly goals applies. On the same day, the last change wins. Clients cannot read the versions of the goals. Every goal has a history, however it was written. Existing goals count as known since the first day of their month. Changing the currency, which is only possible without goals and sales, deletes the versions. | Calculating again from the versions gives the same result every time and needs no daily job. Reading the versions would go around the permission for goals. Amounts are never converted (S2), so old versions would be wrong in the new currency. | technical proposal |
| D20 | Every change to the calendar is logged in `audit_log`, in the same transaction. | Rule of the project since S2. | technical proposal |
| D21 | In the demo, Aurora works from Monday to Saturday, with Christmas and New Year's Day as yearly days off. Harbor keeps Monday to Friday. The seeded calendar counts from before the first sale, and each seeded goal from the first day of its month. Sales do not change, so some are on days off. | Shows both cases. Changing the sales would change the numbers of S4a's test. | technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** An owner or a manager saves the working days of the week, and adds and removes dates with name, type and yearly repetition. The list follows D5. New and existing organizations start with Monday to Friday and no dates.
- [ ] **AC2** Refused with a clear message, also when the database function is called directly: no day of the week, an unknown day, a single date before today, a date outside 2000 to 2099, an invalid date, a name that is empty or longer than 80 characters, a "Work day" that repeats, and a second date for the same day (D3).
- [ ] **AC3** Sellers have no access to the calendar settings, on the page or through the API. A seller, a member of another organization and an unknown organization get the same error from each write function. Nobody writes to the tables directly, nobody reads the versions of the goals, and the tables are isolated between organizations.
- [ ] **AC4** Whether a day is a working day follows D3 and D4: weekday, single date, yearly date, a "Work day" over a yearly day off, a yearly date before its first year, and February 29.
- [ ] **AC5** Days off have no daily goal, on the cards, in the chart and in the table.
- [ ] **AC6** In the current month, the daily goals from today to the last day add up exactly to the monthly goal minus the net until yesterday, also when the cents do not divide, and when today is a day off. The exceptions are a goal already reached (D10, D15), or no working days left.
- [ ] **AC7** With the same goal and calendar, and two working days in a row, the first one starting with something left: after a day below its goal the next goal is higher, and after a day above it, lower. The division of cents can move it by one cent. Sales of today do not change the goal of today.
- [ ] **AC8** After a change to the calendar or to the monthly goal, the daily goals, working days and even pace of the days before today are the same as before the change, and the days from today on use the new values. This includes a goal set, changed or removed during the month, two changes on the same day, closed months, and a change made after the time zone moved "today" one day back, which also wins from today on. After a change of currency, no old amount appears.
- [ ] **AC9** The cards show what D11 says in each case: working day, day off, goal reached before today, goal reached today (on a working day and on a day off), goal reopened by returns of today, no working days left, no goal.
- [ ] **AC10** The forecast follows D12 and D13: a normal month, first working day, no working days left, no goal, sales of today above the projection, and negative net.
- [ ] **AC11** Past months show no goal of today and no forecast on the cards. Their charts show the daily goals and the even pace.
- [ ] **AC12** The even pace changes only on working days. When there is a goal and a working day on or after the last change, it ends exactly at the current goal. Tests include a goal set, raised, lowered, removed, and removed and set again during the month.
- [ ] **AC13** Each person receives only the numbers of the parts that they can see, as in S4a: the function sends no net or goal of a hidden part, and never the names of the dates. The note of Company progress on the permissions page mentions the sales of today.
- [ ] **AC14** Every change to the calendar is in `audit_log`, with who made it and the values. Saving without any change logs nothing.
- [ ] **AC15** After `supabase db reset`, the demo shows daily goals for every working day of the current month, the calendars of D21, and the numbers of S4a unchanged. Running `npm run db:seed` twice writes the same file.
- [ ] **AC16** The settings and the dashboard work at 375 px and 1280 px, without scrolling sideways, and with the keyboard. Nothing depends on color alone.
- [ ] **AC17** Lint, typecheck, Vitest, pgTAP and build are green, with new tests covering AC1 to AC15.

## 5. Tasks

- [x] Migration — weekly schedule and dates with their history, goal history, write functions, and the dashboard function with the calendar. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1-AC4, AC8, AC13, AC14)
- [x] `src/server/calendar/` — schema, reading, writing and actions; the rule for working days (AC1-AC4)
- [x] `src/server/dashboard/` — daily goals, forecast and even pace (AC5-AC13)
- [x] `src/app/org/[orgId]/settings/` — the working days and the list of dates (AC1, AC2, AC16)
- [x] `src/app/org/[orgId]/dashboard/` — cards, charts and tables (AC5, AC9-AC12, AC16)
- [x] `src/lib/permissions.ts` — the note of Company progress (AC13)
- [x] `scripts/generate-seed.ts` and `supabase/seed.sql` (AC15); `src/types/database.ts` (generated)
- [x] pgTAP: write functions, isolation, history, dashboard function, seed (AC1-AC3, AC8, AC13-AC15)
- [x] Vitest: working days, daily goals, forecast, pace, service and actions (AC1, AC2, AC4-AC12)
- [x] Documentation — README (features, demo) and `docs/PROJECT_BRIEF.md` (data model, S4b, roles table)
- [x] Manual test (spec §5.7), run by the agent at the user's request (2026-12-27)

**File List:**

New:

- `supabase/migrations/20261230120000_working_days.sql`
- `src/server/calendar/schema.ts`, `rules.ts`, `service.ts`, `actions.ts`
- `src/app/org/[orgId]/settings/calendar-forms.tsx`
- `supabase/tests/calendar.test.sql`
- `tests/server/calendar/schema.test.ts`, `rules.test.ts`, `service.test.ts`

Changed:

- `src/server/dashboard/schema.ts`, `view.ts`
- `src/app/org/[orgId]/settings/page.tsx`
- `src/app/org/[orgId]/dashboard/page.tsx`, `charts.tsx`, `progress-card.tsx`
- `src/lib/permissions.ts`
- `scripts/generate-seed.ts`, `supabase/seed.sql` (generated)
- `src/types/database.ts` (generated)
- `supabase/tests/dashboard.test.sql`, `dashboard_seed.test.sql`, `settings.test.sql`, `tenant_isolation.test.sql`
- `tests/server/dashboard/view.test.ts`, `service.test.ts`, `tests/server/actions.test.ts`
- `README.md`, `docs/PROJECT_BRIEF.md`
- `docs/specs/s4b-working-days/story-s4b-working-days.md` (tasks and this list)

## 6. Out of scope

- Ready-made lists of national or local holidays, and holidays without a fixed date (Easter, Carnival) that repeat by themselves: each year has its own entry.
- Working hours, half days, different weights per day, and calendars or vacations per seller.
- Daily goals typed by hand.
- Editing a date in the list: it is removed and added again.
- Blocking sales on days off.
- Daily goals in the ranking, on the Goals page and in TV mode (S5).
- A page for the audit log or for the history of the calendar.

## 6.1 Dependencies and risks

- Depends on S4a, merged on 2026-12-27. S5 can reuse the daily goal.
- **R1** Two histories make the calculation harder to follow. → The rule is in pure functions with unit tests, and the database only keeps and returns the versions.
- **R2** Goals changed before this story have no history. → They count as known since the start of their month (D19). No daily goal was shown before. The even pace does change once, also in past months, because it now counts only working days: with a goal of 175,000 and Monday to Friday, December 15, 2026 goes from 84,677.42 to 83,695.65.
- **R3** After a time zone change, "today" can go back or forward one day, and a sale can be dated tomorrow. → The change made last wins from today on, and totals still match. The goal of that one day can change.
- **R4** Early in the month, the forecast rests on few days and varies a lot. → Expected. It is an average, and the text says "At the current rate".
- **R5** The demo has sales on days off. → Expected (D21). It also shows that they count.
- **R6** An organization that works on weekends sees higher daily goals until someone sets its days. → The default is the user's choice, and the settings are one click away.

## 7. Analysis resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → D16 and AC12: starting point, falling line and removed goal.
- C2 → D11, D15, AC6 and AC9: a goal reached today.
- C3 → the user accepted it with a note on the permission (2026-12-27) → D18, AC13, task.
- C4 → D19 and AC3.
- C5 → R2, with the example.
- C6 → AC7.
- C7 → D12.
- C8 → D2, AC2 and AC8.
- C9 → D4 and D5: a yearly date accepts a first date in the past, and passed dates leave the list.
- C10 → D19, D21 and §2.
- C11 → §2.

**Round 2 (rev. 2 → rev. 3)** — GO

- C12 → D11 and AC9.
- C13 → D11.
- C14 → D19 and AC8.
- C15 → AC7.
- C16 → D2 and AC2.

**Spec review, round 1 (rev. 3 → rev. 4)**

- C1 → D15: the coming days have a goal when returns of today reopen the month.
- C2 → D11: "on the next working day" instead of "tomorrow", and only if there is one.
