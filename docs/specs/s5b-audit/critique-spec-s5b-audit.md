# Spec critique — Notice of blocked attempts and audit page (S5b)

## Round 1 — 2026-12-28 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** CONFORMANT

The SQL runs as written on Postgres 17.12 and gives the right answers. Three MEDIUM corrections remain, all about the browser side. None needs a decision from the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added |
| Completeness | 25% | 4 | One file is missing from §3.8 (C2); AC14 is not fully checked (C6) |
| Consistency | 20% | 3 | §3.2 contradicts CON-3 (C1); §1 has a wrong reason (C4) |
| Feasibility | 15% | 4 | The SQL was tried; the place of the notice fails on short pages (C3) |
| Alignment | 15% | 5 | Follows the patterns of the code and the project rules |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, AC1 | FR-1, FR-4, NFR-1 | 5.1 announcement, 5.3 steps 2 and 7 | Covered; the corner fails on short pages (C3) |
| D2, D3, AC6, AC7 | FR-2, FR-4, §3.5 | 5.1 roles and two organizations, 5.3 steps 5 and 6 | Covered |
| D4, AC3, AC4 | FR-3, FR-5 | 5.1 dismissing, 5.2 notices, 5.3 step 3 | Covered |
| D5, D16, AC2 | FR-2 | 5.1 counting, 5.3 step 3 | Covered |
| D6, D13, AC5 | FR-5, FR-9 | 5.1 all months, 5.2 actions, 5.3 step 4 | Covered |
| D7, D8, AC13 | FR-1, FR-4 | 5.1 announcement, 5.3 step 7 | Covered; see C2 for failures of Auth |
| D9, AC8 | FR-6, FR-11 | 5.1 roles, 5.2 service, 5.3 step 8 | Covered |
| D10, AC11 | FR-6 | 5.1 pages, 5.2 service (50 and 51) | Covered |
| D11, D12, AC10 | FR-7 | 5.1 filters, 5.2 service | Covered |
| D12, D14, AC9 | FR-8 | 5.1 names, 5.2 view and schema | Covered |
| D14, D17, AC12 | FR-10 | 5.1 isolation | Covered |
| D15 | §3.1: nothing about the origin is stored | – | Covered |
| AC14 | NFR-2 | 5.3 steps 2 and 9 | Partial: the announcement to screen readers has no check (C6) |
| AC15 | CON-3 | Whole suite, 5.3 step 5 | Covered; C1 changes TV mode |
| R4 | §3.7 | 5.3 step 9 | Covered |

### Check against the code
The migration, a set of scenarios and the rollback were run on the local database inside transactions that were rolled back. Nothing was left there.
- **Migration:** no error, and no conflict between output columns, parameters and tables. The rollback also runs in the order given (without its last line, about `schema_migrations`).
- **Results as specified:** counting after joining and after dismissing; an older id or an entry that is not an attempt changes nothing; a person who manages B and sells in A only gets B; months in the time zone of the organization; paging among entries with the same time; the five kinds of author; no id of an outsider in the answer.
- **Access:** a seller gets `42501` from `audit_entries` and `dismiss_tv_attempts`. Signed-in clients cannot select `attempts_channel` or `attempt_dismissals`. `anon` cannot execute `tv_attempts`.
- **Column grant:** with the migration, exactly seven of the existing test files fail: calendar, goals, permissions, sales, settings, tv and webhook. The spec lists all of them. `tenant_isolation` still passes, and is listed for the new table. No code in `src/` reads `audit_log`.
- **Actions:** the 19 actions and their payloads in §3.6 match every `write_audit` call of the migrations.
- **Next.js 16.5.3:** `notFound()` works in route handlers (`functions/not-found.md`). A `Form` with a text `action` navigates with GET (`components/form.md`). `onNavigate` does not run for a new tab (`components/link.md:504`), which fits "See the audit".
- **Lines cited:** `tv_mode.sql:340-349`, `controls.tsx:8` and `calendar-forms.tsx:10` are right.

### Findings

#### C1 — MEDIUM (Consistency, contradiction between sections) — correction — `openLive` changes when TV mode asks
- **Problem:** in §3.2, without topics, `openLive` "asks at once". Today `useTvData` without a first channel does not: it only joins `if (firstChannel)`, and waits for the minute (`src/app/tv/use-tv-data.ts:100-102`). That is the case of a first answer "failed" or "no_access". CON-3 promises the "same requests", and §3.2 says that the behavior is kept.
- **Correction:** make asking at once an explicit option that only the notice uses. Or keep the change, and say in CON-3 and in §6 that a TV without a first answer now asks at once.

#### C2 — MEDIUM (Completeness, files; Accuracy) — correction — `/notices` does not behave like `/tv/[orgId]/data` when Auth fails
- **Problem:** the proxy answers 503 when Auth cannot be reached only for paths that match `isMemberTvData` (`src/server/supabase/session.ts:15,45`). For `/notices` it redirects to the sign-in page. `answerStatus` reads a redirect as "no_access" (`src/lib/tv-requests.ts:11-13`), and §3.5 then removes the notices, although a failure should keep them. For the `POST`, the spec does not say what counts as a failure. A `fetch` that follows the redirect could take the sign-in page for a success, and the notice would stay hidden without being dismissed.
- **Correction:** include `/notices` in that rule of `session.ts`, with `session.ts` in §3.8 and a case in `tests/proxy.test.ts` or `tests/server/tv/session.test.ts`. Send the `POST` with `redirect: "manual"`, and treat anything other than 204 as a failure.

#### C3 — MEDIUM (Feasibility) — correction — On a short page the notice is not in the corner
- **Problem:** `sticky bottom-0` only holds an element that would be below the screen. It does not push it down. The `main` of the organization pages does not grow (`src/app/org/[orgId]/layout.tsx:41`), so on a page shorter than the screen the notice appears right under the content, in the middle of the screen. D1 says the corner, which the user chose.
- **Correction:** add `mt-auto` and `self-end` to the notice. The `body` is already a column with `min-h-full` (`src/app/layout.tsx:26`). Add a short page, such as an audit without entries, to step 9 of §5.3.

#### C4 — LOW (Consistency) — correction — "At least a minute since the last" is not always true
- **Problem:** §1 uses this to say that dismissing by time is safe. `create_tv_link` clears `last_refusal_at` (`20261231120000_tv_mode.sql:260`), so a new link allows another attempt within the minute. The conclusion still holds, because the lock on the row of `tv_settings` puts the attempts in order.
- **Correction:** correct the reason.

#### C5 — LOW (Consistency) — correction — Details of the notice and the filters
- `scroll-padding-bottom: 14rem` is less than the "half of the height of the screen" that the notice can take, so with several notices a field with the focus can be behind them. Use the same limit in both.
- `openLive` inherits `storageKey: tv-${performance.now()}` (`use-tv-data.ts:56`). In TV mode two clients now start together and can get the same key, which the comment there wants to avoid. Use a random id.
- `SelectField` is `required` (`src/components/form.tsx:66`), so an option "All" with an empty value would block "Filter". Say `required={false}`, or give it a value.

#### C6 — LOW (Completeness, tests) — correction — Nothing checks that the notice is announced
- **Problem:** AC14 asks for the announcement to screen readers. Step 9 only covers the keyboard and the size, and step 2 the focus. `role="status"` also reads the whole region again when one of several notices changes.
- **Correction:** add to step 9 a check with a screen reader, or of the live region in the accessibility tree, and set `aria-atomic="false"`.

### Security
- The three functions for clients check the role in the database, have an empty `search_path`, and are revoked from `public` and `anon`. The two private ones are not open to clients.
- `attempt_dismissals` has `organization_id`, RLS, no grants, and a composite foreign key.
- The id of the author is blocked in the table and never returned. An outsider only appears as a kind.
- The `POST` only accepts JSON, is validated with Zod, and only writes the caller's own row.
- No service role key, secret or new dependency. The rollback is in the spec, and not in `supabase/migrations/`.

### What is good
- Using the id of an entry, and not its time, for dismissing and paging avoids losing microseconds.
- The announcement is in a trigger that cannot undo the record, and the sending can be replaced in the tests.
- The list of existing tests that the grant breaks is complete.
- A route instead of a server action keeps a form that is being filled in untouched.

## Round 2 — 2026-12-28 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.6) · **Conformance with the story:** CONFORMANT

C1 to C6 are resolved, and the corrections broke nothing. Three LOW corrections remain: two in the manual steps, one in the server part of the notice. None needs a decision from the user. The SQL did not change since round 1, so it was read again but not run.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added |
| Completeness | 25% | 4 | The manual steps miss some preparation and the page of an invitation (C7, C8) |
| Consistency | 20% | 4 | On two pages, §3.5 does not give what NFR-1 promises (C9) |
| Feasibility | 15% | 5 | The browser side now fits the code that exists |
| Alignment | 15% | 5 | Follows the patterns of the code and the project rules |

### Traceability (story → spec → test)
Only what changed since round 1. The other rows of that table are still right.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, AC1 | FR-4, NFR-1, §3.5 | 5.1 announcement, 5.3 steps 2, 7 and 9 | Covered, also the corner on short pages |
| D2, D3, AC6, AC7 | FR-2, FR-4, §3.5 | 5.1 roles and two organizations, 5.3 steps 5 and 6 | Covered in the design; no step opens the page of an invitation (C8) |
| D7, AC13 | FR-1, FR-4, §3.4 | 5.1 announcement, 5.2 session, 5.3 step 7 | Covered, also when Auth fails |
| AC14 | NFR-2 | 5.3 steps 2 and 9 | Covered, now with a screen reader |
| AC15 | CON-3 | Whole suite, 5.3 step 5 | Covered |

### Check against the code
- **Address of step 2:** right. `/tv?amounts=1` reads the cookie that the link left in step 1, reports the attempt and goes back to `/tv` (`src/app/tv/page.tsx:26-31`).
- **Seed:** it has an owner and a manager in each organization, for steps 2 and 3, but nobody in two organizations (`supabase/seed.sql`, memberships). See C8.
- **Place of the notice:** the `body` is a column with `min-h-full` (`src/app/layout.tsx:26`), and `CenteredCard` grows (`centered-card.tsx:14`), so `mt-auto self-end` works on the organization, onboarding and invitation pages. Full screen is asked for the whole document (`src/app/tv/controls.tsx:72`), so the notice is visible there.
- **"See the audit" when that page is already open:** Next.js 16.5.3 asks for the page again on a link to the same address (`next/dist/client/components/app-router-state.js:183-202`, `render-tree.js:246`), so the new attempt appears.
- **Filters:** `listMembers` needs `view_members`, which managers always have (`organizations/service.ts:32-34,155`). `isMonth` and `current_month` exist for the normalization. The value `all` passes the `required` of `SelectField`, and falls back to null.
- **Tokens:** `token.created` and `token.revoked` have no `token_id` in the payload (`20261228120000_sales_webhook.sql:130-133,161-164`), so their author is the person, and not "Webhook".

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.2: `asksAtOnce` is optional, and `useTvData` does not use it. Same as `use-tv-data.ts:100-102` |
| C2 | RESOLVED | §3.4 includes `/notices` in the rule of `session.ts:45`; §3.5 only accepts 204, with `redirect: "manual"`; the file and its test are in §3.8 and §5.2 |
| C3 | RESOLVED | §3.5 has `mt-auto self-end`, and step 9 has a short page |
| C4 | RESOLVED | §1 gives the lock as the reason, and names the case of a new link |
| C5 | RESOLVED | The same `50dvh` in both places, a counter for the key, and the value `all` |
| C6 | RESOLVED | `aria-atomic="false"` in §3.5, and a screen reader in step 9 |

### Findings

#### C7 — LOW (Completeness, tests) — correction — After step 4 there is no link for the next steps
- **Problem:** step 4 turns the link off. Steps 5 and 7 need new attempts, step 5 also needs the TV of the link, and steps 6 and 9 need a notice. Without a link, `tv_by_link` answers "unknown" and records nothing (`20261231120000_tv_mode.sql`, `tv_by_link`). Also, "Close everything" in step 3 would close the private window, which loses the cookie of the link.
- **Correction:** start step 5 with "Create a new link and open it in the private window". In step 3, say "Close the two browsers", and keep the private window.

#### C8 — LOW (Completeness, tests) — correction — Step 6 needs a person that the seed does not have, and no step opens an invitation
- **Problem:** in the seed, each person belongs to one organization. The page of an invitation is in D2 and in §3.5, with three answers, but nothing in §5 checks it.
- **Correction:** one preparation solves both: as the owner of Aurora, invite `manager@harbor.example` as a seller, create a TV link in Harbor and make an attempt with it. The invited person sees the notice of Harbor on the page of the invitation, accepts it, and then sees it on the pages of Aurora. Opening the invitation again gives the "already a member" answer.

#### C9 — LOW (Consistency, contradiction between sections) — correction — On two pages the notice can delay or break the page
- **Problem:** NFR-1 says never. But `attempt-notices.tsx` waits for `listMyOrganizations()`, which throws if its query fails (`organizations/service.ts:28`). The organization pages and TV mode already depend on that query. `onboarding/page.tsx` and `invite/[token]/page.tsx` do not, so there it is a new wait, and its failure would show the error page instead of the form. It is LOW because the same database serves those pages, so it would seldom fail alone.
- **Correction:** in `attempt-notices.tsx`, catch the failure, log it and render nothing, and put the component inside `Suspense` with no fallback. Or limit NFR-1 to what it gives.

### Security
Nothing new against round 1. The 503 for `/notices` has no data, and is only for a failure to reach Auth; signed-out people still go to the sign-in page. The `POST` checks the session, the role and the input, and the database checks the role again.

### What is good
- Only 204 counts as dismissed, so a failure can never hide an attempt.
- `asksAtOnce` keeps TV mode as it is, and the reason is written down.
- The reason for a counter instead of `crypto.randomUUID` avoids a failure on a TV without HTTPS.
