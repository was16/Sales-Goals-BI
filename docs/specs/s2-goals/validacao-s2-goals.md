# Validation — Monthly goals (S2)

## Round 1 — 2026-12-26

**Verdict:** APPROVED
lint ok · typecheck ok · tests 136/136 · test:db 203/203 (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`)

Compared with base `8ead958`, including untracked files. Generated types match the local database (`supabase gen types typescript --local`, no difference). "Migration" below is `supabase/migrations/20261226120000_goals_and_settings.sql`.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 set a goal (AC1, AC2) | OK | migration, `set_goal`; `src/server/goals/service.ts:66`; `goals.test.sql:36-48`, `:64-67` |
| FR-2 remove a goal (AC3) | OK | migration, `remove_goal`; `src/server/goals/service.ts:84`; `goals.test.sql:75-86` |
| FR-3 one goal per target (AC2) | OK | migration, `unique nulls not distinct`; `goals.test.sql:116-117` |
| FR-4 only open months (AC5) | OK | migration, `SG003` in both functions; `src/server/goals/service.ts:62`; `goals.test.sql:31-32`, `:89-90` |
| FR-5 only sellers of the organization (AC6) | OK | migration, `SG004` and composite foreign key; `goals.test.sql:92-94`, `:118` |
| FR-6 amounts (AC9) | OK | `src/server/goals/schema.ts:8-21`; migration, `SG005`; `goals.test.sql:96-112` |
| FR-7 audit entry in the same transaction (AC3, AC4, AC11) | OK | migration, `private.write_audit`; `goals.test.sql:50-73`, `:121-139`; `settings.test.sql:45-56` |
| FR-8 append-only audit log (AC13) | OK | migration, grants and policy; `goals.test.sql:146-157` |
| FR-9 every member reads goals (AC8) | OK | migration, goals policy; `goals.test.sql:158-160` |
| FR-10 total and difference (AC7) | OK | `src/server/goals/summary.ts:8`; `goals/page.tsx:13-17`, `:89-94` |
| FR-11 month navigation (AC17) | OK | `src/server/goals/service.ts:40-43`; `goals/page.tsx:52-68` |
| FR-12 settings on creation (AC10) | OK | migration, `create_organization`; `create-organization-form.tsx`; `organizations.test.sql:24-43` |
| FR-13 change settings; none for sellers (AC11) | OK | `src/server/organizations/service.ts:47`, `:78-120`; `settings.test.sql:31-83` |
| FR-14 money format (AC1) | OK | `src/lib/money.ts:5`; `tests/lib/money.test.ts` |
| FR-15 navigation (AC14) | OK | `organization-nav.tsx:14-18`; `layout.tsx`, `showSettings` |
| FR-16 seed (AC15) | OK | `scripts/generate-seed.ts`. Generated again outside the repository: same as `supabase/seed.sql` |
| FR-17 existing organizations | OK | migration, temporary defaults; `settings.test.sql:27-28`. The upgrade over S1 data was not repeated (see notes) |
| NFR-1 isolation, same error (AC12) | OK | `tenant_isolation.test.sql:45-50`, `:66-79`, `:93-94`, `:103-111` |
| NFR-2 one write at a time (AC11) | OK | migration, `private.lock_organization` runs first in all four write functions. By reading; the two-session test is the implementer's |
| NFR-3 widths and labels (AC14) | OK | Labels in `goal-form.tsx:40-49` and `src/components/form.tsx`. Widths measured by the implementer only (see notes) |
| NFR-4 checks green (AC16) | OK | Commands above; CI has not run on this work |
| CON-1 to CON-4 | OK | Actions only validate and call the service; no new dependency; S1 migration unchanged; no service role key |
| Tests §5.1 to §5.3 (pgTAP) | OK | Every listed scenario exists in `goals`, `settings`, `organizations` and `tenant_isolation` |
| Tests §5.4 and §5.5 (Vitest) | OK | Every listed scenario exists in `tests/lib/`, `tests/server/goals/`, `tests/server/organizations/` and `tests/server/actions.test.ts` |
| Files §3.7 and story File List | OK | Every changed file is in both; no unreported change |

**Sellers and Settings (story D22).** Checked in the local database as `seller1@aurora.example`, in a read-only transaction:

- Refused: selecting `time_zone`, joining to it from `memberships`, filtering or sorting by it, reading the whole row, `get_time_zone`, `private.lock_organization`, `set_currency` and `set_time_zone`.
- `audit_log` returns no rows. `authenticated` can select only `id`, `name`, `created_at` and `currency` of `organizations`.
- On the page, `getSettings`, `setCurrency` and `setTimeZone` all start with `requireManager`, which gives the 404 page, and the link depends on `canManage`.
- The spec (FR-13, FR-15, §3.1, §3.3, §3.5, §5.2, §5.3) and the code agree with each other and with D22.

**Secrets.** A search for common token and key patterns in all changed and new files found nothing. `.env.local` is ignored by git and `.env.example` keeps empty values.

### Findings

None.

### Notes (non-blocking)

- **Declared choices (a) to (f):** accepted. They are as reported, fit the FRs and change no rule or scope. The only new visible text is the description on the Settings page (e).
- **Manual test, step 10, is incomplete**, as the implementer declared: onboarding was not measured at 1280 px, and the keyboard was not tried on Settings beyond what the report lists. The story marks "Manual test" as done, so these two checks should be finished before the story closes.
- **`supabase db reset` was not run in this round**, because the task allowed only `test:db` and read-only queries. Instead, the migration recorded in the local database was compared with the file, ignoring comments and whitespace: they are the same.
- **Not repeated here:** `npm run build`, the browser test, the upgrade over S1 data, the two-session lock test and the rollback SQL. For these, the only evidence is the implementer's report.
- **`requireManager` has no automated test.** The spec does not ask for one. The database refuses sellers by itself, with tests, but the 404 page is only checked by hand.
- **Outdated wording:** story §2 still says that settings can come from the same query as the organization. Since D22, only the currency does.
