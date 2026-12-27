# Validation — Working days and daily goal (S4b)

## Round 1 — 2026-12-27

**Verdict:** APPROVED. There are no open findings. The manual test of spec §5.7 is still to be done, and it is the only check of the pages in a browser.
lint ok · typecheck ok · tests 534/534 (29 files) · test:db 744/744 (11 files) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase db reset`, `npm run test:db`, all with exit code 0)

Compared with base `f8a9bbf`, including untracked files. Generated types match the local database. "Migration" below is `supabase/migrations/20261230120000_working_days.sql`. "Read" means that the code was read, but not run in a browser.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 working days of the week (AC1, AC2) | OK | migration, `create_work_week`, `set_work_week`; `src/server/calendar/{schema,service,actions}.ts`; `calendar.test.sql:55-74`; form read, `calendar-forms.tsx` |
| FR-2 dates (AC1, AC2) | OK | migration, `add_calendar_date`, `remove_calendar_date`; `calendar.test.sql:76-136`; `schema.test.ts`; form read |
| FR-3 changes from today on (AC8) | OK | migration; `rules.ts`, `versionOn` and `workingDays`; `calendar.test.sql:203-234`; see "Past days" below |
| FR-4 order of the list (AC1) | OK | `calendar/service.ts`, `getCalendar`; `rules.ts`, `nextOccurrence`; `calendar/service.test.ts` |
| FR-5 which date wins (AC4) | OK | `rules.ts`, `workingDays`; `rules.test.ts` |
| FR-6 versions of the goals (AC8) | OK | migration, `record_goal_version`, `set_currency`; `calendar.test.sql:174-241`; `settings.test.sql` |
| FR-7 daily goals (AC5, AC6, AC7) | OK | `view.ts`, `shareOf` and `listDays`; `view.test.ts`, "listDays, daily goals" |
| FR-8 situation of today (AC9, AC11) | OK | `view.ts`, `statusOf` and `describeToday`; `view.test.ts`, "describeToday"; texts read against spec §3.6, `progress-card.tsx:12-59` |
| FR-9 forecast (AC10, AC11) | OK | `view.ts`, `describeToday`; `view.test.ts`, "forecast"; `progress-card.tsx:133-138` |
| FR-10 daily chart and table (AC5, AC11) | OK, read | `charts.tsx`, `DailyChart`; `dashboard/page.tsx`, `ChartCards` |
| FR-11 even pace (AC11, AC12) | OK | `view.ts`, `listDays`; `view.test.ts`, "listDays, pace" |
| FR-12 note of Company progress (AC13) | OK | `src/lib/permissions.ts:31` |
| FR-13 demo calendars (AC15) | OK | `scripts/generate-seed.ts`; `dashboard_seed.test.sql`; the generator, run outside the repository, wrote the same `seed.sql` |
| FR-14 log (AC14) | OK | migration; `calendar.test.sql:138-155` |
| NFR-1 access (AC3) | OK | see "Security" below |
| NFR-2 privacy (AC13) | OK | migration, `dashboard`; `dashboard.test.sql`, `sees_calendar()` and `has_names()` |
| NFR-3 exact sums (AC6) | OK | whole cents in `view.ts`; the test covers 31 days, 7 kinds of week and 3 goals |
| NFR-4, NFR-5 accessibility and 375 px (AC16) | Read | table with the daily goals, marks with another shape, labels and `role="status"` are in the code. Browser: §5.7 |
| CON-1 to CON-4 | OK | "today" comes from the database; one migration; same seed; `package.json` not changed |
| Tests of §5.1 to §5.5 | OK | every listed scenario exists; see "Strength of the tests" |
| Commands of §5.6 (AC17) | OK | repeated here, with the changes described in "Upgrade and rollback" |
| Manual test of §5.7 | To do | open in the story |
| Files of §3.8, tasks and File List | OK | every changed file is listed; nothing extra |

The SQL of the migration has every line of spec §3.1. Compared with S4a and S3a, `dashboard` and `set_currency` have only the changes that the spec describes.

### Security

- The three tables have RLS. `authenticated` can only select `work_weeks` and `calendar_dates`, with a policy for owners and managers. `goal_versions` has no grant and no policy. `anon` has nothing.
- All new functions are `security definer` with an empty `search_path`. The three public ones can be run by `authenticated`, not by `anon` or `public`. The two trigger functions cannot be run by clients.
- A seller, a member of another organization and an unknown organization get the same 42501 from the three functions. The actions validate with Zod, and the service checks the role again.
- `goal_versions` uses a composite key to `memberships`, so it cannot point to a seller of another organization.
- No secrets or private data in the diff. No tracked or new file mentions `docs/proposta-inicial.md`, which git ignores through `.git/info/exclude`.

### Past days

With the seed, in one transaction rolled back at the end, the real answers of `dashboard` went through the real `buildDashboard`. The company goal was raised, the days of the week were changed, a day off was added for tomorrow, Christmas was removed, and then the goal was removed.

- After each step, every field of December 1 to 26 was the same as before. November was also the same.
- With a goal, the daily goals from today on added up exactly to the goal minus the net before today (26,372.82, then 851,372.81), and the even pace ended at the goal.

### Strength of the tests

Faults were put on purpose in copies of the code, or in transactions that were rolled back.

- **TypeScript:** 29 faults in `view.ts`, `rules.ts`, `service.ts` and `schema.ts`. The tests found all of them.
- **SQL:** 29 faults in the functions and 7 in the grants and policies. The tests found 35. The other one, a grant to insert into `work_weeks`, changes nothing by itself, because RLS still refuses the insert with the same error.

### Dates of the month

The implementer ran pgTAP only on December 27. Here, "today" was moved inside the transaction of each test:

- December 31, January 1 and January 2: `calendar`, `dashboard`, `settings` and `tenant_isolation` pass.
- Nine other days, from December 28, 2026 to March 2029, including the end of February and the start of March: `calendar` and `dashboard` pass.

### Upgrade and rollback

In one transaction, rolled back at the end: the rollback SQL of spec §3.2, with the two older functions, ran without errors and left none of the three tables. The migration was then applied again over the existing data. Both organizations got Monday to Friday from 2000-01-01, and the 240 goals got 240 matching versions. All functions ended with the same definitions and grants. This replaces `migration up` on a real S4a database, which was not repeated.

### Findings

None.

### Notes (non-blocking)

- **Declared divergences:** all five are as reported and accepted as technical. None changes scope. (1) follows the permissions form. (2) keeps the text of the spec, and the tooltip has nothing to show on a coming working day without a goal. (3) and (4) are texts. (5) is harmless, because `remove_calendar_date` raises none of those codes, and other errors are thrown.
- **Observations of the implementer:** both are correct and follow the spec. "Goal for each of the next working days" also appears with one day left. A goal with fewer cents than working days shows "Reached" on some days.
- **Names with only a tab or a line break:** a direct call to `add_calendar_date` accepts them, because `btrim` only removes spaces, as in the spec. The form refuses them. Only owners and managers can do it, in their own organization.
- **"Date added." twice in a row:** the text does not change, so a screen reader may not announce the second one. Found by reading.
- **Not verified:** the pages in a browser, including the marks and tooltips of the chart, 375 px and 1280 px, the keyboard, dark mode and screen readers; `npm run db:seed` and `npm run db:types` themselves, which write to the repository; and any remote database.
- **Outside the implementation, as instructed:** the status lines of `docs/specs/README.md` and of the story.
- **Local database:** reset at the end, with only the seed.
