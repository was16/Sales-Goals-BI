# Spec critique — Monthly goals (S2)

## Round 1 — 2026-12-26 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** NOT CONFORMANT

The database design is sound, and no HIGH finding was found. Two MEDIUM findings in the goals page block approval: people who can edit goals never see the saved amount in the format AC1 requires (C1), and an amount typed for one month stays in the field after moving to another month (C2). The other six findings are LOW.

The SQL was checked by reading it, not by running it: Docker was off limits in this round. The Zod, `Intl` and React/Next.js points were checked against the installed packages.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every D and AC is mapped, but the page design misses part of AC1 (C1) |
| Completeness | 25% | 4 | All sections, files and risks are present; some test gaps (C7) |
| Consistency | 20% | 4 | References are correct; §3.5 contradicts §5.6 (C1), and one SQL statement is wrong (C4) |
| Feasibility | 15% | 4 | SQL and schemas work as designed; form state between months does not (C2) |
| Alignment | 15% | 5 | Follows S1 patterns, `CLAUDE.md` and the brief |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, AC7 | FR-10 | 5.4, 5.6 | OK |
| D2, D6, AC5 | FR-4 | 5.1, 5.4, 5.6 | OK |
| D3, AC8 | FR-9 | 5.1, 5.4, 5.6 | OK |
| D4, AC6 | FR-5 | 5.1 | OK |
| D5, D23, AC1 | FR-1, FR-14 | 5.1, 5.4, 5.6 | **Gap in the page design (C1)** |
| D7, D8, D12, D13, D22, AC11 | FR-7, FR-13, NFR-2 | 5.2, 5.5, 5.6 | OK, see C6 |
| D9, D15, AC3 | FR-2, FR-7 | 5.1, 5.2 | OK |
| D10, D16, AC13 | FR-8 | 5.1, 5.3 | OK |
| D11, D21, D25, AC10 | FR-12 | 5.2, 5.4, 5.5, 5.6 | OK, see C6 and C7 |
| D14, AC4 | FR-7, NFR-2 | 5.1, 5.6 step 9 | Order of the lock differs (C3) |
| D17, AC9 | FR-6 | 5.1, 5.4, 5.5, 5.6 | OK, see C6 |
| D18, AC2 | FR-1, FR-3 | 5.1 | OK |
| D19 | FR-17 | 5.2 | Half tested (C7) |
| D20, AC17 | FR-11 | 5.1, 5.4, 5.6 | OK |
| D24 | none | none | OK: no change; the switcher is not in §3.7 |
| AC12 | NFR-1 | 5.3 | OK |
| AC14 | FR-15, NFR-3 | 5.6 | OK |
| AC15 | FR-16 | 5.6 step 10 | OK, manual |
| AC16 | NFR-4 | all, CI | OK |

No phantom requirement was found. §2.4 correctly says "None". AC numbers match the story.

### Check against the code

| Claim in the spec | Result |
| --- | --- |
| Invitations read only `role` (§1.2) | Correct: `src/server/invitations/service.ts:23-26` |
| `updateSession` covers the new paths (§1.2) | Correct: `src/proxy.ts:9`, `src/server/supabase/session.ts:35` |
| `listMyOrganizations` selects at line 15 | Correct: `src/server/organizations/service.ts:15` |
| Clients can only read `organizations` | Correct: migration lines 184-187 |
| `private` is usable by `authenticated`, needed by the invoker function | Correct: migration line 5 |
| README line 68 describes the SQL functions | Correct |
| Callers and inserts that break are all listed in §3.7 | Correct: the three pgTAP files, `tests/server/actions.test.ts:38-42` and `schema.test.ts` |

**SQL (by reading)**

- **Names:** qualified parameters avoid the PL/pgSQL ambiguity. The reason given for not using `on conflict` is right. In `private.is_time_zone(name)`, `name` is also a column of the view, and an unqualified comparison would always be true. The rule in §3.1 covers it, so it must be followed there too.
- **NaN and infinity:** `numeric(12, 2)` accepts `NaN`, and the check refuses it. `set_goal` refuses infinity as too large. For `date`, `isfinite` refuses infinity.
- **Uniqueness and keys:** `nulls not distinct` limits the company goal. The composite foreign key is skipped when `seller_id` is null, as intended.
- **Lock:** `for no key update` conflicts with itself and not with the `for key share` taken by foreign keys. In read committed, each later statement in the function sees what the other transaction committed, so NFR-2 holds.
- **`current_month`:** as invoker it has the table grant, the schema usage and `execute` on `month_at`. RLS gives null for other organizations.
- **Enum:** a type created in the same transaction can be used as a default. PostgREST casts the text and refuses unknown values.
- **Rollback:** the order respects the dependencies, and it stays out of `supabase/migrations/`.

**App (run or read in `node_modules`)**

- Zod 4.6.7: the schemas in §3.4 give the results listed in §5.4, and `z.enum(CURRENCIES, "…")` uses the message for an empty and a missing value.
- `Intl.NumberFormat("en-US")` gives exactly the three formats of D23.
- React 19.3.1 ignores a changed `defaultValue` on a select, so the `key` in `SelectField` is needed and correct.

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered; Consistency) — correction — Editors never see the saved amount in the required format

- **Evidence:** AC1 says that when an owner or manager saves a goal, "the page shows the saved amount in the organization's currency, in the format of D23". In §3.5, amounts are shown only "when not editable". For an open month, `goal-form.tsx` has "the amount field, Save, and Remove", and D23 makes that field plain text (`50000.00`). §5.6 step 1 signs in as a manager and expects `R$50,000.00`, which this design shows only in the seller total.
- **Why it matters:** the company goal, and each seller goal, would have no currency at all on the screen of the people who set them.
- **Fix:** in §3.5, show the saved amount with `formatMoney` next to each form (or "No goal"). Also state how the field shows a stored number, such as `toFixed(2)`: PostgREST returns 50000, not `50000.00`.

#### C2 — MEDIUM (Feasibility, approach works) — correction — A typed amount carries over to another month

- **Evidence:** the month is a search parameter, and the forms are client components with uncontrolled fields and `useActionState`. Next.js 16.5.3 keeps React state when only search parameters change (`node_modules/next/dist/client/components/layout-router.js:361-365`). React also keeps text the user typed when `defaultValue` changes. The spec gives no `key` for `goal-form.tsx`.
- **Why it matters:** a manager types 60000 for December, does not save, and opens January. The January field still shows 60000, and Save stores it in January. Error messages carry over too.
- **Fix:** give each goal form a `key` made of organization, month and seller. Add a step to §5.6: type without saving, change month, and check that the field shows that month's goal.

#### C3 — LOW (Accuracy) — correction — The role is checked before the lock

- **Evidence:** story D14 says that each function "locks the organization row before it checks anything". In §3.1, `lock_organization` checks `has_role` first.
- **Why it matters:** the spec's order is better, because outsiders cannot take or wait for a lock. Nothing breaks, since no feature changes roles. The texts still disagree.
- **Fix:** keep the spec's order, and align D14: "after checking the role, locks the organization row before it checks anything else".

#### C4 — LOW (Consistency) — correction — A null time zone does not fail on the `not null` column

- **Evidence:** §3.1 says "A null currency or time zone fails on the `not null` columns". `is_time_zone(null)` is false, because `exists` never returns null, so `create_organization` raises `SG007` first.
- **Fix:** say that a null time zone gives `SG007` and a null currency gives `23502`, and expect those codes in §5.2 instead of "error".

#### C5 — LOW (Feasibility) — correction — An old error survives a successful Remove

- **Evidence:** §3.5 uses two `useActionState` hooks. After a refused Save, that hook keeps `errors` and `values`. A successful Remove changes only the other hook, so the field still shows the refused text and its error. This is the path in §5.6 step 3.
- **Fix:** use one state for both actions, for example one action that reads the pressed button, or say how Remove clears the Save state.

#### C6 — LOW (Completeness) — correction — Small form cases are undefined

- **Stored zone missing from Node.js:** Settings shows it (D21), but `timeZoneSchema` accepts only `TIME_ZONES`, so saving it unchanged gives an error. Node.js 24.13.1 lists `Asia/Calcutta` and not `Asia/Kolkata`, so this can happen to a zone set through the API. State the expected behavior.
- **Browser zone missing from the list:** D25 says the field starts empty. §3.5 does not say so. The empty option must not be disabled, or React selects the first enabled one, UTC.
- **Very long amounts:** more than about 308 digits become `Infinity`, and the message is "Invalid input: expected number, received Infinity". AC9 asks for a readable one. Limit the length or set the message on `z.number()`.
- **`currentMonth`:** `current_month` returns `2026-12-01`, while months are `2026-12`. Say that the service cuts it to `YYYY-MM`. Compared as they are, `"2026-12" >= "2026-12-01"` is false, and the current month becomes read-only.

#### C7 — LOW (Completeness, tests) — correction — Test gaps

- **FR-17:** `col_hasnt_default` does not check that existing organizations get USD and UTC. `db reset` migrates an empty database, so nothing exercises this. Add a manual step: apply the migration with `supabase migration up` to a database that has organizations, before the reset.
- **AC10 through the API:** add an unknown currency (`GBP` → `22P02`); only null is tested.
- **`settingsError`:** has no test, while `goalError` does.

#### C8 — LOW (Alignment, security) — correction — Two rules are left implicit

- §3.1 states the empty `search_path` only for the API functions. State it for the `private` helpers too, at least the two `security definer` ones, as S1 does.
- §3.3 does not say that `hasGoals` calls `requireOrganization`, as every other read in the services does. RLS already protects the data.

### Security

- Both new tables have `organization_id`, RLS, a select policy and explicit grants in the same migration. `anon` has no access.
- The goal's seller uses a composite foreign key, so it cannot cross organizations.
- `security definer` functions have `execute` revoked from `public` and `anon`, and `lock_organization` and `write_audit` cannot be called by clients. `search_path`: see C8.
- A seller, a non-member and an unknown organization get the same error, with a test for the last two.
- No service role key, secret or new dependency. Rules stay in `src/server/`, except the atomic writes that story D14 allows.

### What is good

- One SQL function decides the current month for both the page and the writes, so the two cannot disagree.
- `month_at` takes the instant as a parameter, which makes the time zone boundary testable on any date.
- The audit test makes the insert fail and checks that the goal did not change, which proves AC4.
- The seed covers a fixed range up to December 2027 and keeps the existing ids.

## Round 2 — 2026-12-26 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.8) · **Conformance with the story:** CONFORMANT

All eight findings of round 1 are resolved. The corrections brought two new LOW findings, both in the goal form: a long amount with commas gets the wrong message (C9), and the button that Enter presses is not stated (C10). Neither blocks approval.

The schemas in §3.4 were run with the installed Zod 4.6.7. The SQL was checked by reading, because Docker was off limits again.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every D and AC is covered; one message does not follow D23 (C9) |
| Completeness | 25% | 5 | All sections present; the test gaps of round 1 are closed |
| Consistency | 20% | 5 | Story, spec and step references agree |
| Feasibility | 15% | 5 | The single action, the union and the form `key` work with the installed versions |
| Alignment | 15% | 5 | Follows S1 patterns, `CLAUDE.md` and the brief |

### Traceability (story → spec → test)

Only the rows that had a gap in round 1 are listed. The others were OK and did not change.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D5, D23, AC1 | FR-1, FR-14 | 5.1, 5.4, 5.6 step 2 | OK: every form shows the saved amount |
| D14, AC4 | FR-7, NFR-2 | 5.1, 5.6 step 11 | OK: same order in story rev. 4 and §3.1 |
| D17, D23, AC9 | FR-6 | 5.1, 5.4, 5.5, 5.6 steps 3 and 4 | OK, see C9 |
| D11, D21, D25, AC10 | FR-12 | 5.2, 5.4, 5.5, 5.6 step 9 | OK |
| D7, D8, D12, D13, D22, AC11 | FR-7, FR-13, NFR-2 | 5.2, 5.5, 5.6 steps 7, 8, 9 and 11 | OK |
| D19 | FR-17 | 5.2, 5.6 step 1 | OK |

No phantom requirement was found. AC numbers match story rev. 4, whose only change is the wording of D14.

### Check against the code

- **Submit button:** React 19.3.1 builds the data with `new FormData(form, submitter)` (`react-dom-client.development.js:20820,20838`), so the pressed button's `intent` reaches the action. `SubmitButton` passes `name`, `value` and `formNoValidate` through (`src/components/form.tsx:49-52`).
- **`formNoValidate`:** needed, because `TextField` sets `required` (`src/components/form.tsx:28`).
- **Union and `parseForm`:** `parseForm` accepts any Zod type (`src/server/form.ts:8`). In the run, `remove` ignored an invalid amount, an unknown or missing intent was refused, and an invalid amount gave an error only on `amount`.
- **Amounts:** every value listed in §5.4 was accepted or refused as stated, with one of our messages.
- **Time zones:** the installed Node.js has neither `UTC` nor `Asia/Kolkata` in its list, which confirms the reason for leaving validation to the database. The longest name has 30 characters, so the limit of 64 is safe. An unknown zone still gets a readable field error through `SG007`.
- **Manual steps:** the references in §8 (steps 1, 4 and 6) point to the right steps. Step 1 runs before the reset, as FR-17 needs.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.5: saved amount with `formatMoney` or "No goal"; field with `toFixed(2)` |
| C2 | RESOLVED | §3.5: `key` of organization, month and seller; §5.6 step 6 |
| C3 | RESOLVED | Story D14 (rev. 4) now checks the role first, like §3.1 |
| C4 | RESOLVED | §3.1 and §5.2: null time zone gives `SG007`, null currency gives `23502` |
| C5 | RESOLVED | §3.4 and §3.5: one action and one state; §5.6 step 4 |
| C6 | RESOLVED | §1.1, §3.3, §3.4 and §3.5 cover all four cases; the length limit caused C9 |
| C7 | RESOLVED | §5.6 step 1, `GBP` in §5.2, `settingsError` in §5.5 |
| C8 | RESOLVED | §3.1 (`search_path` of the helpers) and §3.3 (`hasGoals`) |

### Findings

#### C9 — LOW (Accuracy) — correction — A long amount with commas gets the wrong message

- **Evidence:** in §3.4, `.max(13)` comes before `.regex()`. `100,000,000.00` has 14 characters and gives two errors, with the maximum first. `FieldError` shows only the first (`src/components/form.tsx:14`), so the user reads "Enter an amount up to 9999999999.99." for an amount below that limit. D23 asks for a message that shows the expected format.
- **Fix:** put `.regex()` before `.max(13)`. In a run with that order, this value gets the format message first, and 400 digits still get only the maximum message. Add `100,000,000.00` to §5.4, checking the first message.

#### C10 — LOW (Completeness) — correction — The button that Enter presses is not stated

- **Evidence:** when the user presses Enter in a field, the browser uses the first submit button in the form. §3.5 lists Save before Remove but does not say that the order matters. If Remove came first in the markup, Enter would remove the goal, and `formNoValidate` would skip validation.
- **Fix:** say in §3.5 that Save comes first in the form so that Enter saves, and add Enter to §5.6 step 3.

### Security

- The corrections open no new access. Both intents go through `requireManager` and then the SQL functions, which check the role again.
- `intent`, month, seller and amount are validated with Zod. The time zone is checked for length by Zod and for validity by the database, on creation and on change.
- `security definer` functions and helpers now all state an empty `search_path`. No secret, service role key or new dependency.

### What is good

- One form state for both buttons is simpler than two and removes the leftover error.
- Time zone validity has a single owner, so Node.js and Postgres cannot disagree about a stored value.
- The manual test checks existing organizations on a real S1 database before the reset.
