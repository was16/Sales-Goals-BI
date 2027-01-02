# Critique — Spec A faster app

## Round 1 — 2027-01-02 — spec rev. 1

**Verdict:** BLOCKED (weighted average 4.2) · **Conformance with the story:** CONFORMANT

The approach works, and the four risky parts hold: same access in §3.1 and §3.2, no lost session in §3.7, no race in §3.4, Recharts out of the first download in §3.3. One contradiction blocks it: an existing test fails with the migration, and CON-3 says that this test does not change (C1). The fix is one line in the test and one in the spec. The other three findings are small.

Checked by reading the code, the migrations, the tests and Next.js 16.5.3, and by running queries and existing tests in the throwaway copy of the database, with the policy and the helpers of §3.1, the grants of the spec, and everything rolled back. There was no build and no browser, so sizes, page times and layout shift were not repeated.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added |
| Completeness | 25% | 4 | All sections are there. One part of AC10 has no test (C3), and a sentence of the README becomes wrong (C4) |
| Consistency | 20% | 3 | CON-3 and §5.2 contradict §3.1 (C1) |
| Feasibility | 15% | 4 | The code works as proposed. One test cannot run as described (C2) |
| Alignment | 15% | 5 | Helpers in `private`, empty `search_path`, explicit grants, rollback only in the spec, no new dependency |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1 | §1 | all | OK |
| D2, D3, AC1 | NFR-1, FR-1, FR-2 | §5.1 | OK |
| D4, AC2, AC3 | FR-3, NFR-2, §3.3 | §5.1, §5.3, §5.4 | OK |
| D5, AC2, AC3a | FR-4, §3.4 | §5.1, §5.3, §5.4 | OK |
| D6, AC4 | FR-1, §3.1 | §5.2 | OK, except the signed-out case (C2) |
| D7, AC5 | FR-2, §3.2 | §5.2 | OK |
| AC6 | FR-1, CON-3 | §5.2 | OK. The tests of direct writes pass with §3.1 |
| D8, AC7 | FR-6, §3.5 | §5.3, §5.4 | OK |
| D9, AC8 | FR-7, §3.6 | §5.3, §5.4 | OK |
| D10, D11, AC9 | FR-5, §3.4 | §5.3, §5.4 | OK |
| D12, AC10 | FR-8, §3.7 | §5.3, §5.4 | Partial: "its numbers keep updating" (C3) |
| AC11 | FR-8, §3.7 | §5.3 | OK. The neighbors are already in `tests/server/tv/session.test.ts:37-45` |
| AC12 | CON-2 | §5.5 | OK |
| D13 | CON-1 | §5.5 | OK |
| AC13 | §5 | §5.5 | Not reachable as written: `test:db` fails (C1) |

### Check against the code

**§3.1, same access**
- `has_role` and `is_self` only read the memberships of the caller (`20261224120000_accounts_and_organizations.sql:67-79`, `20261227120000_sales_and_permissions.sql:93-102`), and both columns of `sales` are `not null`. So the two forms of the "or" are the same.
- For each of the 12 people with a membership in the copy, and for someone without one, the ids read in `sales` through the new policy are equal to the ones of the old rule.
- With the new policy and the grants of the spec, `tenant_isolation.test.sql` (245) and `sales.test.sql` (144) pass whole. In `attempts.test.sql`, 417 of 426 pass: one failure is C1, and the other 8 are about announcements, which the copy cannot send because it has no working Realtime. The 3 failures of `audit.test.sql` (86) have the same reason. So direct writes, hidden rows and the order of the checks stay the same. The announcements still need the run of §5.5.
- In the plan, both helpers are hashed subplans without a column of the row, and `note_hidden(organization_id)` is the only call with one. So the `explain` test of §5.2 can run, and it fails if the old policy returns.

**§3.2, same entries**
- The check at the top of the function already refuses who is not a manager, so `can_read_entry` and the three conditions of the spec give the same result for owner and manager.
- The edges cover the first and last day and one full day around them, the width that round 2 of the analysis proved.
- Line 287, in the rollback, is the right one.

**§3.3, charts**
- With `ssr: false`, Next.js neither renders the plot on the server nor asks for its file in advance (`node_modules/next/dist/shared/lib/lazy-dynamic/loadable.js`), so Recharts is not among the scripts of the page.
- `charts.tsx` is the only file that imports `recharts`. `CHART_HEIGHT`, which the table also uses (`chart-card.tsx:56`), moves out of it.
- The frame has its height before the plot comes, and the legend does not wait, so nothing should move.

**§3.4, races**
- **Closed during the load:** `isOpen` is checked after the `await`, and no client is created.
- **Topics that change meanwhile:** they stay in `wantedTopics`, which is read after the load.
- **Two loads:** `isLoading` allows one for each `openLive`. In strict mode, the first one is closed, and both share the same file.
- **Announcement lost during the load:** the channel asks again when it connects (`src/lib/live.ts:83-85`).
- **A failed file:** the Turbopack runtime tries once more and then forgets the file, so the next `import()` asks for it again. This agrees with §1.1.
- **The test:** in Vitest 5.1.2, a false module that fails on the first imports and works later can be tested with `vi.mock`. It was tried.

**§3.7, session**
- `/tv`, `/tv/data` and `/tv/open/[token]` do not read who is signed in (`src/app/tv/page.tsx:15`, `src/app/tv/data/route.ts`, `src/app/tv/open/[token]/route.ts`).
- `getPageLanguage` is only used by the root layout (`src/app/layout.tsx:29,34`). So someone who sends the header to another page only changes the language of that layout. The proxy still renews the session there, and the page still checks it.
- The address decides, so a request for the content of `/tv` during a navigation in the browser gets the same treatment as opening it.

**Others**
- `listMyOrganizations` gives the permissions (`src/server/organizations/service.ts:25-44`), and `landingPage` only needs them.
- The six files of §3.5 have all the links and forms that D8 names.
- `env()` reads the whole `process.env` when it is first used, so the same build can be measured with another address.

### Findings

#### C1 — HIGH (Consistency, contradiction between sections) — correction — An existing test fails with the migration, and CON-3 does not let it change
- **Problem:** §3.1 gives `authenticated` the right to execute `managed_organizations` and `own_memberships`. `supabase/tests/attempts.test.sql:218-221` has the exact list of the functions of `private` that signed-in people can execute, without these two. CON-3 and §5.2 say that the current assertions of this file stay as they are.
- **Evidence:** run in the copy with the grants of the spec: `not ok 13 - signed-in people only execute what the triggers and the policies need`, `have: (managed_organizations)`, `want: (note_hidden)`.
- **Effect:** `test:db` cannot be green (AC13) without breaking CON-3.
- **Correction:** the grants are needed, because the policy runs as the person. Say in CON-3 and §5.2 that this list gains the two names, and that every other assertion stays. Add `supabase/tests/attempts.test.sql` to §3.9.

#### C2 — LOW (Feasibility, the test works as described) — correction — Signed out, there are no ids to compare
- **Problem:** the first test of §5.2 compares the ids read by each person, "and signed out". `anon` has no access to these tables, so the reading raises 42501 instead of giving no rows, and the comparison stops with an error.
- **Evidence:** `supabase/tests/tenant_isolation.test.sql:337-341` already expects this refusal for the four tables.
- **Correction:** take "signed out" out of the comparison and point to those tests. Or compare someone with the role `authenticated` and without `sub`, who must read nothing.

#### C3 — LOW (Completeness, every requirement with a test) — correction — AC10 is only tested when the page opens
- **Problem:** AC10 also says that the numbers of `/tv` keep updating with Auth down. §5.4 only opens the page twice. The unit test shows that `/tv/data` does not call Auth, but not that the open page gets new numbers.
- **Correction:** in the same step of §5.4, with Auth still stopped, record a sale in the local database or wait for the minute, and check that `/tv/data` answers 200 and the page updates.

#### C4 — LOW (Completeness, files) — correction — The README will say something that is no longer true
- **Problem:** `README.md:103` says that the open screens "also ask once a minute, so a lost announcement only causes a delay". After D10, a hidden tab does not. §3.9 only plans the decision about policies.
- **Correction:** add to §3.9 that this paragraph says that a hidden tab waits and asks when the person returns.

### Security
- Nothing opens: no new access to a table, and `anon` gets nothing. The helpers only give a person their own ids, have an empty `search_path`, and are in a schema that the API does not expose.
- `revoke` before `grant` in §3.1 matters, because new functions are open to everyone by default. `attempts.test.sql:222-226` and `tenant_isolation.test.sql:388-393` would catch a mistake.
- The header gives no access, and no check reads it.
- No secrets, no service role key, no new dependency, no new input to validate.

### What is good
- The test of §5.2 that compares the new policy with the old rule, for each role and for someone with two roles, protects the riskiest change.
- The `explain` test protects the gain, which no other test would notice.
- The question of every minute does not depend on the client, so a file that fails only makes the news slower.
- The rollback is complete, stays out of `supabase/migrations/`, and is tried in the copy.

## Round 2 — 2027-01-02 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.9) · **Conformance with the story:** CONFORMANT

C1 to C4 are solved, and the corrections broke nothing. There is one new finding, LOW: a hidden tab that loses its connection hears nothing until the person returns, and §3.4 says otherwise. It can be settled with a sentence.

Checked by reading the code, the tests and the installed versions of Next.js and the Supabase client. Two things were run: queries in the throwaway copy of the database, and the real Supabase client with a false connection. There was no build and no browser, so sizes, page times, layout shift and the blocked files of §5.4 are still to be proved by the implementation.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added |
| Completeness | 25% | 5 | C3 and C4 are solved, and every FR has a test |
| Consistency | 20% | 5 | CON-3, §3.1, §3.9 and §5.2 now agree |
| Feasibility | 15% | 4 | It works as proposed, except for a lost connection in a hidden tab (C5) |
| Alignment | 15% | 5 | Same as round 1 |

### Traceability (story → spec → test)
The table of round 1 still holds. These rows changed:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D6, AC4 | FR-1, §3.1 | §5.2 | OK, also signed out |
| AC6, AC13 | CON-3 | §5.2, §5.5 | OK. The only assertion that failed because of the migration is now in the plan |
| D10, AC9 | FR-5, §3.4 | §5.3, §5.4 | OK while the connection lasts (C5) |
| D12, AC10 | FR-8, §3.7 | §5.3, §5.4 | OK, with the numbers that keep updating |

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C1 | RESOLVED | CON-3 allows the two names in `attempts.test.sql:218-221` and nothing else. §5.2 and §3.9 say the same |
| C2 | RESOLVED | §5.2 compares `authenticated` without `sub`, and leaves `anon` to `tenant_isolation.test.sql:337-341`. In the copy, without `sub`, the four tables give 0 rows and no error |
| C3 | RESOLVED | §5.4 records a sale with Auth down and expects new numbers by both ways |
| C4 | RESOLVED | §3.9 changes the text about TV mode in the README |

### Check against the code

**§3.3, charts**
- With `ssr: false`, `next/dynamic` has its own `Suspense` with nothing inside while it loads, so the legend, the frame and the table do not wait.
- A failed file reaches the error boundary, because `React.lazy` throws it during the render.

**§3.4, live updates**
- The first question, the one of the minute and the one of returning do not depend on the client, and an answer with new topics calls `connect()` by itself.
- Returning to the tab works even after a lost connection: it asks at once, and the client connects again.

**§3.7, session**
- `/tv`, `/tv/data` and `/tv/open/…` are answered before the client of Supabase exists, and their code uses the client without a user (`src/server/supabase/public.ts`).
- The neighbors in `tests/server/tv/session.test.ts:37-45` still go through the check of the session.

**Tests of §5**
- **`explain`:** in the copy, the new policy shows two hashed subplans, and `note_hidden` is the only call with a column of the row. With the old policy, `has_role(organization_id, …)` and `is_self(seller_id)` appear in the filter. So the test fails when it should.
- **Audit against the table:** `audit_entries` gives at most 100 entries. The comparison has to come before `audit.test.sql:339`, which adds 100.
- **Havana:** `audit.test.sql:288-304` already has the entries around both midnights, so the new cases fit there.
- **Measures with another database:** `src/server/env.ts:14` is the only place that reads the address, and `next.config.ts` does not use it.
- **Links:** besides the ones of D8, no other link in `src/` leads to the same page with other parameters.

### Findings

#### C5 — LOW (Feasibility, the approach works) — correction — After a lost connection, a hidden tab hears nothing until the person returns
- **Problem:** §3.4 says that the channels stay open in a hidden tab, "so an announcement still asks at once". The Supabase client does not connect again while the page is hidden. Today the question of every minute covers this, and FR-5 removes it from hidden tabs.
- **Evidence:** `node_modules/@supabase/phoenix/priv/static/phoenix.mjs`: "Not reconnecting as page is hidden!". It was run with a false connection that drops. With the page visible, the client was connected again within 13 s. With it hidden, it was not, and it connected only after the page returned.
- **Effect:** small. Nobody is looking at the tab, and returning asks at once. But AC9 does not hold in this case, and the test of §5.4 will not show it, because its connection does not drop.
- **Correction:** say it in §3.4 and §6, and in the sentence of the README about hidden tabs. No code has to change.

### Security
Nothing changed since round 1: no new access, no new input to validate, no secrets and no new dependency.

### What is good
- The exception in CON-3 is exact, so the test still catches any other function that opens by mistake.
- The test with Auth down now proves what matters in a TV: numbers that keep changing, and not only a page that opens.
