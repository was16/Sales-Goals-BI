# Spec critique — TV mode (S5a)

## Round 1 — 2026-12-28 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** NOT CONFORMANT (C3, C4)

The design holds. I found no way for `tv_by_link` to give amounts, parts or another organization to the link, and the calculation in SQL is sound. Four MEDIUM findings block approval: the trigger described for `organizations` would make every change of time zone fail (C1), the announcement tests cannot prove what they promise (C2), one comparison of AC9 is missing (C3), and a failure of Auth looks like a sign-out (C4). The other five are LOW.

Method: the SQL of §3.2 and a prototype of the announcements were run on the local database, in transactions that were rolled back. Parts that the spec only describes in words were written by me from that text. The browser, the Realtime delivery, the 4,400 comparisons of §1.1 and a CI run were not repeated.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision has a FR; D9/D20 fail in one case (C4) |
| Completeness | 25% | 4 | All sections present; a clause of AC9 has no test (C3) |
| Consistency | 20% | 4 | References are right; §5.1 contradicts where §3.1 puts the "once per transaction" rule (C2) |
| Feasibility | 15% | 4 | SQL runs; one trigger does not work as written (C1), one test has no way to run (C2) |
| Alignment | 15% | 5 | Follows the patterns of S2 to S4b; the exception to `src/server/` is D26 |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, AC2 | FR-3, FR-4, FR-5 | 5.3, 5.5 | OK |
| D2, D15 | FR-6 | 5.1, 5.5 | OK |
| D3, D4, D5, D25, AC3 | FR-1, FR-4 | 5.1, 5.3 | OK |
| D6, D7, AC1 | FR-2, NFR-2 | 5.1, 5.3, 5.5 | OK |
| D8, AC2 | FR-3 | 5.3, 5.5 | OK, see C8 |
| D9, D20, AC5, AC6, AC13 | FR-11 | 5.1, 5.5 | Gap: C4; see C5 |
| D10, AC6 | FR-5 | 5.1, 5.3, 5.5 | OK |
| D11, AC4 | FR-7, NFR-5 | 5.1, 5.5 | OK |
| D12, D13, D14, AC8 | FR-10 | 5.4, 5.5 | OK, see C9 |
| D16, D26, AC9 | FR-6, NFR-5 | 5.1, 5.2, 5.4 | Gap: C3 |
| D17, D18, AC5, AC7, AC10 | FR-9, NFR-4 | 5.1, 5.5 | Gaps: C1, C2; see C7 |
| D19, AC11 | NFR-3 | 5.1 | Gap: C2 |
| D21, D22, AC14 | FR-12, FR-13, NFR-7 | 5.5 | OK |
| D23 | CON-3 | — | OK |
| D24, AC17 | FR-8 | 5.1, 5.3, 5.5 | OK, see C6 |
| AC12 | FR-14, NFR-2 | 5.1 | OK |
| AC15 | NFR-6 | 5.5 | OK |
| AC16 | all | CI, 5.2 | OK |

AC numbers match the story. The only thing that the story did not ask for is in C7.

### Check against the code

**Calculation (§3.2)**

- Both functions are created and run with the seed. With `with_amounts` false, the answer has no amount, goal value or currency.
- `ceil` over the division is safe: the fraction that is left is at least 1/31 of a cent, and the scale of the result keeps it.
- 40 decimals are enough to tell apart two percentages of `numeric(12, 2)` amounts.
- The calendar rules match `src/server/calendar/rules.ts:19-34` for today on: newest week, only dates without `effective_until`, single dates before yearly ones. The unique indexes (`20261230120000_working_days.sql:34-39`) guarantee one row for each subquery.
- The goal of today is null when the net before today already reached the goal, so a reopened month has none, as D16 asks.

**Access and attempts (§3.1)**

- The organization comes only from the row of the token. An unknown or null token finds no row.
- Normal use calls the function without `amounts`, so a setting that changes in between cannot create an attempt.
- The refusal is returned and not raised, so the record stays. The `where` of the update is checked again after waiting for the lock, so two simultaneous attempts record one.
- `write_audit` stores `auth.uid()`, null for the link, and the new constraint accepts it. `last_refusal_at` is not in the column list of the trigger, so an attempt announces nothing.
- `SG026` is free: the last code in use is SG025.

**Announcements**

- "Once per transaction" works, although the functions have their own `set search_path`: an update of the 634 sales sent one message for each organization.
- After `rollback to savepoint`, the mark is undone together with the message, so a later write announces again.
- Deleting an organization works with triggers on `goals`, `memberships` and `work_weeks`. `create_tv_settings` runs before `create_work_week`, by name.
- `realtime.send` has the arguments that the spec uses. It adds a random `id` to the empty payload, which reveals nothing. `realtime.messages` has RLS and no policy.

**Routes**

- `PUBLIC_PATHS` is compared by exact match (`src/server/supabase/session.ts:7,35`), so the prefix `/tv/open/` needs its own rule, as §3.5 says. The query is not part of `pathname`, so `/tv?amounts=1` is public.
- Fixed folders win over `[orgId]`, and `open` and `data` are not UUIDs.
- Server Components cannot write cookies (`cookies.md:82` of the Next.js docs). The spec renews the cookie in the route handler, which is right.

**CI**

- `ci.yml` runs `npx supabase db start` with the seed. PL/pgSQL looks for `realtime.send` only when it runs, and `announce` catches the error, so the migration and the seed do not depend on it.

### Findings

#### C1 — MEDIUM (feasibility, approach works) — correction — The trigger for `organizations` makes the change of time zone fail

§3.1 describes `private.announce_change()` as taking the organization from `coalesce(new, old)`, and then lists `organizations` without another function. The rollback has only `announce_change`, `announce_tv_change` and `create_tv_settings`. In `organizations` the column is `id`. With the function as described, the update fails:

`ERROR: column "organization_id" not found in data type public.organizations`

This happens outside the handler of `announce`, so the write itself is lost, against D19 and AC11.

Say how `organizations` gives its id: its own function, or an argument of the trigger. Add it to the rollback. Also state that the trigger functions are `security definer`.

#### C2 — MEDIUM (consistency, no contradiction) — correction — The tests of the announcements cannot prove two of their claims

- **One for many rows.** §5.1 replaces `private.announce` by a function that writes to a temporary table. The rule "once per transaction and organization" lives inside `private.announce` (§3.1), so the replacement removes what the test should check. A pgTAP file is also one transaction, so with the rule in place every test after the first would see nothing unless it clears `app.tv_announced`.
- **`realtime.send` failing.** The tests run as `postgres`, which does not own `realtime.send` and cannot create in the schema `realtime` (checked locally: "permission denied for schema realtime", "must be owner of function send"). The function also turns its own errors into warnings. The spec does not say how to make it fail, and AC11 depends on this test.

A small `private` function that only calls `realtime.send` would solve both: the tests replace it by one that records, and by one that raises, and keep the real `announce`. Say that each test clears `app.tv_announced`.

#### C3 — MEDIUM (completeness, every requirement with a test) — correction — AC9 asks for a comparison with the seed that the spec does not have

AC9 says that, with the seed, "the goal of today is equal on a working day with the goal of the month still open". §5.2 compares only net, percentages and positions. The check of §1.1 was done once and is not in the repository.

The comparison "in SQL" is also not possible as written: `public.dashboard` returns `sold`, `returned`, counts and goals (`20261230120000_working_days.sql:451-458`), and percentages, positions and the daily goal exist only in `src/server/dashboard/view.ts`. A pgTAP test would need a third copy of the rules, and would not notice a change in the TypeScript, which is the risk R8.

Choose how the two real calculations meet with the seed, and include the goal of today. If the seed is only compared in SQL, say what the test calculates by itself and why this is enough for AC9. CI runs Vitest and the database in separate jobs (`.github/workflows/ci.yml`), so a test that needs both changes the workflow.

#### C4 — MEDIUM (accuracy, requirement covered) — correction — When Auth is out of reach, a signed-in page thinks that the person signed out

§3.6 treats a redirect as "signed out" and removes the numbers. The proxy redirects whenever `getClaims` has no data, and ignores the error (`src/server/supabase/session.ts:32-36`); `getUser` does the same (`src/server/auth/service.ts:12-21`). `getClaims` also returns no data when a refresh of an expired token fails (`GoTrueClient.js:2547-2573`, `:5582-5585`) or when the signing key cannot be fetched (`:5495-5500`).

So a network failure to Supabase, at the time of a refresh, removes the numbers and shows "You no longer have access to this page." D20 asks for the last numbers with "Reconnecting". The page comes back in up to 60 seconds, but the message is wrong meanwhile. The TV of the link is not affected.

Separate the two cases for `/tv/[orgId]/data`. For example, the proxy lets this path through and the route answers 5xx when `getClaims` had a connection error, and 401 or 404 when there is no session. Add the case to §5.3.

#### C5 — LOW (accuracy, NFRs) — correction — A TV that starts while Supabase fails stays on the error page

If the first read of `/tv` fails, the page throws and `src/app/error.tsx` appears, with a "Try again" button. D20 exists to avoid "an error page that needs a click", and D8 expects the TV to be turned off and on. Let the page start without numbers and with "Reconnecting". `TvScreen` then needs to tell "failed" from "no access", because null means the second one today.

#### C6 — LOW (accuracy, requirement covered) — correction — `/tv/data?amounts=1` is not treated as an attempt

D24 counts requests "through the address of the TV". The spec only looks at `amounts` in `/tv`. In `/tv/data`, the address that the open page calls, the parameter is ignored: no amount is given, and nothing is recorded. Either report it there too, or say in the spec that only `/tv` counts.

#### C7 — LOW (accuracy, no phantom requirement) — correction — Name and currency are announced, and D17 does not list them

§3.1 announces changes of `name` and `currency` in `organizations`. D17 lists only the time zone. No function changes the name, and the currency only changes while there are no goals or sales. Remove both, or add them to D17 and §2.4.

#### C8 — LOW (completeness, files and details) — correction — Two details that are easy to miss

- The cookie has `path: "/tv"`. Deleting it by name alone uses the path `/`, and the browser keeps the old one. State that the removal uses the same path, and test it.
- The browser client should use `persistSession: false` and `autoRefreshToken: false`, as the server one does (`src/server/webhooks/service.ts:60-65`). It never has a session.

#### C9 — LOW (completeness, every FR with a test) — correction — The memory of celebrations after lost access, and the rules of the hook

- §3.6 does not say what happens to the memory when the data becomes null and then returns. If the last answer is kept, goals reached in between are celebrated; if it is dropped, they are not. State which one, and add it to §5.4.
- What `use-tv-data.ts` decides (which answer removes the numbers, one request at a time, 2 seconds, one more request afterwards) is only checked by hand. AC5, AC7 and AC13 depend on it. A pure function, as with `nextCelebrations`, would allow a Vitest test.

### Security

- **Link:** hash compared first, only the hash stored, no reading of `token_hash` or `channel` by clients, and nothing in `audit_log`.
- **Block in both places:** the refusal and the parts are decided in `tv_by_link`, whoever calls it, as the user decided on 2026-12-28. The page asks for nothing more.
- **Another organization:** no argument of `tv_by_link` names an organization. `tv` checks `private.can` for the one requested.
- **New table:** `organization_id`, RLS and grants by column in the same migration, `anon` without access. The test of functions open to signed-out callers changes to exactly two.
- **Rollback:** in the spec only, not in `supabase/migrations/`.
- No admin key, no new dependency, no secret in the repository.

### What is good

- Leaving `amounts` out in normal calls removes false attempts by design.
- One SQL function for both ways in, with the day as a parameter, makes fixed tests simple.
- Fetching data instead of refreshing the page is well justified, and fits D9 and D20.
- Asking again when the channel connects closes the gap between the first numbers and the subscription.
- The message without content allows a public channel without revealing anything.

## Round 2 — 2026-12-28 — spec rev. 2

**Verdict:** NEEDS_REVISION (weighted average 4.4) · **Conformance with the story:** CONFORMANT

C1 to C9 are solved. Two MEDIUM findings remain, both small corrections: the parity test asserts a case that cannot exist on some days, so CI would fail on them (C10), and the rollback SQL stops with an error (C11). Three are LOW.

Method: the SQL of §3.2, the announcements of §3.1 (trigger functions written by me from the text) and the rollback were run on the local database, in transactions that were rolled back. The transport of the parity test was run from Node, started by Git Bash and by PowerShell. Not run: CI, the browser, Realtime delivery, and the random scenarios of §1.1.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added to the story |
| Completeness | 25% | 4 | The parity test does not say where the goal of today of the sellers comes from (C12) |
| Consistency | 20% | 4 | "Whatever the day of the run" contradicts the rules of D16 (C10) |
| Feasibility | 15% | 4 | The design runs; the rollback does not (C11) |
| Alignment | 15% | 5 | Follows the patterns of the project; the exception to `src/server/` is D26 |

### Traceability (story → spec → test)

Only the rows that had a gap or a note in round 1. The others did not change and are still OK.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D8, AC2 | FR-3 | 5.3, 5.5 | OK |
| D9, D20, AC5, AC6, AC13 | FR-11 | 5.1, 5.3, 5.4, 5.5 | OK |
| D12, D13, D14, AC8 | FR-10 | 5.4, 5.5 | OK |
| D16, D26, AC9 | FR-6, NFR-5 | 5.1, 5.2, 5.4 | OK, see C10 and C12 |
| D17, D18, AC5, AC7, AC10 | FR-9, NFR-4 | 5.1, 5.4, 5.5 | OK |
| D19, AC11 | NFR-3 | 5.1 | OK |
| D24, AC17 | FR-8 | 5.1, 5.3, 5.5 | OK |

### Check against the code

**Announcements**, with `private.send_to_tv` replaced as §5.1 says:

- An update of the 634 sales sent one message for each of the 2 organizations.
- `sale_count` alone and `last_refusal_at` alone sent none. A change of time zone sent one.
- A new link sent one message, to the old channel.
- Clearing `app.tv_announced` between tests works in a single transaction.
- With a replacement that raises, the time zone was still changed, with a warning.
- Deleting an organization still works.

**Parity test**

- `docker exec -i` from Node works in Git Bash and in PowerShell, with the script in the standard input. No argument is a path, so Git Bash converts nothing.
- The name of the container comes from `project_id` (`supabase/config.jsonc:7`). `supabase db start` uses the same name, and the database job already has Node and the packages (`.github/workflows/ci.yml`).
- `private` functions can be called as `postgres`, and `public.dashboard` only needs the claims of the user.

**Failures of Auth**

- `getClaims` returns the error of a failed refresh and of a failed key request (`GoTrueClient.js:2573`, `:5498-5500`, `:5642`). Network errors and 5xx are `AuthRetryableFetchError` (`lib/fetch.js:37-54`), and `supabase-js` exports `isAuthRetryableFetchError`.
- A refresh is tried again for some time before it fails, which can pass the 10 seconds of the page. A timeout is also `failed`, so the result is the same.
- Without a session there is no error, so signing out still redirects and removes the numbers.

**First answer:** the three states are the same in §3.5, §3.6 and the hook. `failed` without numbers asks again every 60 seconds, so the TV recovers by itself.

### Status of previous findings

| Finding | Status | Proof |
| --- | --- | --- |
| C1 | RESOLVED | §3.1, `announce_time_zone`; run locally |
| C2 | RESOLVED | §3.1 and §5.1, `send_to_tv`; both claims can now be tested, run locally |
| C3 | RESOLVED | §5.2 runs both real calculations, with the goal of today, also in CI. New details in C10, C12 and C13 |
| C4 | RESOLVED | §3.5 and §5.3. Side effect in C14 |
| C5 | RESOLVED | §3.5 and §3.6 |
| C6 | RESOLVED | §3.5, `/tv/data?amounts=1` is reported |
| C7 | RESOLVED | §3.1, only `time_zone` |
| C8 | RESOLVED | §3.5 and §5.3 (path of the cookie), §3.6 (client without a session) |
| C9 | RESOLVED | §3.6 and §5.4 |

### Findings

#### C10 — MEDIUM (consistency, no contradiction) — correction — The parity test would fail on the first day and on the last day of each month

§5.2 asserts that `reopened` appeared "whatever the day of the run". `public.dashboard` always uses the real day, and the status cannot exist on some days:

- **First day of the month:** the net before today is 0 and a goal is always above 0, so no goal was reached before today.
- **Last working day:** a reopened goal has the status `no_days_left` (`src/server/dashboard/view.ts:195`). A scenario can only avoid this if the month still has a day that can become a working day, so on the last day of the month there is no way out.

CI would be red on those days without any change in the code.

One way out: inside the transaction, the script replaces `private.day_at` by one that returns a fixed day, and moves the sales accordingly. Both calculations use it, and the test no longer depends on the date. Another: only require `reopened` when the day allows it, since §5.1 has a fixed case for it.

#### C11 — MEDIUM (feasibility, approach works) — correction — The rollback SQL stops with an error

§3.1 creates a trigger on `tv_settings` that uses `private.announce_tv_change()`. The rollback drops this function before the table, and never drops the trigger:

`ERROR: cannot drop desired object(s) because other objects depend on them`
`DETAIL: trigger announce_tv_change on table tv_settings depends on function private.announce_tv_change()`

Drop the trigger first, or drop the function after `drop table public.tv_settings`. Then run the whole rollback once, in a transaction.

#### C12 — LOW (completeness, every FR with a test) — correction — The goal of today of the sellers needs one more call

§5.2 compares the goal of today, but `public.dashboard` does not send `net_before_today` in the ranking (`supabase/migrations/20261230120000_working_days.sql:451-458`). As the owner, only the goal of the company can be compared. For the sellers, the script has to call it with the claims of each one and use `own`. Say so, or the test may silently cover only the company.

#### C13 — LOW (feasibility, approach works) — correction — Two details of the command

- `psql` without a user fails in the container: `Peer authentication failed for user "root"`. It needs `-U postgres`, and `-v ON_ERROR_STOP=1`, so that an error in the script is not taken for an empty answer.
- 61 scenarios for the two organizations, called only as the owners, already return about 800 KB. The default limit of `execFileSync` and `spawnSync` is 1 MB, and the calls of C12 would probably pass it. Set `maxBuffer`.

#### C14 — LOW (accuracy, requirement covered) — correction — The new error of `getUser` also reaches the sign-in page

`getUser` is shared. When Auth is out of reach and the browser has an expired session, the proxy still redirects other pages to `/sign-in`, which calls `getUser` (`src/app/(auth)/sign-in/page.tsx:15`, and `sign-up/page.tsx:13`). Today it shows the form; with the change it throws, and `error.tsx` appears. §3.5 says that other paths keep today's behavior. Either limit the error to the TV, or accept the change and say it in the spec.

### Security

- Nothing in rev. 2 opens a new way to amounts, parts or another organization.
- `/tv/data?amounts=1` only records the attempt, and gives what the settings allow.
- The 503 is only for the data of a member, and gives no data.
- `private.send_to_tv` and the other new `private` functions have no grants, and `search_path` is empty.
- The parity test uses the local container only, with fictional data and no secret.

### What is good

- `send_to_tv` is a small change that makes both claims about the announcements testable.
- The parity test runs the real code of both sides, which is the right answer to R8.
- The decisions of the hook are pure functions, so lost access and lost connection are tested without a browser.

## Round 3 — 2026-12-28 — spec rev. 3

**Verdict:** APPROVED (weighted average 4.6) · **Conformance with the story:** CONFORMANT

C10 to C14 are solved, and the fixes broke nothing that I could find. Two LOW findings remain, both about tests; they can be handled during implementation.

Method: I ran the rollback of rev. 3 again, against stub objects, and a prototype of the parity test of §5.2 with the SQL of §3.2, `public.dashboard` and the real `buildDashboard`. Everything ran on the local database in transactions that were rolled back. Not run: CI, the browser, Realtime delivery and a real failure of Auth; the 503 was checked by reading the code.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added to the story |
| Completeness | 25% | 4 | The 503 of the route has no test of its own (C16) |
| Consistency | 20% | 4 | The fixed day still depends on the month of the run, through its weekday (C15) |
| Feasibility | 15% | 5 | The calculation, the parity test and the rollback run |
| Alignment | 15% | 5 | Follows the patterns of the project; the exception to `src/server/` is D26 |

### Traceability (story → spec → test)

Only the rows that rev. 3 touches. The others did not change since round 2 and are still OK.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D9, D20, AC5, AC6, AC13 | FR-11 | 5.1, 5.3, 5.4, 5.5 | OK, see C16 |
| D16, D26, AC9 | FR-6, NFR-5 | 5.1, 5.2, 5.4 | OK, see C15 |
| AC16 | all | CI, 5.2 | OK |

### Check against the code

**Fixed day of the parity test**

- `create or replace` of `private.day_at` works in the transaction, and `public.dashboard` uses the new one (`supabase/migrations/20261230120000_working_days.sql:325`). After the rollback, the original function and the 634 sales were there.
- Deleting the returns and then the sales after the day works. The foreign key of `sale_returns` has no cascade, so the returns go first.
- The seed ends on the day of the load and covers 54 days (2026-11-04 to 2026-12-27 now), so the 15th of the month before always has sales before it in its month.
- `record_goal_version` also uses `private.day_at`, so changed goals get versions of the fixed day. The compared numbers do not read them.
- Prototype: the seed, 60 random scenarios and the two special cases, for both organizations, as the owner and as each seller. With 2026-11-15: 4,979 comparisons, no difference. With 2026-12-15: 5,099, no difference. `open`, `reached_today`, `reopened` and a day off appeared in both.
- The answers were 1.5 to 1.7 MB, above the default limit of 1 MB and far below 64 MB.
- Every seller of the seed has an account and `view_own_progress`, so `own` is never null.

**Rollback:** with the table, the type, all the functions and triggers, the policy, the new constraint and one recorded attempt, it ran without errors. Functions, triggers, constraints, relations and types were the same as before (444 entries, no difference).

**503 of the route**

- The proxy only lets `/tv/<id>/data` through when `getClaims` gives data (`src/server/supabase/session.ts:32-36`), and passes refreshed cookies on to the route (`:22-28`). A null `getUser` in the route is therefore a failure in between, or a session that ended at that moment. The next request solves the second case.
- Signing out removes the cookies, so the proxy redirects and the numbers leave the screen, as AC6 asks.
- A failure of the database in `listMyOrganizations` throws, and the route answers 500, which the page also treats as `failed`.
- `getUser` does not change, so the sign-in and sign-up pages keep their form.

### Status of previous findings

| Finding | Status | Proof |
| --- | --- | --- |
| C10 | RESOLVED | §5.2, fixed day; prototype above. Detail in C15 |
| C11 | RESOLVED | §3.2, new order; run locally |
| C12 | RESOLVED | §5.2, one call for each seller, with `own`; prototype above |
| C13 | RESOLVED | §5.2, user, `ON_ERROR_STOP` and `maxBuffer`; prototype above |
| C14 | RESOLVED | §3.5, `getUser` does not change. Detail in C16 |

### Findings

#### C15 — LOW (consistency, no contradiction) — correction — The weekday of the fixed day changes with the month

§5.2 says that the statuses do not depend on when CI runs. The 15th can still be a day off: for a run in December 2026 it is 2026-11-15, a Sunday, and no organization of the seed works on Sundays. On a day off, the goal of today is not compared, and "both goals reached" is not checked.

- The two special cases should make the 15th a working day themselves, and one more case should make it a day off.
- The final assertion should ask for `open` and `reached_today` on a working day, not only for the status.
- The special cases should also write their own goals, because the seed only has goals for 2026 and 2027.

#### C16 — LOW (completeness, every FR with a test) — correction — The route needs `getUser` before `getTv`, and a test

`getTv` starts with `requireAnyPermission`, which reaches `requireUser` and redirects when there is no user (`src/server/organizations/service.ts:21`, `src/server/auth/service.ts:19-21`). If the route only calls `getTv`, the answer is a redirect, and the page removes the numbers. Say that the route calls `getUser` first. §5.3 tests the 503 of the proxy under "Session"; add one for the route with a null `getUser`.

### Security

- Rev. 3 opens no new way to amounts, parts or another organization.
- The 503 gives no data, and access is still checked by the service and by the database.
- The parity test replaces a function only inside a transaction that is rolled back, in the local container.
- The rollback is only in the spec, and removes the attempts that the old constraint would refuse.

### What is good

- The fixed day replaces one function, so the real `public.dashboard` runs unchanged.
- Asserting that each status appeared keeps the parity test from passing without testing anything.
- Answering 503 in the route avoids a change in a function that the whole app uses.
