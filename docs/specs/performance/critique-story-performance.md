# Critique — Story A faster app

## Round 1 — 2027-01-02 — story rev. 1

**Verdict:** NO-GO — score 8/10
The scope and the goals are the ones that the user chose, the cited lines exist, and D6, D7 and D12 can keep the same access. Two points are open before the spec: nothing says what happens when the Supabase client, now loaded later, does not arrive (C1), and the volume of D3 does not fix what decides the 300 ms, with no measure of the audit after D7 (C2). The rest is small.

Checked by reading the code, the migrations and the tests. Nothing was run, so the times and sizes of §2 were not repeated.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 and §2, and it says that development mode is probably most of what was felt |
| 3 | Testable ACs | No | AC1 depends on a volume that is not fully described (C2); AC7 and AC11 do not say what is meant (C3, C6) |
| 4 | Scope IN and OUT | Yes | D1 and §6. One sentence of §6 goes against R3 (C2) |
| 5 | Dependencies | Yes | PR #14, merged at `9481396` |
| 6 | Complexity | Yes | STANDARD, with the reason |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | The late client has none (C1), and the audit has no way out if D7 is not enough (C2) |
| 9 | Definition of done | Yes | D2 and AC13 |
| 10 | Aligned with the request and docs | Yes | The four points, the goals and the single PR are the answers of the user |

### Findings

#### C1 — MEDIUM — correction — Nothing says what happens when the Supabase client does not load
- **Problem:** today the client comes with the page, so if the page works, it is there. After D5 it is a separate file that can fail or be slow. AC3 covers this for the charts only.
- **Effect:** `openLive` creates the client first and only then starts the question of every minute, the one of the return to the tab and the first one. If all of it waits for the file, a failure leaves TV mode with frozen numbers, without the "reconnecting" message, and owners without notices. Nobody clicks on a TV to fix it.
- **Evidence:** `src/lib/live.ts:33` (client), `:93-97` (the rest). The comment at `:94` says that the minute exists "for when there is no connection to a channel", which is this case.
- **Correction:** say in D5 that only hearing announcements waits for the client; the questions start with the page, as today. Add an AC: with that file blocked, TV mode and the notices still update every minute and on returning to the tab. Say also whether it tries to load the file again, because a TV stays open for days.

#### C2 — MEDIUM — correction — The evidence for the 300 ms has gaps, and D3 does not fix the volume
- **The audit has no measure after D7.** The sales have the column "with the rule decided once"; the audit has only the slow times, 394 and 286 ms. The query also has three joins that read `payload` and works out the day of each entry (`supabase/migrations/20270106120000_blocked_attempts.sql:332-351`), so the share of `can_read_entry` is an assumption. R3 has a way out for the dashboard, and the audit has none.
- **The tab Returns is not in the table**, although it reads `sale_returns`, whose policy reads `sales` for each row (`supabase/migrations/20261227120000_sales_and_permissions.sql:547-552`), and filters by product through two more tables (`src/server/sales/service.ts:183-215`). AC1 only says "the list of sales with filters".
- **`/notices` is not measured.** `attempts()` runs `gives_notice` and `can_read_entry` for each attempt that was not dismissed (`20270106120000_blocked_attempts.sql:208-217`), on every opened page and every minute.
- **D3 leaves out** the lines, the returns, how many sellers share the sales, and how many of the 24,000 entries are attempts. Each one changes the result, so "before and after" could compare different things.
- **§6 goes against R3:** it says that the dashboard function "already meets the goal in the hard case", while R3 says that the whole page was not measured and that the function may enter the story.
- **Correction:** repeat the audit measure with the rule decided once, and measure the tab Returns and `/notices`. Put the full volume in D3, and the tab Returns in AC1. Give the audit the same way out as R3. In §6, say that the function stays out unless R3 happens.

#### C3 — LOW — correction — D8 and AC7 miss the filter forms and do not fit the rows of sales
- **Missed place:** the filters of Sales and Audit are a `Form` of `next/form`, which also asks for its address in advance unless it gets `prefetch={false}` (`src/app/org/[orgId]/sales/page.tsx:143`, `src/app/org/[orgId]/audit/page.tsx:76`; checked in the code of Next.js 16.5.3). The address is the one of the same page. The task speaks only of links.
- **Rows of sales:** they lead to another page, with the JavaScript of the dialog. So the reason of D8 ("the ones that stay also bring the JavaScript of another page") also fits them, and AC7 does not say that they are left out.
- **Correction:** add the two forms to D8 and to the task. In AC7, name what still asks in advance. Give the real reason for the rows: up to 20 on each page.

#### C4 — LOW — correction — D9 leaves out three places, and the switcher can lead to a 404
- **Same extra step:** accepting an invitation (`src/server/invitations/actions.ts:42`), creating an organization (`src/server/organizations/actions.ts:25`) and the link for someone who is already a member (`src/app/invite/[token]/page.tsx:47`) also go through `/org/[id]`. Change them, or say that they stay because they are rare.
- **Old address:** the switcher gets its organizations from the layout, which Next.js keeps while the person moves inside the organization. Today `/org/[id]` decides with the permissions of the moment of the click. With the address worked out before, a seller who just lost the dashboard of the other organization gets the 404 page instead of Sales. The menu already has this limit. Accept it in writing, or keep the switcher on `/org/[id]`.
- **Asking in advance:** D8 does not say whether the switcher does it. With D9, opening it would ask for one page for each organization.

#### C5 — LOW — correction — The gain in D6 is not the one of the table
- **Problem:** D6 says "15 to 40 times faster". The table gives 603/42 = 14, 667/22 = 30, 714/36 = 20, 298/28 = 11 and 614/16 = 38.
- **Correction:** "11 to 38 times".

#### C6 — LOW — correction — AC11 is not true as written
- **Problem:** "Every other address still asks for the sign-in when there is no session". `/sign-in`, `/sign-up` and `/auth/confirm` are public (`src/server/supabase/session.ts:9`), webhooks do not go through the proxy (`src/proxy.ts:11`), and with Auth down `/notices` and `/tv/[orgId]/data` answer 503 (`session.ts:46-48`).
- **Correction:** "Every other address answers as before without a session, also with Auth down". Name the neighbors that must not become free: `/tv/[orgId]`, its `/data`, and `/tv/open` without a token. `tests/server/tv/session.test.ts:37-51` already has them.

#### C7 — LOW — correction — D7 can leave the rule of the audit in two places
- **Problem:** `can_read_entry` is "the same condition for the policy, audit_entries and attempts" (`20270106120000_blocked_attempts.sql:89-91`), and `dismiss_attempts` uses it too (`:246`). D7 changes only `audit_entries`, so a later change to the rule could reach one and not the other.
- **Correction:** say in D7 that the policy, `attempts` and `dismiss_attempts` keep `can_read_entry`, and how the two stay equal: one shared piece, or a test that compares `audit_entries` with a direct reading of `audit_log` for owner, manager and seller. AC5 compares only with "before".

### What is good
- **D6 keeps the access, if it is written as the same "or".** Today a row is read by who is at least a manager in its organization, or by who owns the membership in `seller_id`. Both depend only on the memberships of the caller, so reading them once gives the same rows, also for someone with different roles in two organizations. The policies of the lines and returns go through the one of `sales` and do not change.
- **Direct writes are apart from D6.** The triggers, the policy with `note_hidden` and the two policies for changing and deleting do not use the one of `sales`. The order of the checks matters for what is recorded, and `supabase/tests/attempts.test.sql:363-378` already tests it. The spec should keep those tests as they are.
- **D12 loses no session and opens no address that needs one.** The TV of the link uses only a client without a user (`src/server/tv/service.ts:104-123`), and its three addresses are already public. Skipping both places is right: skipping only the proxy would leave the root layout renewing a session that it cannot save (`src/server/supabase/server.ts:19-25`).
- **D10 breaks nothing found.** Returning to the tab already asks at once (`src/lib/live.ts:89-91`), which also covers the turn of the day.
- The findings separate development from production, and D3 picks the hard case instead of the one that already passes.
- For the spec: `CHART_HEIGHT` is in the file that imports Recharts, and the table uses it (`src/app/org/[orgId]/dashboard/chart-card.tsx:11,56`). It has to move, or the charts stay in the page.

## Round 2 — 2027-01-02 — story rev. 2

**Verdict:** GO — score 10/10
The seven findings of round 1 are solved. The second change of D7 gives the same entries in every time zone that the app accepts, if the edges are one full day wide. The three new findings are small, and can be corrected in the story without another round.

Checked by reading the code, the migrations and the tests, and with `select` queries on the local database, in read-only mode. The times and sizes of §2 were not repeated.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC1 still needs two details of the volume (C10) |
| 4 | Scope IN and OUT | Yes | §6 now agrees with R3 |
| 5 | Dependencies | Yes | |
| 6 | Complexity | Yes | STANDARD |
| 7 | Business value | Yes | |
| 8 | Risks | Yes | R3 now covers every page. The late client is in D5 and AC3a |
| 9 | Definition of done | Yes | D2, AC13 |
| 10 | Aligned with the request and docs | Yes | D1 and D2 are the answers of the user |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D5 and AC3a. Trying again is possible: the loader of Next.js 16.5.3 forgets a file that failed, so a later `import()` asks for it again. One detail with D10 is in C9 |
| C2 | RESOLVED | §2 has the audit after each change, the tab Returns and `/notices`. D3 has lines, returns, cancellations, sellers, entries and attempts. R3 covers any page, and §6 agrees |
| C3 | RESOLVED | D8, AC7 and the tasks have the two forms, and D8 gives the real reason for the rows |
| C4 | RESOLVED | D9 is only `/`. The other places stay on `/org/[id]`, in writing, and D8 has the switcher |
| C5 | RESOLVED | D6: 11 to 38 times, as in the table |
| C6 | RESOLVED | AC11, with the neighbors |
| C7 | RESOLVED | D7 says who keeps `can_read_entry`, and a test compares the audit with a direct reading for each role |

### Findings

#### C8 — LOW — correction — D7 does not say how wide the edges are
- **Problem:** "only near the edges of the period" is right or wrong depending on the width. Without any margin it fails where midnight happens twice: the first hour of the day comes before the midnight that Postgres picks.
- **Evidence:** compared for the 598 names of time zones that the database accepts (`private.is_time_zone`, without the `posix/` and `right/` copies), for every day from 2000 to 2037. With one full day on each side, no instant near the limits was on the wrong side, in 8.3 million cases. Without a margin, 2026 and 2027 alone have 4 cases with an hour on the wrong side.
- **Correction:** say in D7 that the day is worked out in the first and last day of the period and one day around them, and not for the entries between. A period of one or two days has nothing between, which is fine. Keep the tests of Havana (`supabase/tests/audit.test.sql:287-304`) and the one of the whole month (`:278`), which has entries between the edges.
- **Also:** the reason of D7 says that the three filters "need both changes". In the table only "Someone outside" does (374 ms with one change). The other two are at 9 and 52 ms with the first.

#### C9 — LOW — correction — D5 and D10 together leave a gap, and D5 has no automatic test
- **Gap:** the file is tried again "at the next question of the minute" (D5), but a hidden tab does not ask every minute (D10). With the file missing, a hidden tab gets nothing, and on return it asks at once but, as written, tries the file only up to a minute later. D10 says that "the other ways still work", which is not true in this case.
- **Correction:** in D5, "it tries again at the next question, also the one of returning to the tab". In D10, accept that a hidden tab without the file waits for the return.
- **Test:** AC13 asks for tests of "D6 to D10 and D12", and `src/lib/live.ts` has none today. Add D5: questions go on without the client, and a second try works.

#### C10 — LOW — correction — Two details still change the result of the audit in AC1
- **Days of the entries:** D3 says "in that month", not over how many days. The second change of D7 only helps entries away from the edges. Today is January 2, so with the entries in the current month, all of them would be at the edge of "this year", and "Someone outside" would go back to about 374 ms, above the goal.
- **Filter of subject:** AC1 names the filter of person and the period. The page also has the subject (`src/server/audit/service.ts:36,52`), which §2 does not measure.
- **Correction:** in D3, spread the sales and the entries equally over the days of a closed month, and say which one. In AC1, "the audit with each filter".

### What is good
- **The second change of D7 is exact, and not only a good guess.** A clock would have to go back a whole day to break it, and the most found since 1990, in the 19 zones with the most unusual changes, is 3 hours. A zone that skips a day only goes forward.
- **D5 loses no announcement.** When the client arrives late, its channel connects and asks again (`src/lib/live.ts:83-85`), which is the question that D11 keeps.
- **D9 can be done without another reading.** `listMyOrganizations` already brings the permissions (`src/server/organizations/service.ts:25-44`), and `landingPage` only needs those.
- **D12 changes nothing visible.** `/tv` already sets its own language and description (`src/app/tv/page.tsx:17-26,54`), and the pages of an organization set theirs again when a link leads to them (`src/components/language.tsx:22`).
- For the spec: the root layout does not know the address of the page, so the proxy has to tell it. Whatever it uses must be written by the proxy on every request, so that a visitor cannot send it.
