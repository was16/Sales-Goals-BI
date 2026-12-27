# Spec critique — Dashboard (S4)

## Round 1 — 2026-12-27 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.3) · **Conformance with the story:** NOT CONFORMANT (one deviation, C1)

The design holds. The SQL is sound, the permission is checked first, and every seed number in §5.2 is right. One MEDIUM finding blocks approval: a month without sales loses both charts, although AC5 and AC6 ask for them (C1). The other five are LOW.

Method: the SQL was checked by reading, not by running it. The seed numbers were recalculated from the text of `supabase/seed.sql` with a new script, outside the repository. Recharts is not installed, so its behavior was not checked; only its published requirements were.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision is covered; C1 and C2 miss part of AC5, AC6 and AC15 |
| Completeness | 25% | 4 | All sections present; gaps in the manual test and in the seed test (C4, C5) |
| Consistency | 20% | 4 | References are valid; §2.4 conflicts with FR-6 and FR-7 (C1) |
| Feasibility | 15% | 5 | The SQL, the seed update, the dialog and the packages work as described, as far as reading shows |
| Alignment | 15% | 5 | Follows S3a and S3b; one repeated helper (C6) |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D9, AC1 | FR-1, FR-3, NFR-2 | 5.1, 5.2, 5.4, 5.6 | OK |
| D20, AC2 | FR-1 | 5.2 | OK, see C5 |
| D4, D5, D6, D7, AC3 | FR-4 | 5.4, 5.6 | OK |
| D8, AC4 | FR-5 | 5.4 | OK |
| D10, AC5 | FR-6 | 5.4, 5.6 | Gap: C1 |
| D11, AC6 | FR-7 | 5.4, 5.6 | Gap: C1 |
| D2, D3, AC7 | FR-1 | 5.1 | OK |
| D13, D18, AC8 | FR-1 | 5.1, 5.6 | OK, see C3 |
| D16, D18, AC9 | FR-1, FR-10, NFR-1 | 5.1, 5.3, 5.4, 5.6 | OK |
| D12, D15, AC10 | FR-8 | 5.1, 5.5 | OK |
| D14, AC11 | FR-9, NFR-3 | 5.4, 5.6 | Gap by hand: C4 |
| D16, AC12 | FR-10 | 5.4, 5.6 | Gap by hand: C4 |
| D17, AC13 | FR-2 | 5.1, 5.4 | OK |
| D19, AC14 | FR-11 | 5.2, 5.5 | OK |
| D22, AC15 | NFR-3, NFR-4 | 5.6 | Gaps: C1, C2 |
| AC16 | all | 5.5 | OK |
| D21 | NFR-5, §3.5 | 5.5 | OK |

AC numbers match the story. The only addition is the one in §2.4 (C1).

### Check against the code

- **Names in plpgsql:** no conflict. Every `organization_id` in a query has an alias or the function name, no table read here has a column called `month`, and `today`, `first_day` and `next_month` are not columns either.
- **Limits on the month:** null, `infinity`, `-infinity`, future months and years before 2000 all fall to the current month.
- **Volatility and `search_path`:** a `stable` function uses the snapshot of the calling query for all its statements, which gives NFR-2. Every table and private function has its schema. A null or unknown organization makes `private.can` false, so the error is the same 42501.
- **Company goal:** the subquery returns one row at most, because of `unique nulls not distinct` (`20261226120000_goals_and_settings.sql:29`).
- **`sales_total`:** same filters and same limits (`20261227120000_sales_and_permissions.sql:445-468`), so the totals match.
- **Enum:** the value is added in one file and used in the next, so it is committed before its first use. It goes to the end of the type, which decides the order in the tests and in `audit_log`.
- **Default permissions:** only S3a defines `grant_default_permissions` (`:165-183`). `create or replace` keeps its revoke.
- **Seed update:** `date - date` is an integer, as `make_interval(days => …)` needs. `least` ignores nulls, so the `case` is necessary. All times are between 15:00 and 22:00 UTC, the same local day in both time zones. No check or trigger on `sales` or `sale_returns` reacts to the change.
- **Seed numbers:** all of §5.2 is correct: both December tables, November, the six days, 386 and 248 sales, 25 canceled (17 and 8) and 35 returns (20 and 15).
- **Existing tests that break:** `permissions.test.sql:37, 51, 60, 91`, `sales.test.sql:237`, `tenant_isolation.test.sql:122` and `tests/lib/paths.test.ts:5`. All are in files listed in §3.9.
- **Radix focus:** §3.7 is right. On close, the modal content cancels the default focus and focuses only the trigger (`node_modules/@radix-ui/react-dialog/dist/index.mjs:214-217`), so without a trigger the focus is lost. `AlertDialog` passes `onCloseAutoFocus` on, and first focuses the Cancel button, which here keeps the choice.
- **Conflicts:** I went through the combinations of the three View permissions. No answer to a pop-up leaves one of its conflicts or creates another.
- **Next.js 16.5.3:** pages are not reused from the client cache by default (`staleTimes.dynamic` is 0). `revalidatePath` in a server action also refreshes the pages already visited (`node_modules/next/dist/docs/app/api-reference/functions/revalidatePath.md:19`). So the dashboard shows a new sale without a change in `sales/actions.ts`.
- **Callers of `organizationHome`:** the five of the story, and no other.
- **Packages:** `react-is` 19.3.1 is published. Recharts 3.11.3 accepts React 19 and asks for `react-is` as a peer.
- **Colors:** contrast with the card is 4.13 in light and 5.22 in dark (with `#171717`), above the 3:1 for graphics. Nothing uses `--chart-1` today.

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered) — correction — A month without sales or returns loses both charts

- **Evidence:** §2.4 and §3.5 item 4 replace both charts with "No sales or returns in this month." when `hasMovements` is false. AC5 asks for "every day of the month, including days without sales". AC6 says that the dashed line goes to the last day and disappears only "without a company goal". §2.4 cites AC15, but that sentence is about an organization "without sellers, goals or sales". The story does not have this extension.
- **Why it matters:** every organization is in this state on the first day of each month until its first sale. That is when the pace to the goal is useful, and the page hides it although a goal exists.
- **Fix:** use the sentence only when there is also no company goal. With a goal, show both charts, with zeros and the dashed line. Then add the remaining case to AC5 and AC6 as an exception, or keep the charts always. To keep §2.4 as it is, change the story first. Add this case to `view.test.ts`.

#### C2 — LOW (Accuracy, requirement covered) — correction — The table of the accumulated chart leaves out part of the dashed line

- **Evidence:** §3.5 says that days after `lastDay` have no line and "the table leaves them out". But `pace` exists "for all days" (§3.3) and the chart draws it to the end of the month. AC15 says that the numbers of both charts are also in tables.
- **Fix:** list every day in that table when there is a goal, with "–" for the accumulated total of days to come.

#### C3 — LOW (Accuracy, no phantom requirement) — correction — The function also returns the ids of the sellers

- **Evidence:** §3.1 returns `'id', m.id`, while its comment says "Returns only totals, goals and names". D18 lists names, totals and goals, and AC8 says that the function gives "only what the page shows". A seller without Goals and Members cannot read these ids today (`20261227120000_sales_and_permissions.sql:563-572`). They give access to nothing, so this is about the promise, not a leak.
- **Fix:** remove the id. The function already orders by name and id, and JavaScript sorting is stable, so ties by name keep that order and the page can use the index as the key. Otherwise, keep it and correct the comment and D18.

#### C4 — LOW (Completeness, every FR has a test) — correction — The manual test skips paths of AC11 and AC12

- **Evidence:** AC11 asks for both directions, each with both answers. §5.6 only covers "off, keep" (step 5) and "on, accept" (step 7). Escape and the return of the focus to the checkbox have no step, and no automated test covers the form. For AC12, steps 1, 8 and 9 cover sign-in and a new organization, but not an accepted invitation, the link of an invitation already used, or the switcher.
- **Fix:** add "off, turn off Dashboard too", "on, keep" with Escape, and a look at the focus after closing. Add the three missing ways to open an organization; after step 9 the owner has two, so the switcher is there.

#### C5 — LOW (Consistency, valid references) — correction — The seed test has an ambiguous check and missing values

- **Evidence:**
  - "The dates of both organizations cover 54 days" is true from the first to the last day. A count of different days gives 54 for Aurora, but 53 for Harbor.
  - Step 1 checks the sum of the sales, and the goals, but the spec gives only the counts of sales.
- **Fix:** say "the first day is 53 days before the last". Add the values:

| | Sum of sales | Sum of returns | Goals | Sum of goals |
| --- | --- | --- | --- | --- |
| Aurora | 345,674.75 | 14,684.84 | 144 | 9,663,500 |
| Harbor | 213,807.50 | 8,816.98 | 96 | 5,876,000 |

  Harbor also has a negative day, 2026-11-24 (-376.27), which is a good fixed case for AC5.

#### C6 — LOW (Alignment, code patterns) — correction — Two details missing in §3.9

- The README row leaves out "when the tests need a reset", which the story asks for in §5. The seed test makes it necessary (§6).
- `view.ts` works in cents, and `toCents` already exists twice, private in `src/server/goals/summary.ts:5` and `src/server/sales/view.ts:23`. Say where the shared one goes, instead of writing a third copy.

### Security

- The function checks the permission before it reads anything, has an empty `search_path`, and is revoked from `public` and `anon`. The private helpers stay closed.
- Policies do not change, so a seller still cannot list the sales of others. The limit on future months is in the function itself.
- Inputs are validated: the organization id and permission by `requirePermission`, the month by `isMonth`, the order by Zod.
- No new table, no service role key, no secret. Both new dependencies were approved by the user (story D21). The rollback is only in the spec.

### What is good

- The seed numbers come from a source separate from the SQL, and a second calculation gives the same result.
- The spec names the trap of `least` with null, and two checks would catch it.
- The landing page is decided when the organization opens, so the five callers stay as they are.
- §6 warns that the old form would remove the new permission between the migration and the deploy.

## Round 2 — 2026-12-27 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.8) · **Conformance with the story:** CONFORMANT

All six findings of round 1 are resolved, and the fixes broke nothing. One new LOW finding: an existing test file will fail after the change to `organizationHome`, and §3.9 does not list it (C7). Round 1 missed it too.

Method: read-only, as in round 1. The SQL was read, not run. The seed numbers were calculated again from the text of `supabase/seed.sql`, with a script outside the repository. Recharts is not installed, so the behavior of the charts is still unchecked; §5.6 covers it by hand.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered; no phantom requirement |
| Completeness | 25% | 4 | All sections and tests present; one affected test file is not listed (C7) |
| Consistency | 20% | 5 | §2.4, FR-6, FR-7 and §3.5 now agree; references are valid |
| Feasibility | 15% | 5 | SQL, seed update, dialog and redirect work with the current code, as far as reading shows |
| Alignment | 15% | 5 | Follows S3a and S3b; `toCents` is now shared |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D9, AC1 | FR-1, FR-3, NFR-2 | 5.1, 5.2, 5.4, 5.6 | OK |
| D20, AC2 | FR-1 | 5.2 | OK |
| D4, D5, D6, D7, AC3 | FR-4 | 5.4, 5.6 | OK |
| D8, AC4 | FR-5 | 5.4 | OK |
| D10, AC5 | FR-6 | 5.4, 5.6 | OK |
| D11, AC6 | FR-7 | 5.4, 5.6 | OK |
| D2, D3, AC7 | FR-1 | 5.1 | OK |
| D13, D18, AC8 | FR-1 | 5.1, 5.6 | OK |
| D16, D18, AC9 | FR-1, FR-10, NFR-1 | 5.1, 5.3, 5.4, 5.6 | OK |
| D12, D15, AC10 | FR-8 | 5.1, 5.5 | OK |
| D14, AC11 | FR-9, NFR-3 | 5.4, 5.6 | OK |
| D16, AC12 | FR-10 | 5.4, 5.6 | OK, see C7 |
| D17, AC13 | FR-2 | 5.1, 5.4 | OK |
| D19, AC14 | FR-11 | 5.2, 5.5 | OK |
| D22, AC15 | NFR-3, NFR-4 | 5.6 | OK |
| AC16 | all | 5.5 | OK |
| D21 | NFR-5, §3.5 | 5.5 | OK |

AC numbers match the story. §2.4 has no extension.

### Check against the code

- **Seed numbers:** every value of §5.2 matches, including the new table for step 1, both months, all sellers and the listed days. Both organizations have sales on 2026-11-01 and 2026-12-24, so "53 days before" is right for both.
- **Function without ids:** nothing else in the spec needs them. Order, positions and ties come from the names and numbers, and the function keeps a fixed order for equal names.
- **Conflicts:** I went through the changes of the three View permissions again. Accepting always removes the pairs of the pop-up and creates no other.
- **Manual steps 5 to 8:** the state after each step leads to the next. In step 7, turning Members off while Dashboard is off gives no pop-up; turning Dashboard on then does, so Escape covers "turning on, keep".
- **`toCents`:** the two copies are identical (`src/server/goals/summary.ts:5`, `src/server/sales/view.ts:23`), so sharing it changes no result.
- **`organizationHome`:** still the five callers of the story. `tests/server/actions.test.ts` checks two of them (C7).
- **Focus after the pop-up:** a handler in `onCloseAutoFocus` runs before the one of Radix, which without a trigger moves the focus nowhere (`node_modules/@radix-ui/react-dialog/dist/index.mjs:214-217`). §3.7 works.
- **CI:** the database job loads the migrations and the seed before `test:db` (`.github/workflows/ci.yml`), so the seed test has its data.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.5 item 4: both charts always appear, with zeros and the even pace; §2.4 is empty; the case is in `listDays` (§5.4) |
| C2 | RESOLVED | §3.5: the accumulated table lists the days to come when there is a goal |
| C3 | RESOLVED | §3.1 no longer returns `id` |
| C4 | RESOLVED | §5.6 steps 5 and 7 cover both directions, both answers, Escape and the focus; steps 9 and 10 cover the switcher and both invitation paths |
| C5 | RESOLVED | §5.2: new wording, table for step 1 and the negative day; all values checked again |
| C6 | RESOLVED | §3.3 and §3.9: `toCents` in `src/lib/money.ts`; README row with the reset |

### Findings

#### C7 — LOW (Completeness, files listed) — correction — An existing test that breaks is not in §3.9

- **Evidence:** `tests/server/actions.test.ts:146-159` ("landing pages") expects `/org/<id>/sales` after creating an organization (line 151) and after accepting an invitation (line 158). §3.4 changes `organizationHome` to `/org/<id>`, so both fail. §3.9 lists only `tests/lib/{paths,money}.test.ts` and `tests/server/permissions/schema.test.ts` as changed. Round 1 said that every test that breaks was listed; that was wrong.
- **Why it is LOW:** `npm test` in §5.5 shows it at once, and the design does not change.
- **Fix:** add the file to §3.9, with both expectations as `/org/<id>` and test names that no longer say "Sales". Cite it in §5.4 for AC12, because it covers two of the five ways to open an organization.

### Security

- No change since round 1, except that the function returns less: no ids.
- It still checks the permission first, has an empty `search_path`, and is revoked from `public` and `anon`. Policies do not change. Future months are refused inside the function.
- No new table, no service role key, no secret. The rollback is only in the spec.

### What is good

- The fix for C1 is the simpler option: it removes a special case instead of adding one.
- The seed test checks its own data first and says what to do when it was changed.
- The manual test now reads as one path, where each step prepares the next.

## Round 3 — 2026-12-27 — spec rev. 4

**Verdict:** APPROVED (weighted average 4.6) · **Conformance with the story:** CONFORMANT

The user's changes are all in the spec, and the new SQL is right as far as reading shows. Every number in §5.2 is correct. Four LOW findings are open: one asks the user about the order by number of sales (C8), and three correct wording and steps (C9 to C11).

Method: read-only. The SQL was read, not run. The numbers were recalculated from the text of `supabase/seed.sql`, and the conflict rules were run for all 64 combinations, with a script outside the repository. Recharts is not installed, so the charts are still unchecked. The story was rev. 4 and under analysis at the same time; a later change to it is not covered here.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered; no phantom requirement |
| Completeness | 25% | 4 | All sections and tests present; the manual test misses pop-ups that will open (C10, C11) |
| Consistency | 20% | 4 | FR-8 and a comment say more than D15 does (C9) |
| Feasibility | 15% | 5 | SQL, backfill, BigInt and conflict rules work with the current code and settings |
| Alignment | 15% | 5 | Follows S3a and S3b |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, D3, D9, AC1 | FR-1, FR-3, NFR-2 | 5.1, 5.2, 5.4, 5.6 | OK |
| D20, AC2 | FR-1 | 5.2 | OK |
| D3 to D7, AC3 | FR-4 | 5.1, 5.4, 5.6 | OK, see C8 |
| D8, AC4 | FR-5 | 5.4 | OK |
| D10, AC5 | FR-6 | 5.4, 5.6 | OK |
| D11, AC6 | FR-7 | 5.4, 5.6 | OK |
| D2, AC7 | FR-1 | 5.1 | OK |
| D13, D18, AC8 | FR-1 | 5.1, 5.4, 5.6 | OK |
| D16, D18, AC9 | FR-1, FR-10, NFR-1 | 5.1, 5.3, 5.4, 5.6 | OK |
| D12, D15, AC10 | FR-8 | 5.1, 5.5 | OK, see C9 |
| D14, AC11 | FR-9, NFR-3 | 5.4, 5.6 | OK, see C10 and C11 |
| D16, AC12 | FR-10 | 5.4, 5.6 | OK |
| D17, AC13 | FR-2 | 5.1, 5.4 | OK |
| D19, AC14 | FR-11 | 5.2, 5.5 | OK |
| D22, AC15 | NFR-3, NFR-4 | 5.6 | OK |
| AC16 | all | 5.5 | OK |
| D21 | NFR-5, §3.5 | 5.5 | OK |

AC numbers match the story. §2.4 has no extension. S4b is not anticipated.

### Check against the code

- **Names in the function:** no conflict between variables, parameters and columns. Table columns are qualified, and no table or CTE is called `dashboard`.
- **`full_returns`:** `group by s.id` allows `s.seller_id` and `s.amount`, because `id` is the primary key (`20261227120000_sales_and_permissions.sql:13`). The sum has the returns of all months. A sale completed in a later month fails `max(...) < next_month`, and one completed earlier has no return in this month. So each sale counts once, in the month that completed it. A canceled return is left out of both the sum and the date.
- **Below zero:** a seller whose only movement is a full return of an older sale has -1 in this order. §5.4 covers values below 0.
- **Null parts:** a part without permission, and `own` for a manager, become JSON `null`. `count(*)` and `numeric` become JSON numbers. The parts that a seller cannot see are never put in the answer.
- **42501:** null, unknown and other organizations make `private.can` false four times, so the error is the same and comes before any read.
- **Backfill:** one row of `view_goals` per seller, so no duplicate key. Owners and managers have no rows, so they get none. The enum values were added by the previous file. The three cases of §5.5 follow from the SQL.
- **BigInt:** `target` is ES2017 (`tsconfig.json`), which refuses literals like `100n`, but the spec uses `BigInt(...)`, and `lib` has `esnext`. Run in Node: -0.567% gives -0.56 and -0.001% gives 0.
- **Conflict rules:** for the 64 combinations, each checkbox and both "Everything in …", accepting always ends the pairs of the pop-up. In 45 cases it creates others (C10).
- **Seed numbers:** all of §5.2 matches: both December tables with the new "In full" column, the whole seed, November, the days, and 25 canceled sales (17 and 8). No sale of the seed has more than one return, so only §5.1 tests a sale completed in two parts, and it does.
- **Examples in §3.5:** 75.23%, R$43,338.53 and 68.26% follow from the table.
- **Existing tests that break:** `permissions.test.sql:37, 51, 60, 91`, `sales.test.sql:237`, `tenant_isolation.test.sql:122`, `tests/lib/paths.test.ts:5` and `tests/server/actions.test.ts:151, 158`. All are in files of §3.9.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 to C6 | RESOLVED | Still so in rev. 4: §3.5 item 4 and the accumulated table, no ids in §3.1, §5.6, §5.2, §3.3 |
| C7 | RESOLVED | §3.9 and §5.4 list `tests/server/actions.test.ts`, with both lines and the new names |

### Findings

#### C8 — LOW (Accuracy, requirement covered) — user decision — The order by number of sales can look wrong with the seed

- **Evidence:** in December, Hulda Nicolas has 31 sales and Maxie Ferry 32, with one returned in full. Both count 31, so they share position 2, while the page shows "31 sales" and "32 sales" (§3.5 item 3). The sentence above the list gives the rule, but no number says which seller it applies to.
- **Why it is a user decision:** the user chose to show only the totals sold and returned (D3), and the spec follows that.
- **Option:** in this order only, write "3 returns, 1 in full". The function already sends `full_return_count`. This is not a count of valid sales. If the user prefers the page as it is, nothing changes.

#### C9 — LOW (Consistency, no contradiction) — correction — FR-8 and a comment say more than D15

- **Evidence:** FR-8 says that existing sellers get the permissions "only if they already see what each part shows", and the comment in §3.1 says "the parts that show nothing hidden from them today". But today a seller reads only their own sales (`20261227120000_sales_and_permissions.sql:542-544`), so the company total, the charts and the ranking are new to them. D15 is narrower: not to show what a manager chose to hide.
- **Fix:** in FR-8, "only if they already have Goals and, for the ranking, also Members". In the comment, "Existing sellers do not get a part that shows what a manager hid from them."

#### C10 — LOW (Completeness, every FR has a test) — correction — Accepting the suggestion often creates another conflict, and no step shows it

- **Evidence:** a new seller has everything on. The owner turns Members off and accepts "Turn off Goals and Ranking too". Goals is now off, but Own progress, Company progress and Charts still show goals. §3.7 decides this: no second pop-up, only the note. D14 allows it. Still, it is one of the most likely changes to a new seller, and neither §5.4 nor §5.6 checks the note in it.
- **Fix:** add this case to `tests/lib/permissions.test.ts` (the three pairs that remain) and to §5.6 (the note appears after accepting). Say in §3.7 that accepting does not open a second pop-up, because AC11 says "each change".

#### C11 — LOW (Completeness, every FR has a test) — correction — Two manual steps leave out what will happen

- **Evidence:**
  - §5.6 step 5 turns off "Ranking, Company progress and Charts". In that order, turning Company progress off with Charts still on opens a pop-up, which the step does not mention.
  - In the last item of step 6, only Own progress and Ranking are on, so "Everything in Dashboard" is half marked. The first click turns everything on (`permissions-form.tsx`, `checked={all}`), and only the second turns it off.
- **Fix:** in step 5, turn Charts off before Company progress, or expect the pop-up "Turn off Charts too" and accept it. In step 6, write "Everything in Dashboard on, then off".

### Security

- The four permissions are checked before anything is read, and again for each part. The function has an empty `search_path`, is revoked from `public` and `anon`, and returns no ids.
- Policies and tables do not change. Future months are refused inside the function, so no future goal leaves it.
- The month, order, direction and the JSON of the function are validated. The service checks the session and the permissions, and gives the 404 page.
- No service role key, no secret, and only the two approved dependencies. The rollback is only in the spec.

### What is good

- The completed return is dated by its last part, so a past month does not change when a sale is returned in full later.
- Each permission is tested alone, without Goals and Members, which is the case the user asked for.
- Percentages are cut in whole numbers, so "100%" always means that the goal was reached.
