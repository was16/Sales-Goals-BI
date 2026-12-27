# Validation — Sales, returns and seller permissions (S3a)

## Round 1 — 2026-12-26

**Verdict:** REJECTED. The only open finding is V1, a declared divergence that needs the user's decision. No defect was found.
lint ok · typecheck ok · tests 251/251 (19 files) · test:db 384/384 (7 files) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run build`, all with exit code 0)

Compared with base `855d678`, including untracked files. Generated types match the local database, and the generator, run outside the repository, gives the same `supabase/seed.sql`. "Migration" below is `supabase/migrations/20261227120000_sales_and_permissions.sql`.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 record a sale (AC1, AC2) | OK | migration:200; `src/server/sales/service.ts:150`; `sales/sales-forms.tsx:7`; `sales/page.tsx:58-74`; `sales.test.sql:60-84` |
| FR-2 numbers (AC3) | OK | migration:200-247, unique key at :12; `sales.test.sql:63-76`; two sessions gave 387 and 388 |
| FR-3 amounts (AC4) | OK | `src/server/amount.ts:6`; migration:127; `sales.test.sql:86-106` |
| FR-4 cancel a sale (AC5) | OK | migration:251; `src/server/sales/view.ts:40`; `sales.test.sql:108-130` |
| FR-5 returns (AC6, AC7) | OK | migration:289; `sales.test.sql:132-152`; browser |
| FR-6 cancel a return (AC8) | OK | migration:334; `sales.test.sql:154-169` |
| FR-7 stored days (AC9) | OK | migration:60; `sales.test.sql:54-58`, `:256-271` |
| FR-8 own sales, with permission (AC10) | OK | migration:70, :106, :143; `sales.test.sql:204-227` |
| FR-9 what each role reads (AC11) | OK | migration:542-556; `sales.test.sql:229-242`; real API as owner, `seller1` and `seller2` |
| FR-10 permissions page (AC12) | OK | migration:375; `src/server/permissions/`; `permissions-form.tsx`; `permissions.test.sql:43-78` |
| FR-11 defaults (AC13) | OK | migration:165-192; `permissions.test.sql:32-41`; upgrade checked, see below |
| FR-12 view permissions (AC14) | OK | migration:558-572; `src/server/organizations/service.ts:60`, `:138`; `src/server/goals/service.ts:37`; `organization-nav.tsx:20-21`; `permissions.test.sql:95` onwards |
| FR-13 landing page (AC15) | OK | `src/lib/paths.ts:2`, used in the five places; browser |
| FR-14 audit entries (AC16) | OK | migration, `private.write_audit` in the five write functions; `sales.test.sql:171-202`, `:273-293`; `permissions.test.sql:80-93` |
| FR-15 currency lock (AC17) | OK | migration:471; `organizations/service.ts:107`; `settings/page.tsx`; `settings.test.sql`, "With sales" |
| FR-16 Sales page (AC7, AC19) | OK | `src/server/sales/service.ts:67`; `sales/page.tsx`; `sales.test.sql:244-254` |
| FR-17 open by number (AC23) | OK | `src/server/sales/actions.ts:66`; `service.ts:121`; browser |
| FR-18 confirmation (AC5, AC8) | OK | `sale-forms.tsx:8`; browser, both accepting and refusing |
| FR-19 seed (AC20) | OK | `scripts/generate-seed.ts`; no previous seed row changed; queries below |
| NFR-1 isolation (AC18) | OK | migration:503-556; `tenant_isolation.test.sql` covers the three tables and the seven functions |
| NFR-2 simultaneous requests | OK | Two-session tests below |
| NFR-3 total from Postgres | OK | migration:445; `sales.test.sql:252` (1,001 sales) |
| NFR-4 keyboard and widths (AC21) | OK | Browser at 375 px and 1280 px, and with the keyboard only |
| CON-1 to CON-3, project rules | OK | No new dependency or service role key; earlier migrations unchanged; actions only validate and call the service; empty `search_path` and revoked `execute`; composite foreign keys |
| Tests §5.1 to §5.5 | OK | Every listed scenario exists |
| §5.6 commands (AC22) | OK | Repeated, see below. CI has not run on this work |
| §5.7 manual test | User | Not counted as pending |
| Sale page fields (story D30, spec §3.7) | V1 | `sales/[number]/page.tsx:24-29` |
| Files §3.9, story tasks and File List | OK | Every changed file has an origin; "Manual test" is correctly left open |

### Checks repeated in this round

- **Concurrency**, with two `psql` sessions. In all five cases the second session was seen waiting on a lock in `pg_stat_activity`, including the case that the implementer had only deduced.
  - Two sales: 387 and 388.
  - The same sale canceled twice: the second got SG009, with one audit entry.
  - Two full returns: the second got SG013.
  - First sale, then currency change: SG006.
  - Currency change, then first sale: the sale was logged in EUR, the new currency.
- **Rollback and upgrade**, in one transaction that was rolled back: the rollback SQL of the spec, including its last step (`set_currency`), and then the migration again over existing members. The 8 sellers got exactly the three defaults; owners and managers got none.
- **Seed:** `sale_count` equals the highest number (386 and 248). No return is above its sale, before the day after it, or on a canceled sale. Every `sold_on` matches its moment in the organization's time zone.
- **Browser and real API:** the implementer's two scripts were read and then run against a new production build. All checks passed, except those noted under "Test server" below, which passed when repeated.

### Findings

#### V1 — DECLARED DIVERGENCE (user decision) — A canceled sale does not show "Returned" and "Amount left"

Story D30 says that a sale shows the amount already returned, and spec §3.7 says that its page shows the amount left. For a canceled sale, `src/app/org/[orgId]/sales/[number]/page.tsx:24-29` leaves both lines out. The report describes this correctly.

No information is lost: a canceled sale cannot have a return that counts, so "Returned" would always be zero, and "Amount left" would suggest that something can still be returned. It is still a visible difference from an approved decision, so the user decides:

- accept it, and record it in spec §2.4; or
- show both lines for canceled sales too.

### Notes (non-blocking)

- **Other declared divergences:** accepted. (1) is recorded in spec §2.4 and changes no behavior. (2) is an internal message; users see the text of the spec. (4) fills in labels that the spec left open. (5) only adds tests and fixed ids to fixtures.
- **Confirmation before the page finishes loading:** the question comes from JavaScript in the browser. By reading the code, a "Cancel" button pressed before the page is interactive could submit without asking. This was not reproduced, and the spec chose the browser's own `confirm`.
- **`?returnsPage=2` in November is empty**, as declared, because the seed has 35 returns in total. The link between pages of returns was only tested from an empty page 2 back to page 1.
- **Test server:** a server that this validation did not start was using port 3000 and stopped during the first browser run, for an unknown reason. That run was discarded and repeated on a server started here, after a database reset. The invitation checks were repeated on port 3000, because invitation links use `SITE_URL`.
- **Not verified:** screen readers, browsers other than Chrome, the sign-up email, and any remote database.
- **Outside this story, as instructed:** commit `a1045f2` (CI and `SECURITY.md`), the S2 story and `docs/specs/README.md`.

## Round 2 — 2026-12-26

**Verdict:** APPROVED. No open findings.
lint ok · typecheck ok · tests 251/251 (19 files) · test:db not run: no code changed since round 1, where it was 384/384 (`npm run lint`, `npm run typecheck`, `npm test`, all with exit code 0)

### What changed since round 1

- **Code:** nothing. By modification time, the latest code file is `src/types/database.ts` (21:13:52), and round 1 was written at 21:27:02. `HEAD` is still `a1045f2`, and nothing is staged. The only later files are the spec and the story (both 21:30:19), and `next-env.d.ts`, which git ignores and the typecheck of this round regenerates.
- **Documents:** the spec and the story now record the decision on V1. Both are untracked, so there is no diff to compare with. The spec was read up to §2.4, plus every line that mentions returned or left amounts; the story was read from its acceptance criteria to the end, plus D30. Nothing there contradicts the decision.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| Sale page fields (story D30, spec §2.4 and §3.7) | OK | `src/app/org/[orgId]/sales/[number]/page.tsx:24-29` leaves both lines out only when the sale is canceled |
| All other items | OK, carried over from round 1 | The code is the same; see the round 1 table |

The database tests, `db reset`, the comparison of generated types, the build and the browser checks were not repeated. Their results are those of round 1.

### Status of previous findings

- **V1 — RESOLVED by the user's decision, with no code change.** The user was asked and answered "tanto faz por hora, vamos arrumar o designer dpois". Spec §2.4 (line 68) and story D30 (line 92) say that it is accepted for now, with the date, and the spec adds that the design will be reviewed later. This matches the answer. The reason given in the spec is also right: a canceled sale cannot have a return that counts.

### Findings

None.

### Notes (non-blocking)

- The design review is a follow-up without a story or task yet.
- The manual test (spec §5.7) is still open, and it is the user's. The acceptance criteria in the story are still unmarked.
- CI has not run on this work.
- The other notes of round 1 still apply.
