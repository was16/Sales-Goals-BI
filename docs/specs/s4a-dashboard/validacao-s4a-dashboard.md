# Validation — Dashboard (S4a)

## Round 1 — 2026-12-27

**Verdict:** REJECTED, only because of V1 (low severity, a gap in a test). No defect was found in the application or in the SQL.
lint ok · typecheck ok · tests 416/416 (26 files) · test:db 597/597 (10 files) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase db reset`, `npm run test:db`, all with exit code 0)

Compared with base `4f896c3`, including untracked and renamed files. Generated types match the local database. "Migration" below is `supabase/migrations/20261229120100_dashboard.sql`. "Browser" is headless Chrome against a production build, and "direct calls" went to the local REST API without the app.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 totals of the month (AC1, AC7, AC8, AC9) | OK | migration:44-173, same as spec §3.1; `src/server/dashboard/service.ts:14-33`; `dashboard.test.sql`; direct calls |
| FR-2 month (AC13) | OK | migration:66-70; `service.ts:26`; direct calls with 2099, 1999, `infinity` and a date BC all give the current month; browser |
| FR-3 own and company progress (AC1, AC8) | OK | `view.ts:26-41`; `dashboard/progress-card.tsx`; browser: the net equals the one on Sales, before and after a new sale |
| FR-4 ranking (AC3, AC13) | OK | `view.ts:44-84`; `dashboard/page.tsx:72-168`; browser |
| FR-5 percentages (AC4) | OK | `view.ts:17-21`; `money.ts:26-28`; `view.test.ts`, "percentOf" |
| FR-6 daily chart (AC5) | OK | `view.ts:87-109`; `charts.tsx:66-97`; browser: a negative day goes below zero, with the rounded end at the bottom |
| FR-7 accumulated chart (AC6) | OK | `charts.tsx:99-166`; browser; without a goal there is only one line |
| FR-8 permissions of new and existing sellers (AC10) | OK | migration:4-38; `dashboard.test.sql`, "New sellers"; upgrade repeated, see below |
| FR-9 warnings (AC11) | OK | `src/lib/permissions.ts:71-96`; `permissions-form.tsx:72-87`, `:149-219`; browser, with the keyboard, in both directions and with both answers |
| FR-10 landing page (AC9, AC12) | OK | `src/lib/paths.ts:4-12`; `org/[orgId]/page.tsx`; `layout.tsx:32`; browser: sign-in, new organization, switcher, accepted invitation, and a seller without any part (Sales, and a 404 on the dashboard) |
| FR-11 demo dates (AC14) | OK | `scripts/generate-seed.ts:208-212`, `:257-274`; after a reset, both organizations end today, nothing is in the future, and 25 sales are canceled; the generator, run outside the repository, wrote the same file |
| NFR-1 isolation (AC9) | OK | direct calls: `anon` gets "permission denied"; an owner of another organization and a seller without any part get the same 42501; so does a null organization |
| NFR-2 one snapshot, whole cents | OK | one `stable` function; `view.ts`; `toCents` in one place, `money.ts:31` |
| NFR-3 accessibility (AC11, AC15) | OK | tables under both charts; keyboard tooltip; focus goes back to the checkbox; browser |
| NFR-4 375 px (AC15) | OK | browser: no sideways scrolling on the dashboard of an owner, on an empty one, or with the pop-up open |
| NFR-5 weight | OK | the Recharts file was not loaded on the Sales page |
| CON-1, CON-2, CON-3 | OK | two migrations; the seed is identical on each run |
| Tests of §5.1 | **PENDING** | V1; everything else in the list exists |
| Tests of §5.2 and §5.3 (AC2) | OK | `dashboard_seed.test.sql` (12), `tenant_isolation.test.sql` (127); the December numbers of the eight sellers were calculated again from the text of the seed, by a new script, and match |
| Tests of §5.4 | OK | the seven listed files; every listed scenario exists |
| Commands of §5.5 (AC16) | OK | repeated here, except `migration up`, replaced by the check below; Recharts uses `react-is` 19.3.1 |
| Manual test of §5.6 | User's | most of it was repeated in an automated browser; still open in the story |
| Files of §3.9, tasks and File List | OK | every changed file is listed; nothing extra |

### Security of the function

- Each of the four permissions alone returns only its part. With each one, a seller of the seed read no goals, no other member and no sales of others from the tables.
- Execution is granted to `authenticated` and not to `anon` or `public`. `search_path` is empty. The only function open to `anon` is still `record_webhook_sale`.
- The answer has no ids. Future goals cannot be read through it.

### Upgrade and rollback

In one transaction, rolled back at the end: the rollback SQL of spec §3.1 ran without errors. Then Goals was removed from one seller and Members from another, and the second migration was applied again. The first seller got none of the four, the second got all but the ranking, and the other six got the four. The definitions and grants of all functions were the same as before. The rolled-back schema was not compared with a real S3b database.

### Findings

#### V1 — PENDING — Two of the four permissions are not fully tested against the tables

**Severity:** low. Only a test is missing; the behavior is right, as checked by hand above.

Spec §5.1 asks, for each of the four permissions alone, that the seller "still reads no sales of others, goals or other members from the tables" (AC8). `supabase/tests/dashboard.test.sql` checks all three tables for `view_own_progress` and `view_ranking`, but:

- for `view_company_progress`, only `goals`; `memberships` and `sales` are missing;
- for `view_charts`, only `sales`; `goals` and `memberships` are missing.

**What needs to happen:** add the four missing checks and update `plan(50)`.

### Notes (non-blocking)

- **Declared divergences:** all five are as reported, and accepted. The first four are in spec §2.4. The fifth only adds tests.
- **Older tests also need a reset:** after the browser test, which invited a seller and recorded a sale, `npm run test:db` failed in three files. The seed test gave one failure, with its message, as designed. `invitations.test.sql` (test 18) and `webhook.test.sql` (test 30) also failed, without saying why. Neither file changed in this story, and both pass after a reset. The README only mentions the seed test, so a sentence about the others would help.
- **Texts of the pop-up and the note:** correct in the cases tried. With many conflicts the text repeats itself ("Own progress shows goals. Company progress shows goals."), as the spec defines.
- **Screen readers:** the note appears without being announced. The pop-up has just said the same, so nothing is lost. Both tables open with the same text, "Show as a table", and only the title of the card tells them apart.
- **`package-lock.json`:** only `recharts`, `react-is` and their dependencies, all from the npm registry. The old `react-is` 16.13.1 only moved under `prop-types`.
- **Not verified:** the whole script of §5.6 with the keyboard only, dark mode, screen readers, browsers other than Chrome, and any remote database.
- **Outside this story's implementation, as instructed:** `docs/specs/README.md`, the renamed folder, the texts of the story and spec, and the S4a and S4b stories in the brief.
- **Local database:** reset at the end, with only the seed.

## Round 2 — 2026-12-27

**Verdict:** APPROVED. V1 is fixed and there are no open findings.
lint ok · typecheck ok · tests 416/416 (26 files) · test:db 601/601 (10 files) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase db reset`, `npm run test:db`, all with exit code 0)

Compared with base `4f896c3`. By modification time, only `supabase/tests/dashboard.test.sql`, `permissions-form.tsx`, `README.md` and the spec are newer than the round 1 report. Round 1 kept no copy of the files, so the time is the only evidence that the others did not change. For that reason, their code was read again.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1, FR-2, NFR-1, NFR-2 (AC1, AC7, AC8, AC9, AC13) | OK | `supabase/migrations/20261229120100_dashboard.sql:44-173`, read again, same as spec §3.1; `src/server/dashboard/service.ts:14-33`; `dashboard.test.sql` |
| FR-3 to FR-7 (AC1, AC3 to AC6) | OK | `src/server/dashboard/view.ts`; `dashboard/{page,progress-card,charts}.tsx`, read again; `view.test.ts` |
| FR-8 (AC10) | OK | migration:4-38; `dashboard.test.sql:204-212` |
| FR-9 (AC11) | OK | `src/lib/permissions.ts:71-96`; `permissions-form.tsx:41-50`, `:149-157`, `:200-204`; `tests/lib/permissions.test.ts` |
| FR-10 (AC9, AC12) | OK | `src/lib/paths.ts:4-12`; `org/[orgId]/page.tsx`; `layout.tsx:32` |
| FR-11, CON-3 (AC14) | OK | `scripts/generate-seed.ts:208-212`, `:257-274`; after the reset the last sale is from today, with 25 canceled sales. The generator was not run again |
| NFR-3, NFR-4, NFR-5 (AC11, AC15) | OK, from round 1 | checked in the browser in round 1; the code was read again, the browser was not used |
| CON-1, CON-2 | OK | two migrations; the generated types match the local database |
| Tests of §5.1 (AC8) | OK | `dashboard.test.sql:161-186`; see V1 below |
| Tests of §5.2 to §5.4 (AC2) | OK | all pass; files not changed since round 1 |
| Commands of §5.5 (AC16) | OK | see the first lines; Recharts uses `react-is` 19.3.1. `migration up` was not repeated |
| Manual test of §5.6 | User's | open in the story |
| Spec §2.4, the two new lines | OK | "Charts" in the plural: `permissions-form.tsx:47`; the reset: `README.md`, "Scripts" |
| Files of §3.9, tasks and File List | OK | every changed file is listed; nothing extra |

### Status of previous findings

- **V1 — FIXED.** For each of the four permissions, `dashboard.test.sql` now checks `goals`, `memberships` and `sales`: lines 165-167, 171-173, 179-181 and 184-186, with `plan(54)`. The checks also detect a real leak. With temporary policies that opened the three tables to `view_company_progress`, exactly tests 36, 37 and 38 failed; to `view_charts`, exactly 45, 46 and 47. This was done inside the transaction of the test, which is rolled back.
- **Note of round 1 about the README — done.** The new sentence matches what round 1 saw.

### Findings

None.

### Notes (non-blocking)

- **"Charts show":** checked by reading, not in the browser. The pop-up and the note use the same function, and the sentences are correct with one or two hidden items, for example "Charts show goals and the company total, although Goals and Company progress are off." No automated test covers this text, and the spec does not ask for one.
- **Implementer's report:** its numbers match. The build, which it had not run in this round, passes.
- **Not verified:** the whole script of §5.6 with the keyboard only, dark mode, screen readers, browsers other than Chrome, and any remote database.
- **Local database:** reset, with only the seed.
