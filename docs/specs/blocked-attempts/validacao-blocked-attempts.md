# Validation — blocked-attempts

## Round 1 — 2027-01-02

**Verdict:** REJECTED (one finding, V1, visual)
lint ok · typecheck ok · tests 1519/1519 · test:db 1839/1839 (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`)

Also run: `npm run test:parity` 7/7, `npm run build` ok, generated types equal to `src/types/database.ts` (empty diff). Base: `70f87f5`, everything uncommitted, with the untracked files. Local Supabase only, left freshly reset. "Migration" below is `supabase/migrations/20270106120000_blocked_attempts.sql`.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1, AC1, AC2 functions | OK | Migration:254-833: 28 public ones. The 24 that only moved have the same body, volatility and `security definer` as before (hashes compared); `audit_entries` is the 25th, rewritten as in §3.5. Through Kong: 22 functions as a seller, 403, `x-refusal: 42501` and the right entry; the other 6 in `attempts.test.sql` |
| FR-2, AC1, AC2 tables | OK | Migration:836-947. Catalog: three triggers and three policies on each of the 18 tables. Through Kong: insert, update and delete on all 18, as seller and as owner: 403, right entry, data unchanged |
| R1 each barrier alone | OK | `supabase/tests/attempts.test.sql`, "Each barrier alone" (:293), as seller and as owner |
| FR-3, AC11 hidden rows | OK | 215 pairs through Kong with equal status, headers and body: 16 tables, `return=representation`, `count=exact`, `like` ending in a backslash, wrong type, new values that would fail. Related tables only in the database test and in the claim of the delivery |
| FR-4, AC7 sales of others | OK | `cancel_sale`, `return_sale`, `cancel_return`: same answer as an unknown id, recorded only when it exists. 22 functions: same answer for an unknown organization |
| FR-5, AC8, AC13 recording | OK | Migration:9-32. 12 equal calls at once leave 1 entry; 22 different ones at once leave 10. Failures of the record and of the announcement: `attempts.test.sql`, "Failures" (:630) |
| FR-6, AC4, AC6, AC9 notices | OK | Migration:115-250; `src/server/notices/service.ts:11-48`. Browser: seller's attempt reaches owner and manager without reloading, a manager's only the owner, the TV link both; dismissed stays dismissed |
| FR-7, AC4, AC5, AC10 audit | V1 | Rules OK: a manager does not find their own attempt in the table, the function, the notice or the page, and the owner does. `actor_id` and `owner_channel` cannot be read. `src/server/audit/{schema,service,view}.ts`. The two new options do not fit the filters: V1 |
| FR-8 invitations | OK | Migration:47-81; `src/server/invitations/service.ts:52-80`. Created, revoked and accepted in the browser |
| FR-9, AC14 permission first | OK | `src/server/sales/service.ts:102,327,342,358,376`, four services with unit tests. Recording without the permission in the browser: message, no sale, no entry |
| FR-10 refusal as an error | OK | `src/server/supabase/refusal.ts`, used in `server.ts` and `public.ts` |
| FR-11, AC15 names | OK | `src/lib/visible.ts:36`, Migration:958-995: same ranges; same examples in both tests |
| FR-12 docs | OK | `README.md:121,195`; `docs/PROJECT_BRIEF.md` |
| AC3, AC12 normal use | OK | Browser, as owner, manager, seller and the owner of one organization who sells in another: no entry |
| NFR-1 | OK | Count of the sales of the seed as a seller: 15 ms, estimated cost 513 |
| NFR-2, AC16 | V1 | No sideways scroll at 360, 1024 and 1440 px |
| NFR-3, CON-1, CON-2 | OK | No diff in `package.json`, `src/server/webhooks`, `src/app/api`; `record_webhook_sale` and `tv_by_link` are not in the migration |
| Grants | OK | `anon` executes only `record_webhook_sale` and `tv_by_link`, and has nothing on any table. `PUBLIC` executes nothing. In `private`, `authenticated` executes only `is_member`, `has_role`, `can`, `is_self`, `refuse`, `note_organization`, `note_hidden`, `can_read_entry`, and the API does not reach that schema. Every function has an empty `search_path`. RLS is on in every table |
| Tests §5.2 | OK | Every changed line read. No file lost tests. Signed-out callers still use `throws_ok`. The helper checks status, header and unchanged data |
| Tests §5.3, §5.4 | OK | `attempts.test.sql` (426), `tests/lib/visible.test.ts`, `tests/server/` |
| §5.6 migration and rollback | OK | Applied over a seeded previous version: 644 sales before and after. The rollback script of the delivery gives back an identical catalog (400 lines, no difference) |

### Findings

#### V1 — FAILURE — The new options of the audit filters are cut

NFR-2 asks for 360, 1024 and 1440 px "like S5b and V5", and the browser check of V5 (its §5) includes cut texts. In `/org/<id>/audit?subject=attempts`, the page that the notice opens, measured in the production build:

| Language, width | Room | Cut |
| --- | --- | --- |
| Portuguese, 1024 px | 146 px | "Tentativas bloqueadas" (149), "Alguém de fora da empresa" (183) |
| English, 1024 px | 146 px | "Someone outside the organization" (226) |
| English, 1440 px | 224 px | "Someone outside the organization" (226) |

Every other option of both filters fits at all three widths, so this comes from this story. The delivery reported only "Tentativas bloqueadas" at 1024 px. Origin: `src/app/org/[orgId]/audit/page.tsx:78` (grid of the filters), `:100` (new option), and `attempts` in `src/texts/audit.ts`.

What needs to happen: both new options readable when selected, in both languages, at the three widths, by the layout of the filters or by shorter labels for the options. Changing the sentence of the author in the entries and in the notice is not necessary.

### Declared divergences

All accepted as technical: none changes the scope or what the spec says that a person sees.

1. `SG045` instead of `SG043` for an empty or blank name: follows from the trigger of §3.7. The form shows its own error first.
2. `accept-invitation-form.tsx` unchanged: it already shows `errors.displayName`. Checked in the browser.
3. Unknown function in a sentence with the technical name: meets §3.5.
4. One helper for both checks of §5.2: stricter than two.
5. Headers ignored in the pairs (`connection`, latency of Kong): they do not come from the database.
6. Two more unit test files: necessary, and in the File List.
7. Names of helpers in `private`: internal.
8. Extra tests: confirmed (86, 45, 190).

`src/app/notices/route.ts` and `src/components/attempt-notices.tsx` are outside §3.9, only with a comment, and were declared.

### Notes (non-blocking)

- The parts of §5.5 that the delivery did not run were run here and pass: permissions in Members (owner, manager), webhook tokens, editing and restoring a product, TV settings, the notice of the TV link, and TV mode with a notice on the screen.
- The README lists some calls that leave no record, but not the others of the story ("Known limits"): `GET`, `PUT`, `.single()` on a table, no filter, and an unknown organization.
- Spec §3.8 names the wrong migration for the old policy of `audit_log`: it is the one of 20261226120000. The rollback script of the delivery uses the right one.
- `test:db` now takes about a minute and prints expected warnings.
- Not repeated here: the times with 24,000 more sales, and the 2 themes × 2 languages × 3 widths of the whole app (two screenshots of the delivery were read).

## Round 2 — 2027-01-02

**Verdict:** APPROVED
lint ok · typecheck ok · tests 1519/1519 · test:db 1839/1839 (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`)

Also run: `npm run test:parity` 7/7, `npm run build` ok, generated types equal to `src/types/database.ts` (empty diff). Base: `70f87f5`. Local Supabase only, left freshly reset.

**What changed since round 1:** only `README.md` and `src/app/org/[orgId]/audit/page.tsx` are newer than this file was (10:57:19 against 10:56:35). The migration is from 09:45:12, and the last file in `supabase/` from 10:04:48.

### Conformance (spec → code)

Round 1 still holds for every item that is not here, because its files did not change and all the suites pass again.

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-7, NFR-2, AC16 | OK | `src/app/org/[orgId]/audit/page.tsx:78-79`. V1 below |
| FR-12 docs | OK | `README.md`, "Blocked attempts": has every item of "Known limits" of the story, and calls without a session |
| §3.1 recording, FR-5 | OK | Migration:9-41, read again. The lock comes before the count, and every failure stays inside the function |
| §3.2 functions, FR-1, FR-4 | OK | Migration:367-833, read again. The five that read are volatile in `public` and stable in `private`. No function calls a public one that has a private version, so no refusal is caught twice |
| §3.3 tables, FR-2, FR-3 | OK | Migration:840-951, read again, same as the spec. Catalog: 18 of each trigger and each policy, no policy for insert, RLS in 18 of 18 tables |
| §3.4, §3.5 notices and audit | OK | Migration:91-250, 287-362, read again. `attempts`, `dismiss_attempts`, `audit_entries` and the policy use the same `can_read_entry` |
| Grants | OK | `anon` executes only `tv_by_link` and `record_webhook_sale`. In `private`, `authenticated` executes only the 8 of round 1. No function without an empty `search_path`. `actor_id`, `owner_channel`, `attempts_channel` and `token_hash` cannot be selected |
| AC1, AC2, AC7, AC11 through Kong | OK | The script of round 1 again: 410 checks, 0 failures, with 215 pairs of equal answers |

### Status of previous findings

**V1 — FIXED.** Production build, `?subject=attempts&person=outsider`, room / widest option in px:

| Language, period | Filter | 360 | 1024 | 1440 |
| --- | --- | --- | --- | --- |
| English, all time | Subject | 244/115 | 292/115 | 207/115 |
| English, all time | Done by | 244/226 | 292/226 | 257/226 |
| Portuguese, all time | Subject | 244/149 | 292/149 | 207/149 |
| Portuguese, all time | Done by | 244/183 | 292/183 | 257/183 |
| Portuguese, long custom period | Subject | 271/149 | 292/149 | 178/149 |
| Portuguese, long custom period | Done by | 271/183 | 292/183 | 223/183 |

Nothing is cut at 640, 768, 1023, 1100, 1200, 1279 and 1280 px either, and no page scrolls sideways.

### Findings

None.

### Notes (non-blocking)

- **The Period button in Portuguese with long dates** ("28 de set. de 2026 a 30 de dez. de 2026") existed before this story. A build of `70f87f5` gives the same numbers: at 360 px the button is 27 px wider than the form and passes the edge of the card, and at 640 px it overlaps the Search button by 23 px. The cause is in `src/components/period-field.tsx`, which this story does not change.
- **The change to `xl` did not make it worse from 1024 to 1279 px, and improved it.** The button now has 336 to 452 px and needs 315, without overlap. In the base, with the same period, it left the other two filters with 84 px at 1024 and 122 px at 1100, which cut options that already existed ("Todos os assuntos", 124).
- From 1024 to 1279 px the filters now take two lines instead of one.
- The browser flows of round 1 (notices, invitations, permissions, sales) were not repeated, because no file of theirs changed.
