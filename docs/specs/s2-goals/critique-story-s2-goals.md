# Critique — Monthly goals (S2)

## Round 1 — 2026-12-26 — story rev. 1

**Verdict:** NO-GO — score 9/10

The story covers the request and all eleven user answers, and every `file:line` it cites is correct. Two MEDIUM findings block it. D12 narrows the user's answer on the currency lock without asking (C1). The default time zone, UTC, is missing from the time zone list Node.js returns (C2). The LOW findings are small wording or coverage fixes.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | yes | AC5 needs a controllable clock (C5) |
| 4 | Scope IN and OUT | yes | §5 and §6 |
| 5 | Dependencies mapped | yes | S1 commit `c08497b` is on `origin/main` |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | no | Misses the concurrent currency change (C4) and the effect of a time zone change on S3 and S4 (C3) |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | Except D12 (C1) |

### Findings

#### C1 — MEDIUM — user decision — D12 unlocks the currency after the user said it stays locked

- **Evidence:** the user's answer was "Only before the first goal; after that it is locked". D8 rewrites it as "while the organization has no goals". D12 then adds that "removing every goal unlocks the currency again", as a technical proposal. The two rules differ when someone creates a goal by mistake and removes it.
- **Why it matters:** this is visible behavior and a business choice, so it should not be a technical proposal. Under D12, `audit_log` can also hold amounts in two currencies for one organization.
- **Question for the user:** if all goals are removed, can the currency change again?
  - **A.** Yes, it unlocks when no goal exists (current D12). A mistaken first goal can be undone. Goals from past months cannot be removed (D2), so the lock becomes permanent once a month with a goal closes.
  - **B.** No, the first goal locks it forever. This is the literal answer, but a wrong currency can then only be fixed by creating another organization.
- **Then:** align D8, D12 and AC11 with the answer.

#### C2 — MEDIUM — correction — UTC is not in the Node.js time zone list

- **Evidence:** D19 gives existing organizations UTC. On the local Node.js 24.13.1, `Intl.supportedValuesOf("timeZone")` returns 418 zones and `includes("UTC")` is `false`, although `Intl.DateTimeFormat` accepts UTC. R3 covers only a zone that the database refuses, not a stored zone that the app's list lacks.
- **Why it matters:** if the spec builds the field from that list, Settings cannot show the stored value of an existing organization. A native select would show another zone, and saving only the currency would change the time zone without the user noticing. A Zod check against the same list would reject UTC.
- **Fix:** state in D19 or R3 that UTC is always offered and accepted, and that Settings always shows the stored zone. Add this to AC10 or AC11 so that it gets a test.

#### C3 — LOW — correction — D13 and R2 understate what a time zone change does

- **Evidence:** D13 says the change "changes no stored value", and R2 mentions only opening or closing a month for editing. §1 says S3 and S4 use the same setting, and brief §5 stores sales as an instant (`occurred_at`).
- **Why it matters:** once sales exist, a time zone change moves sales near midnight on a month boundary into another month, including closed ones.
- **Fix:** add this effect to R2 and leave the rule to S3. S2 has no sales, so its behavior does not change.

#### C4 — LOW — correction — The currency lock can be broken by two simultaneous requests

- **Evidence:** AC11 allows a currency change "only while there are no goals". No decision or risk covers one manager saving the first goal while another changes the currency. Each transaction can miss the other's uncommitted change.
- **Why it matters:** the result is the silent change of meaning that D8 exists to prevent.
- **Fix:** add a risk or a line in D14: both functions lock the organization row before checking.

#### C5 — LOW — correction — Some API rules are missing from the ACs

- **AC9** does not say "through the API", unlike AC5 and AC8. The functions in D14 are callable directly, and a Postgres `numeric` with two decimals rounds 10.005 instead of refusing it. State that the database also refuses it.
- **AC12** covers only members of another organization. Add `anon`, which `tenant_isolation.test.sql:64-72` checks for every existing table. Also require the same error for a non-member and for an organization that does not exist, as `requireOrganization` does on pages (`service.ts:22-30`).
- **AC5** depends on the current time. State that the month calculation can be tested at a fixed instant, or the time zone boundary will have no reliable test.

#### C6 — LOW — correction — The list of affected places is incomplete

- **Direct inserts in tests:** `organizations.test.sql:17`, `tenant_isolation.test.sql:16` and `invitations.test.sql:18` insert organizations with only `id` and `name`. They fail if the new columns are required without a default. The story lists only the `create_organization` calls and never mentions `invitations.test.sql`.
- **Column default:** D19 does not say whether USD and UTC remain as column defaults or only fill existing rows. Choose one. Without a default, a forgotten value fails instead of silently becoming USD.
- **Old function:** in Postgres, creating `create_organization` with new parameters adds an overload. The migration must drop the two-argument version, or it stays callable (AC10).
- **Organization switcher:** `organization-switcher.tsx:19` always opens `/members`. Decide whether switching from Goals or Settings stays on the same page.
- **README:** line 68 says "Two operations are SQL functions". D14 makes that false, but the documentation task mentions only README features.

#### C7 — LOW — correction — Two visible behaviors have no decision

- **Settings for sellers:** the roles table lets sellers see settings read-only, and AC14 links every member to Settings. D3 covers only goals, and no AC describes the seller's view. Add a technical proposal and extend AC11.
- **Amount format:** D17 sets limits but not how amounts are typed or displayed. With BRL and EUR available, a user may type `50.000,00` or `50,00`. State which separators are accepted and which locale is used for display.

### What is good

- User decisions and technical proposals are clearly separated in the Source column, and each has a reason.
- The change and its audit entry are atomic (D14, AC4), which satisfies the brief's acceptance rule even for direct API calls.
- AC2 covers the company goal, where a plain unique constraint would accept duplicates because `seller_id` is null.
- S1's composite key is reused, so a goal cannot point to a seller in another organization.
- Rollback SQL, generated types, the isolation test and the seed are all in the tasks.


## Round 2 — 2026-12-26 — story rev. 2

**Verdict:** GO — score 10/10

All seven findings from round 1 are resolved, and the corrections match the code. The twelve user answers are all in §3, with the right source. Two new LOW findings remain. Neither blocks the spec, but both are cheap to fix before it is written.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | yes | AC5 now asks for fixed instants |
| 4 | Scope IN and OUT | yes | §5 and §6 |
| 5 | Dependencies mapped | yes | §6.1 |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | yes | R2 and D14 cover the two gaps from round 1 |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | The brief's data model and out-of-scope notes are updated in the documentation task |

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | The user chose option A. D12 now has "user" as its source and states the limit for past months. D8, D12 and AC11 agree. |
| C2 | RESOLVED | D21 always offers and accepts UTC and always shows the stored zone. AC10 tests UTC, and AC11 requires that saving one setting never changes the other. |
| C3 | RESOLVED | R2 says that a time zone change would move sales into another month, even a closed one, and leaves the rule to S3. D13 points to it. |
| C4 | RESOLVED | D14: each function locks the organization row before it checks anything. |
| C5 | RESOLVED | AC5 (fixed instants, zone other than UTC), AC9 (the database refuses and does not round), AC12 (signed-out visitors, same error for a missing organization). |
| C6 | RESOLVED | §2 lists the three test files at the correct lines, the switcher and `README.md:68`. D19 keeps no default, and the migration task drops the two-argument function. |
| C7 | RESOLVED | D22 and AC11 cover the seller's view of Settings. D23 and AC9 cover the amount format. `Intl.NumberFormat("en-US")` does produce `R$50,000.00`, as D23 says. |

### Findings

#### C8 — LOW — correction — The creation form may choose a currency without the user noticing

- **Evidence:** AC10 says that creating an organization "requires" a currency and a time zone, but no decision says what the two fields show at first. The project's select is a native one (`organization-switcher.tsx:4`), which selects its first option when nothing else is set.
- **Why it matters:** someone who skips the field would get the first currency in the list. D19 avoids exactly this in the database ("instead of silently becoming USD"), and the currency locks at the first goal (D8).
- **Fix:** add a technical proposal for the initial state of both fields, such as an empty "Choose a currency" option. If the time zone is suggested from the browser, say so. Extend AC10 to match.

#### C9 — LOW — correction — Three decisions have no acceptance criterion

- **D10:** owners and managers can read `audit_log` through the API, but AC13 tests only that sellers cannot. If the migration forgot the read grant, every AC would still pass.
- **D20:** the page opens on the organization's current month and can move to any other month. No AC mentions either behavior.
- **D23:** AC9 covers the refused comma, but no AC covers the display format. AC1 says only "in the organization's currency".
- **Fix:** add the positive read to AC13, the opening month and navigation to AC5 or a new AC, and the display format to AC1.

### What is good

- The corrections added no business rule without a source. New choices (D21 to D24) are marked as technical proposals.
- AC9 forbids silent rounding, which a plain `numeric` column with two decimals would do.
- The affected-places list now includes the direct inserts that would have broken three existing test files.
- Risks that belong to later stories (sales near midnight, demo months going stale) are recorded without expanding S2.
