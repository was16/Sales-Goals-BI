# Spec critique — Sales, returns and seller permissions (S3a)

## Round 1 — 2026-12-26 — spec rev. 1

**Verdict:** BLOCKED (weighted average 3.9) · **Conformance with the story:** CONFORMANT

The rules, locks, policies and rollback are sound, and every decision of the story is covered. One HIGH finding blocks approval: the primary key and foreign keys of `seller_permissions` make PostgREST refuse the query that loads the user's organizations, which every organization page needs (C1). The fix is small. Two MEDIUM findings concern access checks in the sales services (C2) and a sale recorded without visible confirmation (C3).

The SQL was checked by reading it; nothing was run against the database. PostgREST was checked in the source of the installed version (v16.8), and React and Next.js in `node_modules`.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every requirement is covered and none is invented; C3 weakens AC1 |
| Completeness | 25% | 4 | All sections present; some tests are missing (C4, C5, C6) |
| Consistency | 20% | 5 | Sections, codes, functions and AC numbers agree |
| Feasibility | 15% | 2 | As written, the app stops loading organizations (C1) |
| Alignment | 15% | 4 | Follows S2, except for the check in the sales services (C2) |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D7, D9, D16, AC1, AC2 | FR-1 | 5.1, 5.5, 5.7 | Gaps: C3, C5 |
| D18, D31, AC3 | FR-2, NFR-2 | 5.1, 5.6 | OK |
| D27, AC4 | FR-3 | 5.1, 5.5 | OK, see C6 |
| D2, D3, D26, AC5 | FR-4, FR-18 | 5.1, 5.5, 5.7 | OK |
| D4, D5, AC6, AC7 | FR-5, FR-16, NFR-2 | 5.1, 5.5, 5.6, 5.7 | Test gap: C4 |
| D6, D26, AC8 | FR-6, FR-18 | 5.1, 5.5, 5.7 | OK |
| D8, AC9 | FR-7 | 5.1 | OK |
| D11, D14, D16, AC10 | FR-8 | 5.1, 5.5, 5.7 | OK |
| D10, D17, AC11 | FR-9 | 5.1, 5.7 | OK |
| D11 to D14, AC12 | FR-10 | 5.2, 5.5, 5.7 | OK |
| D15, AC13 | FR-11 | 5.2 | OK |
| D21, D22, AC14 | FR-12 | 5.2, 5.5, 5.7 | OK, see C7 |
| D23, AC15 | FR-13 | 5.5, 5.7 | Test gap: C5 |
| D13, D19, AC16 | FR-14 | 5.1, 5.2 | OK |
| D20, AC17 | FR-15, NFR-2 | 5.4, 5.6, 5.7 | OK |
| AC18 | NFR-1 | 5.3 | OK, see C2 for the page behavior |
| D24, D25, D30, AC19 | FR-16, NFR-3 | 5.1, 5.5, 5.7 | OK |
| AC20 | FR-19 | 5.6 | OK |
| AC21 | NFR-4 | 5.7 | OK |
| AC22 | all | 5.6 | OK |
| D29, D30, AC23 | FR-17 | 5.1, 5.5, 5.7 | OK |
| D1, D12, D28 | §1.2, FR-10, §3.9 | — | OK (scope decisions) |

No phantom requirement was found. AC numbers match the story.

### Check against the code

- **Policies:** no recursion. `can`, `is_self` and `has_role` are `security definer`, so reading `memberships` inside them does not trigger its policy, as in S1 (`20261224120000_accounts_and_organizations.sql:51-52`). The `sale_returns` policy reads `sales`, whose policy does not read `sale_returns`.
- **Grants:** policies run `can` and `is_self` as the caller, so their grant to `authenticated` is needed. The `private` schema is not exposed (`supabase/config.jsonc:15`). `sale_count` stays unreadable, because `organizations` has column grants (`20261226120000_goals_and_settings.sql:342-343`).
- **Locks:** the permission check and `for no key update` follow `private.lock_organization` (`:81-90`). Each later statement of the function sees what the previous transaction committed, so numbers, amounts left and the currency check are safe.
- **Trigger:** runs after the membership exists, so the foreign key holds, and also covers `accept_invitation`, the seed and the fixtures.
- **Rollback order:** correct. Policies go before `can` and `is_self`, `writable_sale` before the type of `sales`, the trigger before its function, and the enum last. `create or replace` keeps the grants of `set_currency`.
- **Embeds in §3.5:** `sales` → `memberships`, `sales` → `sale_returns` and `sale_returns` → `sales` → `memberships` each have one relationship, through the composite keys. `memberships` → `seller_permissions` also works. `memberships` → `organizations` does not (C1).
- **React 19.3.1:** the claims in §3.7 are right. A form action asks for a form reset (`react-dom-client.development.js:9326-9345`). A controlled checkbox gets `defaultChecked` only when created (`:1914-1920`), so a reset would undo the choices. Calling the action in a transition from `onSubmit` avoids the reset, and `useFormStatus` still reports `pending` (`:20760-20777`), so `SubmitButton` works. Preventing the submit when `confirm` is refused also stops the form action (`:20760`).
- **Next.js 16.5.3:** revalidating `/org/[orgId]/sales` as a layout works without a `layout.tsx` there, because layout tags come from the path (`next/dist/server/lib/implicit-tags.js`).
- **Existing pgTAP tests:** the total of 203 is right (58 + 35 + 23 + 36 + 51). "Seller reads every goal" (`goals.test.sql:158`) passes because of the default permissions.
- **Existing Vitest tests:** §5.5 lists the service tests that must change, but not the amount tests (C6).

### Findings

#### C1 — HIGH (Feasibility, the approach works) — correction — `seller_permissions` makes the existing organizations query ambiguous

- **Evidence:** in §3.1, `seller_permissions` has a foreign key to `organizations` and another to `memberships`, and the columns of both are in its primary key. PostgREST treats such a table as a many-to-many link between the two (`addM2MRels` in `src/library/PostgREST/SchemaCache.hs`, v16.8, the version of the local container). `memberships` and `organizations` then have two relationships: the existing foreign key and this link. `listMyOrganizations` embeds `organizations(id, name, currency)` from `memberships` without a hint (`src/server/organizations/service.ts:22-25`). `findRel` in `Plan.hs` returns `AmbiguousRelBetween` for that: status 300, code `PGRST201`.
- **Why it matters:** `requireOrganization`, the organization layout and `src/app/page.tsx` all use this query, so every organization page fails after the migration. pgTAP does not go through PostgREST and Vitest mocks the client, so the automated tests would not show it.
- **Fix:** remove the foreign key from `seller_permissions.organization_id` to `organizations`. The composite key to `memberships` already guarantees the organization and cascades. Say why in a comment. An alternative is the hint `organizations!memberships_organization_id_fkey(…)`, but every future embed would need it too. Either way, add a check of this query against the local API to §5.6, or make signing in the first step after the migration.

#### C2 — MEDIUM (Alignment, code patterns) — correction — The sales write services do not check the session or the membership

- **Evidence:** §3.5 says that `recordSale`, `cancelSale`, `returnSale` and `cancelReturn` "call their functions and return `{ error? }`". In S2 every write service calls `requireManager` first (`src/server/goals/service.ts:72`, `:89`; `src/server/organizations/service.ts:100`, `:113`), and §3.6 does the same for permissions. `getSale` does not state its check either.
- **Why it matters:** the database still refuses, so no data leaks. But a non-member would read "You no longer have permission to do this." instead of getting the 404 page (story §2, "Roles affected"), and a signed-out user would get an unexpected error instead of the sign-in page.
- **Fix:** state that all sales services call `requireOrganization` first. Permissions can stay with the database, so that 42501 keeps its readable message. Add this to `tests/server/sales/service.test.ts`.

#### C3 — MEDIUM (Accuracy, requirement covered) — correction — A sale recorded from another month or page gives no sign that it was saved

- **Evidence:** §3.7 shows the form in every month. Success returns `{}`, as in `goalFormAction`, and React clears the form. On an earlier month, or on `?page=2`, the new sale is not in the list and the total does not change. `record_sale` returns the number, but §3.5 does not use it.
- **Why it matters:** AC1 says that the sale appears in the list. Someone who sees nothing happen may record it again. By default sellers cannot cancel (D15), and the next day nobody can.
- **Fix:** after recording, show a `role="status"` message with a link, such as "Sale #1042 recorded", using the returned number. Or redirect to the current month, first page. Add it to §5.5 and to step 7 of §5.7.

#### C4 — LOW (Completeness, tests) — correction — No test covers a first return above the whole sale

- **Evidence:** §5.1 tests "partial, then the rest → allowed; one cent more → SG013", always with an earlier return. In SQL, `sum()` over no rows is null, and `amount > sale.amount - null` is null, so a check without `coalesce` would let a first return of any amount through. `sales_total` has the same trap in a month with sales and no returns.
- **Fix:** mention `coalesce(sum(…), 0)` in §3.1. Add to §5.1: a first return one cent above the sale → SG013, and the total of a month with sales only and with returns only.

#### C5 — LOW (Completeness, tests) — correction — Parts of AC2 and AC15 have no test

- **Evidence:** §4 sends AC15 to 5.5 and 5.7. `tests/server/actions.test.ts` can cover creating an organization and accepting an invitation, and step 1 of §5.7 covers signing in. Nothing covers switching organizations (`organization-switcher.tsx:19`) or the link of a used invitation (`invite/[token]/page.tsx:24`). Nothing covers the page of an organization without sellers (AC2) either.
- **Fix:** add one manual step: create an organization, see the message without sellers, switch organizations, and open a used invitation.

#### C6 — LOW (Completeness, files) — correction — Moving `amountSchema` breaks a test file that is not listed

- **Evidence:** `tests/server/goals/schema.test.ts:2` imports `amountSchema` from `@/server/goals/schema`. §3.3 moves it to `src/server/amount.ts`, and §5.5 does not mention this file.
- **Fix:** list `tests/server/amount.test.ts` with the tests that move there, and the changed goals test.

#### C7 — LOW (Accuracy) — correction — Links in the header stay until the page is reloaded

- **Evidence:** §3.7 passes the permission flags from `layout.tsx` to the navigation. Next.js does not render a shared layout again when the user moves between its pages. After a manager removes a permission, a seller with the app open keeps the link, which leads to a 404, until a reload.
- **Why it matters:** access is right at once, so AC12 holds. But step 5 of §5.7 ("`seller2` now has only Sales in the header") would seem to fail without a reload.
- **Fix:** record this in §6 and add "after reloading" to step 5.

### Security

- Tenant isolation holds: `organization_id`, RLS and grants are in the same migration, `anon` has no access, and foreign keys to tenant rows are composite. Removing the key in C1 does not change that.
- All `security definer` functions have an empty `search_path` and explicit grants. No service role key, secret or new dependency.
- Someone else's sale and an unknown one give the same error, in SQL (`SG008`) and on the page.
- Every action validates its input with Zod. `security invoker` in `sales_total` keeps a seller's total limited to their own rows.
- The rollback stays in the spec, not in `supabase/migrations/`.

### What is good

- One function, `private.can`, decides permissions for policies and writes, so the two cannot disagree.
- Storing the local day makes the time zone rule simple and testable on both sides of midnight.
- The total is added up in Postgres, and asking for 51 rows avoids a second count.
- The test plan covers what pgTAP cannot: two sessions at the same time, with the output in the delivery report.

## Round 2 — 2026-12-26 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.8) · **Conformance with the story:** CONFORMANT

All seven findings of round 1 are resolved, and the corrections created no new problem. Two LOW findings remain, both about verification: the permissions of sellers who already exist when the migration runs (C8), and the page links of the lists (C9). Neither changes the design.

As in round 1, the SQL was checked by reading it; nothing was run against the database.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every requirement is covered and none is invented |
| Completeness | 25% | 4 | All sections present; two behaviors are not verified (C8, C9) |
| Consistency | 20% | 5 | Tables, functions, rollback, codes and AC numbers agree after the corrections |
| Feasibility | 15% | 5 | The ambiguous relationship is gone, and real API queries are part of the checks |
| Alignment | 15% | 5 | The sales services now check the session and membership, as in S2 |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D7, D9, D16, AC1, AC2 | FR-1 | 5.1, 5.5, 5.7 | OK |
| D18, D31, AC3 | FR-2, NFR-2 | 5.1, 5.6 | OK |
| D27, AC4 | FR-3 | 5.1, 5.5 | OK |
| D2, D3, D26, AC5 | FR-4, FR-18 | 5.1, 5.5, 5.7 | OK |
| D4, D5, AC6, AC7 | FR-5, FR-16, NFR-2 | 5.1, 5.5, 5.6, 5.7 | OK |
| D6, D26, AC8 | FR-6, FR-18 | 5.1, 5.5, 5.7 | OK |
| D8, AC9 | FR-7 | 5.1 | OK |
| D11, D14, D16, AC10 | FR-8 | 5.1, 5.5, 5.7 | OK |
| D10, D17, AC11 | FR-9 | 5.1, 5.6, 5.7 | OK |
| D11 to D14, AC12 | FR-10 | 5.2, 5.5, 5.7 | OK |
| D15, AC13 | FR-11 | 5.2 | New sellers OK; existing sellers: C8 |
| D21, D22, AC14 | FR-12 | 5.2, 5.5, 5.7 | OK |
| D23, AC15 | FR-13 | 5.5, 5.7 | OK |
| D13, D19, AC16 | FR-14 | 5.1, 5.2 | OK |
| D20, AC17 | FR-15, NFR-2 | 5.4, 5.6, 5.7 | OK |
| AC18 | NFR-1 | 5.3 | OK |
| D24, D25, D30, AC19 | FR-16, NFR-3 | 5.1, 5.5, 5.7 | OK, except the page links: C9 |
| AC20 | FR-19 | 5.6 | OK |
| AC21 | NFR-4 | 5.7 | OK |
| AC22 | all | 5.6 | OK |
| D29, D30, AC23 | FR-17 | 5.1, 5.5, 5.7 | OK |
| D1, D12, D28 | §1.2, FR-10, §3.9 | — | OK (scope decisions) |

No phantom requirement was found. The message after recording (C3) supports AC1 and is not an extension.

### Check against the code

- **Removed foreign key:** `seller_permissions` still belongs to a tenant through the composite key to `memberships (organization_id, id)` (`20261224120000_accounts_and_organizations.sql:28-29`). Deleting an organization still removes the rows, because `memberships` cascades (`:21`) and so does this key. The rollback does not depend on the removed key.
- **Other new tables:** the primary keys of `sales` and `sale_returns` are only `id`, so they do not create the kind of link that caused C1.
- **Session checks:** `requireOrganization` calls `listMyOrganizations`, which calls `requireUser` (`src/server/organizations/service.ts:19-20`, `:35-39`). The sales services therefore send signed-out visitors to sign in and give non-members the 404 page.
- **Message after recording:** `FormState` has no `success` field today (`src/lib/form-state.ts:2-9`), and §3.9 lists that file as changed. The field is optional, so the existing forms are not affected.
- **Moved amount rules:** `AMOUNT_MESSAGE` is also used by `src/server/goals/service.ts:11`, a file that §3.9 already lists. The `goalFormSchema` tests stay in `tests/server/goals/schema.test.ts`.
- **Existing pgTAP tests:** sellers in the fixtures get the defaults from the trigger, so "seller reads every goal" (`goals.test.sql:158`) keeps passing. The tests that read `memberships` do so as an owner, as an outsider or for the caller's own row (`tenant_isolation.test.sql:46`, `:91`; `invitations.test.sql:70`, `:76`; `organizations.test.sql:26`), and the new policy still allows all of them.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 (HIGH) | RESOLVED | §3.1: only the key to `memberships` remains, with a comment that says why; §5.6 runs the three queries against the real API |
| C2 (MEDIUM) | RESOLVED | §3.5: every service function calls `requireOrganization` first; §5.5 tests the 404 in each one |
| C3 (MEDIUM) | RESOLVED | §3.5: "Sale #1042 recorded." with `role="status"`; §5.5 and step 1 of §5.7 |
| C4 (LOW) | RESOLVED | §3.1: `coalesce` in `return_sale` and `sales_total`; §5.1 tests a first return above the sale and months with only sales, only returns or neither |
| C5 (LOW) | RESOLVED | §5.7, steps 10 and 11 |
| C6 (LOW) | RESOLVED | §5.5: `tests/server/amount.test.ts` and the changed goals test |
| C7 (LOW) | RESOLVED | §6 records the behavior; step 5 of §5.7 says "after reloading" |

### Findings

#### C8 — LOW (Completeness, tests) — correction — Nothing checks the defaults of sellers who already exist

- **Evidence:** §3.1 inserts the defaults for existing sellers. §5.2 only tests sellers created after the migration. In `npx supabase db reset` (§5.6), migrations run before the seed, so that insert always finds an empty table.
- **Why it matters:** AC13 covers existing sellers. On a remote database, a mistake there would take Goals, Members and recording away from all of them, and every check would still be green.
- **Fix:** in §5.6, before the first reset, apply the migration to the local database that already has the S2 seed (`npx supabase migration up`). Then confirm that each seller has exactly the three defaults, and that owners and managers have none.

#### C9 — LOW (Completeness, tests) — correction — No step uses the "Newer" and "Older" links

- **Evidence:** §3.7 (item 6) says that these links keep the month and the page of the other list. §5.5 only tests that `getSales` knows whether there is a next page, and no step of §5.7 opens page 2.
- **Fix:** add to step 7 of §5.7: in November, which should have more than 50 sales in the seed, the manager opens the next page of sales and comes back; the month stays the same. To check that the returns page is kept as well, open the address with `?returnsPage=2`.

### Security

- Tenant isolation is unchanged by the corrections: each new table has `organization_id`, RLS and explicit grants in the same migration, `anon` has no access, and every key to a tenant row is composite.
- The services check the session and membership, and the database checks the permission again. A 42501 error keeps its readable message.
- All `security definer` functions have an empty `search_path` and explicit grants. There is no service role key, secret or new dependency, and the rollback stays in the spec.

### What is good

- The comment on `seller_permissions` explains a decision that someone could otherwise "fix" by adding the key back.
- Checking the queries against the real API closes the gap between pgTAP and the mocked tests.
- The message after recording uses the number the database returned, so it is right in any month or page.
