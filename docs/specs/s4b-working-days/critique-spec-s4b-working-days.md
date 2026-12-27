# Spec critique — Working days and daily goal (S4b)

## Round 1 — 2026-12-27 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.3) · **Conformance with the story:** NOT CONFORMANT (C1, C2 and C3)

The design holds: versions in the database, rules in pure functions, and the SQL is sound. One MEDIUM finding blocks approval. When returns of today reopen a goal, the card says that the month is below its goal, while the chart and the table say "Reached" for every coming day (C1). The other seven are LOW.

Method: the migration was read, not applied. Read-only selects on the local database (PostgreSQL 17.12) checked the volatility of `extract`, array comparisons, casts, default privileges, foreign keys and the two time zones. The prototype of the rules was run with new cases. Recharts was checked by reading the installed source (3.11.3), not in a browser.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision has a FR; the reopened goal misses part of D10 and D11 (C1, C2), and three cards drop a number (C3) |
| Completeness | 25% | 4 | All sections present and every AC has a test; the list of tests to change is incomplete (C4) |
| Consistency | 20% | 4 | File and line references are right; two orders for the same list (C7) |
| Feasibility | 15% | 5 | SQL, rules, form and chart can be built as described, with one detail in the tooltip (C6) |
| Alignment | 15% | 5 | Follows the patterns of S2 to S4a and the rules of `CLAUDE.md` |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, AC1 | FR-1, FR-2 | 5.1, 5.5, 5.7 | OK |
| D2, D3, AC2 | FR-2, §3.1, §3.3 | 5.1, 5.5 | OK |
| D3, D4, AC4 | FR-5 | 5.5 (rules) | OK |
| D5 (list), AC1 | FR-4 | 5.5 (service) | OK, see C7 |
| D5, D6, D19, AC8 | FR-3, FR-6 | 5.1, 5.2, 5.5 | OK, see C5 and C8 |
| D7, D8, D9, AC5, AC6, AC7 | FR-7, NFR-3 | 5.5 (view) | OK |
| D10, AC9 | FR-7 | 5.5 (view) | Gap: C1 |
| D11, AC9 | FR-8 | 5.5 (view), 5.7 | Gaps: C1, C2, C3 |
| D12, D13, AC10 | FR-9 | 5.5 (view) | OK |
| D14, AC11 | FR-8 to FR-11 | 5.5 (view), 5.7 | OK |
| D15, AC5 | FR-10 | 5.5 (view), 5.7 | Gap: C1; see C6 |
| D16, AC12 | FR-11 | 5.5 (view) | OK |
| D17 | §1.3 | 5.2, 5.3 (existing) | OK |
| D18, AC3, AC13 | NFR-1, NFR-2, FR-12 | 5.1, 5.2, 5.4, 5.7 | OK |
| D20, AC14 | FR-14 | 5.1 | OK |
| D21, AC15 | FR-13, CON-3 | 5.3, 5.6 | OK |
| AC16 | NFR-4, NFR-5 | 5.7 | OK, see C8 |
| AC17 | all | 5.6 | OK |

AC numbers match the story. I found nothing in the spec that the story did not ask for.

### Check against the code

**SQL**

- **Names:** no conflict between parameters, variables and columns. Every column in an expression has an alias, and the column lists of `insert` are not expressions.
- **Nulls:** a null list, an empty one and a list with a null all reach SG020, because `'{1,null}' <@ '{1,2,3}'` is false. Null day, name, type and `repeats` have a code.
- **Unique indexes:** `extract(text, date)` is immutable in this version, so the yearly index is valid.
- **Trigger on `goals`:** it covers insert, change of amount and delete. No code changes the period or the seller of a goal. When an organization is deleted, the trigger does not find it and stops. The foreign key from `goal_versions` to `memberships` behaves like the one that `goals` already has (`20261226120000_goals_and_settings.sql:30-31`).
- **Currency:** the versions are deleted after the check for goals and sales, and an error undoes it.
- **"Today" goes back:** weeks and goals delete versions from today on, so the last change wins. A date removed "tomorrow" is out of the list today, because the rule asks for `until === null`. One case is left (C5). "Today" going forward needs nothing.
- **Filter of `dashboard`:** the weeks start with the version in force on the first day, which always exists (2000-01-01). The dates include removed ones that were in force in the month, February 29, and yearly dates that start in the month. Names are never included. Without own, company or charts, `calendar` is null.
- **Privileges:** the default privileges of the local database give tables and functions to `anon` and `authenticated`, so the `revoke` lines are necessary, and they are there. `tenant_isolation.test.sql:49-53` and `:201-211` also check RLS and `anon` on the new objects.
- **References:** `set_currency` is at `:471-499` and `dashboard` at `:44-173`, as the spec says.

**Rules**

- The table of §3.4 is right: 23 working days, 43.48, 43.94, and 12 × 74.36 + 74.35 = 966.67. So are 163,058.82, 93.17% and 83,695.65.
- I ran the prototype for each day of December 2026 as today, with 1 to 7 working days per week and a goal of 1,000.01. The goals from today on always add up to what was left, or to zero without working days left. The pace ends at the goal whenever a working day is left.
- Christmas added on December 27 with the date of this year does not change December 25 (D4).
- A goal set, lowered, removed, and set again follows D16.
- A sale dated tomorrow counts in the net of today, as §6 says.

**App and tests**

- `parseForm`, `TextField`, `SelectField` (with value and label), `Badge` and the native checkboxes of the permissions form are enough for §3.5.
- **Recharts:** a `Line` accepts an element or a function as `dot`, and gives it `cx`, `cy` and `value` (`es6/component/Dots.js`). `usePlotArea` is exported. The dots are drawn above the bars. A null value has no `cy`.
- **Other readers:** only `src/server/dashboard/service.ts:23` calls `dashboard`. No test depends on the note of Company progress.

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered) — correction — After a goal is reopened today, the chart and the table say "Reached" for the coming days

- **Evidence:** §3.4, step 3, gives the coming days `shareOf(goal − net of the days before today, …)`. If the goal was reached before today, that is zero, whatever happens today. Example, run with the prototype: goal 1,000.00, 1,010.00 sold on December 1, and 200.00 returned today, December 15. The net is 810.00. The card says "Returns of today brought the month below its goal. The next daily goal comes tomorrow." The table says "Reached" from December 16 on, and the tooltip "Goal reached". On December 16, the same days show 15.84.
- **Why it matters:** D10 says that if returns bring the net below the goal again, "the next days have a goal again". D15 gives zero to the coming days only "if the goal of the month was already reached". Here it is not reached, and the two parts of the page contradict each other.
- **Fix:** in the `reopened` case, the working days after today share the goal minus the net of now, and today stays at zero. The sum of AC6 is not affected, because a goal already reached is one of its exceptions. Add the case to the tests of `listDays` in §5.5. Today they only cover "a goal again after returns", without saying that the returns are of today.

#### C2 — LOW (Accuracy, requirement covered) — correction — "The next daily goal comes tomorrow" can be false

- **Evidence:** in the table of status, `reopened` comes before `no_days_left`. If today is the last working day of the month, or a day off with none left, the card promises a goal that never comes. For the day off, D11 has another text: "something is left but there are no working days left". Returns on the last days are a likely moment for this case, because it needs a goal that was already reached.
- **Fix:** use `reopened` only when there is a working day after today. Otherwise, say that the returns brought the month below its goal and that no working days are left. If tomorrow is a day off, "on the next working day" is more exact than "tomorrow"; that changes a word of D11. Add both cases to `describeToday` in §5.5.

#### C3 — LOW (Accuracy, requirement covered) — correction — Three cards do not show the working days left

- **Evidence:** D11 says that the cards show the goal of today, the net of today and the number of working days left. Its three cases only take away the daily goal. In §3.6, `reached_before`, `reached_today` and `reopened` have only the net of today.
- **Fix:** add the working days left to those rows. If it was left out on purpose, change D11 first.

#### C4 — LOW (Completeness, files and tests listed) — correction — Other checks of `dashboard.test.sql` break with the new key

- **Evidence:** §5.2 lists the checks of `charts.goal` and of the whole `own` and `company`. The new key `calendar` also breaks:
  - `visible_parts()`, which only leaves out `today` and `month` (`:27-30`), used at `:157`, `:159`, `:162`, `:169` and `:183`;
  - the comparison of the whole result of organization B (`:195-198`), beyond its `goal`;
  - the count of 6 parts for a new seller (`:210-212`), which becomes 7.
- **Fix:** add them to §5.2. In `visible_parts()`, leave out `calendar` and check it separately, so that the tests still say which parts each permission shows.

#### C5 — LOW (Feasibility, edge case) — correction — A date removed and added again after "today" goes back has two rows for the same day

- **Evidence:** a day off is removed on the 16th (`effective_until` 16). The time zone changes, today is the 15th, and the same day is added as a "Work day" (`effective_from` 15). While it is the 15th, only the new row counts. From the 16th on, both rows were in force on the 15th, and `dates.find` takes the older one. In the prototype, the goal of the 15th goes from 71.43 to 76.93 after it has passed. D19 says that the last change of a day wins. R3 accepts that the goal of that one day changes, so it is LOW.
- **Fix:** use `findLast` in `workingDays`, because `dashboard` already sorts by day and then by `effective_from`. For yearly dates with different years, sort by `effective_from` first. Add the case to `rules.test.ts`.

#### C6 — LOW (Feasibility, approach works) — correction — The tooltip does not open on a coming day off

- **Evidence:** §3.6 says that the tooltip shows "Day off" and opens on days that have not come. By default, Recharts removes null values from what the tooltip receives (`filterNull: true`, `es6/component/Tooltip.js:67` and `:173-175`). A coming day off has null in both `net` and `dailyGoal`, so the list is empty and `payload[0]` does not exist (`charts.tsx:77-78`).
- **Fix:** add `filterNull={false}` to the `Tooltip` of `DailyChart`, and a look at a coming day off to §5.7.

#### C7 — LOW (Consistency, no contradiction between sections) — correction — Two orders for the list of dates

- **Evidence:** FR-4 says "single dates from today on, and yearly dates with their next occurrence, in that order", which reads as single dates first. §3.3 sorts everything by `next` and then by name.
- **Fix:** write in FR-4 that the list is sorted by the next day on which each date happens.

#### C8 — LOW (Completeness, tests) — correction — One pgTAP test and two manual steps depend on the day

- **Evidence:**
  - **§5.1, time zones.** Kiritimati and Pago Pago are 25 hours apart. When it is the 1st in Kiritimati, it is still the previous month in Pago Pago. The current month of the first is then a future month in the second, and the trigger dates the version from the 1st, not from "today". So "the newest version is the last change, dated today" fails for the goal around the start of each month, against §6 of the spec.
  - **§5.7, step 3.** Unmarking Saturday changes nothing if no Saturday is left. That is the case now: from December 27 to 31, 2026, there is none.
  - **§5.7, step 4.** The next Sunday is January 3, outside the month of the chart.
- **Fix:** in the test, expect the later of today and the first day of the month of the goal. In the manual test, unmark a weekday that is still to come, and choose a day off that is still in the month.

### Security

- The three functions start with `private.lock_organization`, so a seller, a non-member and an unknown id get the same 42501. All five new functions have an empty `search_path`, and execute is revoked.
- The three tables have `organization_id`, RLS and explicit grants in the same migration. `goal_versions` has no policy and no grant, and its foreign key to the seller is composite.
- `dashboard` returns the calendar without names. The versions of the company goal go only to whoever sees the charts, and those of sellers to nobody.
- The service checks the role again, and every form is validated with Zod. No service role key, no secret and no new dependency. The rollback is only in the spec.

### What is good

- The trigger on `goals` gives a history to every goal, and `set_goal` and `remove_goal` stay as they are.
- The rule for past days is in one place (`versionOn` and `workingDays`), so daily goals, pace and forecast cannot disagree about a day.
- §5.5 tests the sums for every day of a month and for every size of week, and compares every field of the past days before and after a change.
- §1.1 and §1.2 explain the two main choices, with the alternatives.

## Round 2 — 2026-12-27 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.65) · **Conformance with the story:** CONFORMANT (story rev. 4)

C1 to C8 are fixed. The card and the chart now agree in every status. Three new findings, all LOW: a text that is false on the last working day (C9), a tie that the fix of C5 leaves open (C10), and two side effects of the new chart type (C11). None blocks the implementation.

Method: the migration was read, not applied, and the database was not used in this round. I wrote the status table of §3.4 as code and compared it with `listDays` of the prototype in 40,000 random months: one goal for the whole month, random weekdays, sometimes one extra date, and sales and returns until today. History, cents and pace were covered by the script of the prototype, which passes, and by round 1. Recharts was checked by reading the installed source (3.11.3), not in a browser.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered; C9 is one text in a rare case |
| Completeness | 25% | 5 | All sections are present, every FR has a test, and the tests to change are now listed |
| Consistency | 20% | 4 | Story, §3.4, §3.6 and §5 agree, except for C9 |
| Feasibility | 15% | 4 | The rules and the SQL work; details in C10 and C11 |
| Alignment | 15% | 5 | Follows the patterns of S2 to S4a and the rules of `CLAUDE.md` |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, AC1 | FR-1, FR-2 | 5.1, 5.5, 5.7 | OK |
| D2, D3, AC2 | FR-2, §3.1, §3.3 | 5.1, 5.5 | OK |
| D3, D4, AC4 | FR-5 | 5.5 (rules) | OK |
| D5 (list), AC1 | FR-4 | 5.5 (service) | OK |
| D5, D6, D19, AC8 | FR-3, FR-6 | 5.1, 5.2, 5.5 | OK, see C10 |
| D7 to D10, AC5, AC6, AC7 | FR-7, NFR-3 | 5.5 (view) | OK |
| D11, AC9 | FR-8 | 5.5 (view), 5.7 | OK, see C9 |
| D12, D13, AC10 | FR-9 | 5.5 (view) | OK |
| D14, AC11 | FR-8 to FR-11 | 5.5 (view), 5.7 | OK |
| D15, AC5 | FR-10 | 5.5 (view), 5.7 | OK, see C11 |
| D16, AC12 | FR-11 | 5.5 (view) | OK |
| D17 | §1.3 | 5.2, 5.3 (existing) | OK |
| D18, AC3, AC13 | NFR-1, NFR-2, FR-12 | 5.1, 5.2, 5.4, 5.7 | OK |
| D20, AC14 | FR-14 | 5.1 | OK |
| D21, AC15 | FR-13, CON-3 | 5.3, 5.6 | OK |
| AC16 | NFR-4, NFR-5 | 5.7 | OK |
| AC17 | all | 5.6 | OK |

AC numbers match the story. I found nothing in the spec that the story did not ask for.

### Check against the code

- **Statuses against the chart:** no difference in the 40,000 months. In `open`, the goals from today on add up to the goal minus the net before today, and the first one is the `dailyGoal` of the card, also on a day off. In `reached_before` and `reached_today`, the coming days are zero. In `reopened`, they add up to the goal minus the net of now, and there is always a working day after today.
- **Example of §5.5:** 1,000.00, with 1,010.00 on December 1 and 200.00 returned on December 15, gives zero today and 190.00 in 12 days, 15.84 for the first ones.
- **SQL:** the only change since round 1 is the order of `dates`. The columns of `goals`, `lock_organization`, `write_audit` and `day_at` are used as they exist. The trigger on `goals` finds the organization in every write that the app and the seed make, and stops when it is being deleted.
- **Memberships:** nothing in the app or in the tests deletes a membership, so the foreign key of `goal_versions` blocks nothing that works today.
- **`dashboard.test.sql`:** a new seller receives `today`, `month`, the four parts and `calendar`, which makes 7. Lines `:27-30`, `:195-198` and `:210-212` are right.
- **`dashboard_seed.test.sql`:** it reads `company` and `ranking` by column, so `net_before_today` does not break it.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.4, step 3, shares the goal minus the net of now after a reopening. D15 and §5.5 have the case, and the prototype gives the same numbers. |
| C2 | RESOLVED | `no_days_left` comes before `reopened` and also covers "none after today". D11 and §3.6 say "on the next working day". The new text has a side effect on the last working day: C9. |
| C3 | RESOLVED | The three rows of §3.6 have the working days left, with texts for zero and for only today. |
| C4 | RESOLVED | §5.2 lists the three checks, with the right count. |
| C5 | RESOLVED | `findLast` and the order by `effective_from` fix the case that was reported. A narrower one is left: C10. |
| C6 | RESOLVED | `filterNull={false}` in §3.6, and the check in §5.7, step 4. |
| C7 | RESOLVED | FR-4 has the same order as §3.3. |
| C8 | RESOLVED | §5.1 expects the later of today and the first day of the month. §5.7, steps 3 and 4, use days that are still to come, and today on the last day of a month. |

### Findings

#### C9 — LOW (Consistency, no contradiction between sections) — correction — On the last working day, a reopened goal shows "No more working days this month."

- **Evidence:** the fix of C2 sends "before ≥ goal and none after today" to `no_days_left`, and §3.6 has one text for that status. On a working day the text is false: today is one, and `workingDaysLeft` is 1. For the same reason the forecast is not null, because D13 asks only for one working day left, today included. Example: goal 100,000.00, 101,000.00 until December 30, and 20,000.00 returned on December 31. The card says "No more working days this month." and, below, "At the current rate: R$105,590.91, 105.59% of the goal" (22 working days passed and 1 left), with the month at 81,000.00. It also does not say that returns caused it. It is LOW because it needs returns on the last working day of a month that had already reached its goal.
- **Fix:** when today is a working day, use another text, such as "Returns of today brought the month below its goal. There are no working days after today." Say in §3.4 whether the forecast appears in this case. Hiding it would change D13, so the story would have to say it too. Add the text and the forecast to the case that §5.5 already has.

#### C10 — LOW (Feasibility, edge case) — correction — Two rows of the same day can also have the same `effective_from`

- **Evidence:** the order of `dates` is `effective_from`, `day`, `id`. A date is added on the 15th for the 15th, and removed on the 16th (`effective_until` 16). The time zone changes, today is the 15th again, and the same date is added as the other type (`effective_from` 15). From the 16th on, both rows were in force on the 15th, and only the random `id` decides which is last. With the prototype, one order gives a working day and the other a day off. By D19, the last change should win. The effect is one past day, after a time zone change, as in C5.
- **Fix:** order by `c.effective_from, c.effective_until, c.day, c.id`. Nulls come last in Postgres, so the row that is still in the list, or the one removed later, wins.

#### C11 — LOW (Feasibility, approach works) — correction — `ComposedChart` changes the cursor, and the invisible line has an active dot

- **Evidence:**
  - Recharts draws the band behind the day only when the chart is a `BarChart` (`es6/component/Cursor.js`, `chartName === 'BarChart'`). In a `ComposedChart` the cursor is a vertical line, with `#ccc` as the default color, and the current `cursor={{ fill: "var(--muted)" }}` (`charts.tsx`, `DailyChart`) no longer sets its color.
  - `activeDot` of `Line` is `true` by default (`es6/cartesian/Line.js:140`), and draws a circle with a white border at the point (`es6/component/ActivePoints.js`), also where the daily goal is zero and §3.6 says that nothing is drawn. The `pace` line already uses `activeDot={false}`.
- **Fix:** in §3.6, add `activeDot={false}` to the `Line` and set the cursor for a line, `{ stroke: "var(--border)" }`, as in `AccumulatedChart`.

### Security

No change since round 1. The three functions start with `private.lock_organization`. The three tables have `organization_id`, RLS and explicit grants in the same migration. `goal_versions` cannot be read by clients. `calendar` has no names, and is null for whoever sees only the ranking. No new dependency, no service role key, and the rollback is only in the spec.

### What is good

- The order of the statuses is now a table with exact conditions, which can be tested line by line.
- The fixes changed the story first (D11 and D15), so the two documents say the same.
- The manual test works on any day of the month.
