# Spec critique — Products and new sale (V2)

## Round 1 — 2026-12-31 — spec rev. 1

**Verdict:** BLOCKED (weighted average 3.6) · **Conformance with the story:** CONFORMANT

The database design is sound, and the dashboard and TV mode really need no change. What blocks is the form of a new sale: as described, it loses what was typed in two situations, against AC5 (C1, C2). Both have a small correction. Three MEDIUM corrections remain. Nothing needs a decision from the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC is covered; one small button is not in the story (C10) |
| Completeness | 25% | 3 | Existing tests that break are not listed (C3); some codes have no text (C6) |
| Consistency | 20% | 4 | NFR-2 is not met by the limits of a product (C7) |
| Feasibility | 15% | 3 | The SQL works as described; the state of the two forms does not (C1, C2, C4, C5) |
| Alignment | 15% | 4 | Follows the patterns of the code, except the one that already avoids C2 |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D11, D12, D13, D22, AC1 | FR-1, §3.1, §3.4, §3.6 | 5.1, 5.6, 5.9 step 1 | Covered; invalid name or code has no error code (C7) |
| D21, AC2 | FR-2, §3.1, §3.2 | 5.1, 5.2, 5.6, 5.9 step 2 | Covered |
| D21, AC3 | FR-2, policy of `products` | 5.1, 5.2 | Covered |
| D21a | §3.10 (new story in the brief) | – | Covered, left out as decided |
| D2, D3, D20, AC4 | FR-3, §3.6 | 5.9 step 3 | Covered |
| D9, D14, AC5 | FR-3, FR-4 | 5.3, 5.7, 5.9 step 3 | **Partial:** the form can lose what was typed (C1, C2) |
| D4, AC6 | FR-4, §3.6 | 5.3, 5.9 step 2 | Covered |
| AC7 | FR-5 | 5.9 step 8 | Covered |
| D11, D14, AC8 | FR-4, NFR-1, dropped signatures | 5.2, 5.3, 5.7 | Covered |
| D3, D10, AC9 | FR-6, FR-7 | 5.3, 5.7, 5.9 step 3 | Covered |
| D5, D5b, D11, AC10 | FR-8 | 5.3, 5.7, 5.9 step 4 | Covered in the database; the form has gaps (C4, C5) |
| D5a, D5b, AC10a | FR-8, §1.1 | 5.3, 5.5 (TV), 5.9 step 4 | Covered; §4 does not list 5.5 for it |
| D15, AC11 | FR-7, FR-8, `SG032` | 5.3, 5.9 step 5 | Covered |
| AC11a | FR-2, policies of the lines | 5.2 | Covered |
| D6, D7, D8, D13, AC12 | FR-9, §3.7 | 5.4, 5.8 | Covered; see C6 for several unknown codes |
| D17, AC13 | FR-10 | 5.4 | Covered |
| D18, AC14 | FR-11, §3.8 | 5.1, 5.3, 5.8, 5.9 step 7 | Covered |
| D9, D23, AC15 | FR-14, §1.1 | 5.5 | Covered; the tests of TV mode break first (C3) |
| D16, AC15a | FR-13 | 5.1, 5.9 step 8 | Covered |
| AC16 | FR-12 | 5.8, 5.9 step 6 | Covered |
| D19, AC17 | NFR-3, §3.6 | 5.9 | Partial: errors tied to the wrong line (C4) |
| AC18 | – | every command | Not reachable without C3 |

### Check against the code
The new SQL was read, not run: this round had no permission to change the local database. A few read-only queries were made on it (Postgres 17.12).

- **§1.1 holds.** `dashboard` and `tv_numbers` use `having sum(r.amount) = s.amount` over the returns that are not canceled (`20261230120000_working_days.sql:361-365`, `20261231120000_tv_mode.sql:112-116`). Quantities are whole and prices have two decimals, so the values of all the units add up exactly to the sale, over any number of returns. Canceling a return takes its row out of both sums. `canReturn` (`src/server/sales/view.ts:49`) is right too, because every price is above zero.
- **Refund of zero:** possible, because `sale_returns.amount` has the value of the units, which is above zero as its check asks (`20261227120000_sales_and_permissions.sql:33`).
- **Types:** `private.line` does not clash with the geometric type `line`, because it is always written with its schema. An array of a composite type is valid as an argument.
- **Comparing lines:** with the same number of lines, an empty `except all` in one direction means equal lists. `250` and `250.00` count as equal (checked).
- **Deleting an organization:** the new foreign keys without cascade are like the one from `sale_returns` to `sales`. Every new table also has its own cascade from `organizations`, and the checks without cascade run after those. No test covers it with products (C9).
- **PostgREST:** dropping the old signatures leaves one version of each name, so the defaults are not ambiguous. A call with only `token` still works for invalid payloads (`src/server/webhooks/service.ts:59`). The new keys do not make any existing embed ambiguous: `organizations` is only embedded from `memberships` (`src/server/organizations/service.ts:25`).
- **Policies:** the chain from units to returns to sales follows the existing one (`20261227120000_sales_and_permissions.sql:546-552`), and `authenticated` can execute `private.can` (`:523-526`).
- **Rollback:** the order respects the dependencies, and `sale_returns_organization_id_id_key` is the name that Postgres gives. It leaves out the `revoke` (C8).
- **`parseForm`:** every schema of a form today gives paths with one name, also `weekdays` and `repeats` (`src/server/calendar/schema.ts:58,72`), so the other forms keep their errors. The message lists have to be accumulated by name, as `flattenError` does. `payloadErrors` keeps its results for simple names.
- **10 KB:** 50 items with the longest values take about 5.5 KB. Right.
- **Codes:** SG026 is the last one in use, so SG027 to SG038 are free.

### Findings

#### C1 — HIGH (Feasibility, approach works) — correction — After one recorded sale, an error in the next one empties the form
- **Problem:** §3.6 gives the lines `state.success` as their `key`. An error returns a state without `success`. So: record a sale (the key becomes "Sale #1042 recorded."), fill in another, send it with a price like `1,5`. The key goes back to undefined, React mounts the part again, and every line is lost. This breaks AC5 for everyone who records two sales without leaving the page, which is normal use.
- **Evidence:** `recordSaleAction` returns `form.state` or `{ message, values }` for errors, both without `success` (`src/server/sales/actions.ts:23,26`), and `{ success }` only at the end (`:30`).
- **Correction:** use a key that only changes when a sale is recorded, for example a counter that the client increases when the action answers with `success`, as `addedCount` does in `calendar-forms.tsx`. Add to step 3 of 5.9: record a sale, and then send a second one with an error.

#### C2 — HIGH (Feasibility, approach works) — correction — React resets the chosen products after an error
- **Problem:** §3.6 says "The lines are React state, so an error does not lose them". With `<form action={…}>`, React resets the form after every action, also after an error. For a controlled `<select>`, React does not mark the option as the default one, so the reset shows the first option, "Choose a product", while the state and the hidden field still have the old product. With `required`, the browser then asks to choose every product again. Text inputs do not have this problem.
- **Evidence:** in react-dom 19.3.1, a `value` calls `updateOptions(…, false)`, which does not set `defaultSelected` (`node_modules/react-dom/cjs/react-dom-client.development.js:1977-1981,22313`), and the reset is a plain `reset()` (`:16347`). The Next.js copy does the same (`next/dist/compiled/react-dom/cjs/react-dom-client.development.js:22378`). The project already met this: see the comments in `src/components/form.tsx:62-63` and `calendar-forms.tsx`, whose `submitWith` exists for that reason.
- **Correction:** send the form with `submitWith`, moved to a shared file, and pass `pending` to the button, because `useFormStatus` does not work without an action. Add both files to §3.10. Without the reset, the seller also stays chosen after a sale: say whether the key of C1 covers that field too.

#### C3 — MEDIUM (Completeness, files listed) — correction — Existing tests break, and the spec does not list them
- **Problem:** the new foreign keys have no cascade, so deleting a sale or a return of the new seed fails while it has lines. Two files do that, with the seed loaded. Others call the old functions or compare whole answers. §3.10 only says "Tests of §5", and §5 does not name them. AC18 asks for `test:db` and `test:parity` to be green.
- **Evidence:**
  - `tests/db/tv-parity.sql:72,75,158,161` deletes returns and sales of the seed. §5.5 only adds cases to it.
  - `supabase/tests/tv.test.sql:333-334` deletes all the returns and sales, and `:472,474,475,510` call the three functions with the old arguments.
  - `supabase/tests/settings.test.sql:83` calls `record_sale` with an amount.
  - `tests/server/organizations/service.test.ts`, "getSettings", compares the whole answer, which gets `hasProducts`.
- **Correction:** list the four files in §3.10 and §5, and say that the two that delete remove the units and the lines first. Keep the foreign keys without cascade: they protect past sales.

#### C4 — MEDIUM (Feasibility, approach works) — correction — An error can appear on the wrong line
- **Problem:** errors come back by position (`items[1].unitPrice`), but the lines on the screen can have other positions:
  1. The return only sends lines with units. With 0 units on the first line and too many on the second, the error is about `items[0]`, which on the screen is the first line. Or it is about a line without a field, because lines with no units left are not shown.
  2. In a new sale, removing line 1 after an error on line 2 moves the error away from its line.
- **Evidence:** §3.5 (`items[<detail>].…`) and §3.6 ("Only lines with units are sent"; "Remove"). AC17 asks for errors tied to their fields.
- **Correction:** give each line an id in the state, keep the ids in the order in which they were sent, and use that order to find the line of each error.

#### C5 — MEDIUM (Completeness) — correction — The form of a return does not say what happens after it succeeds
- **Problem:** after a partial return, the page loads again with fewer units left, but the form stays mounted and its quantities are state. A person who returned 2 of 3 units sees "2" next to "of 1 left", with the old refund. Sending it again gives `SG033`, or, if there are still enough units, a second return by mistake.
- **Evidence:** `returnSaleAction` returns `{}` (`src/server/sales/actions.ts:51-52`), so the form cannot tell success from the start. Today the only field is not controlled, and starts again from `left` (`sale-forms.tsx:61`).
- **Correction:** say that quantities and refund start again after a return is registered, for example with a key made from the units left of each line, which also covers canceling a return. Add it to step 4 of 5.9.

#### C6 — LOW (Completeness) — correction — Errors without a text or a field
- §3.5 gives texts for `SG030`, `SG031`, `SG033` and `SG034`, but not for `SG027`, `SG028`, `SG029` and `SG032`. It also does not say that the names of the database become the ones of the form (`unit_price` → `unitPrice`, `product_id` → `productId`), nor the field of `SG033` (`quantity`).
- §3.7 does not mention `SG027` and `SG028` in `webhookSaleError`. Zod stops them first, but if the two ever disagree the answer is a 500 instead of a 422.
- The database stops at the first unknown or archived product. A call with two unknown codes gets only one of them. AC12 says "each problem of an item". Return all the positions, or say in the README that the answer names the first one.

#### C7 — LOW (Consistency, contradiction between sections) — correction — Invalid names and codes break NFR-2
- **Problem:** `create_product` and `update_product` have codes for a repeated name or code, but not for an invalid one. The check of the table then refuses it, and its detail is "Failing row contains (…)", with the name, code and price. NFR-2 says that no function answers with the values it received. `productError` would also rethrow it as an unexpected error. It also does not list `SG005`, which `check_amount(price)` raises.
- **Evidence:** the calendar checks the name before inserting, with `SG023` (`20261230120000_working_days.sql:198-200`).
- **Correction:** check both in the functions with a code of their own, tie them and `SG005` to their fields in `productError`, and name the codes in 5.1.

#### C8 — LOW (Security) — correction — The rollback opens the old functions
- **Problem:** §3.1 says to run again "the statements that create and grant". In this database, a new function in `public` is executable by `anon` and `authenticated` by default (checked in `pg_default_acl`). Without the `revoke`, `anon` could call `record_sale` and `return_sale`, and signed-in users `record_webhook_sale`. Each function still checks the access or the token, so nothing is exposed, but the isolation test would fail.
- **Correction:** say "create, revoke and grant" (`20261227120000_sales_and_permissions.sql:507-534`, `20261228120000_sales_webhook.sql:291-306`).

#### C9 — LOW (Completeness, tests; Alignment) — correction — Small gaps
- 5.2: signed-in users cannot execute `read_lines`, `add_sale` and `items_payload`, as the test already checks for other internal functions (`tenant_isolation.test.sql:298-315`). `add_sale` matters most, because it trusts its caller.
- An organization with products, sales with lines and returns with units can be deleted. The test of today has no sales (`tv.test.sql:515-519`).
- `getSellableProducts` does not say which access it checks. The other functions of the service do. It should be `record_sales`.
- The archived product of the demo needs an `archived_at` that moves with the sales (`scripts/generate-seed.ts:277-296`). Otherwise, some weeks later, its sales are from after it was archived.
- §4: AC10a is also verified by 5.5, the only test of the TV with such a sale.

#### C10 — LOW (Accuracy, phantom requirement) — correction — The button "All units" is not in the story
- **Problem:** §3.6 adds it to the form of a return, and §2.4 says "None". It is LOW and not HIGH because it only fills in fields that AC10 already asks for, with no rule or data of its own.
- **Correction:** remove it, or list it in §2.4 and add a clause to AC10.

### Security
- Every new table has `organization_id`, RLS, explicit grants in the same migration, and composite foreign keys. `anon` gets nothing. Clients only read.
- Sellers are blocked on the page (404), in the service and in the three functions, as the permanent rule asks. Notices of attempts are left out by the user's decision (D21a).
- The functions have an empty `search_path`, and the helpers are in `private` without grants. No service role key, no new dependency, no secret.
- Messages, `detail` and `hint` carry only fixed texts, positions and names of fields. C7 is the exception.
- The webhook checks the token before anything else, and looks for the repeated delivery before the products.

### What is good
- Counting returns at the full value of the units, with the fee in its own column, leaves the SQL of the dashboard and of TV mode untouched.
- `add_sale` is the only place that records a sale, so the form and the webhook cannot differ.
- The type of each JSON value is checked before the cast, so a cast error never writes a value to the log.
- The order of the checks in the webhook is explained and listed as a risk, with a test for each case of D17.
- The check that the old signatures are gone is a test, not only an instruction.

## Round 2 — 2026-12-31 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.8) · **Conformance with the story:** CONFORMANT

All ten findings of round 1 are resolved, and the corrections did not break anything else. Four LOW findings remain. They can be settled in the spec or during the implementation, without another round. Nothing needs a decision from the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing is there that the story did not ask for |
| Completeness | 25% | 4 | Every FR has a test. Small gaps in the demo data and in one manual step (C13, C14) |
| Consistency | 20% | 5 | Codes, signatures, rollback and tests agree. One range of lines is one line too long (C12) |
| Feasibility | 15% | 5 | The state of the two forms now follows a pattern that already works in the project |
| Alignment | 15% | 5 | Same layers, access checks and database patterns as the current code |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D11, D12, D13, D22, AC1 | FR-1, §3.1, §3.4, §3.6 | 5.1, 5.6, 5.9 step 1 | Covered |
| D21, AC2 | FR-2, §3.1, §3.2, §3.4 | 5.1, 5.2, 5.6, 5.9 step 2 | Covered |
| D21, AC3 | FR-2, policy of `products` | 5.1, 5.2 | Covered |
| D21a | §3.10 (new story in the brief) | – | Left out, as decided by the user |
| D2, D3, D20, AC4 | FR-3, §3.6 | 5.9 step 3 | Covered |
| D9, D14, AC5 | FR-3, FR-4 | 5.3, 5.7, 5.9 step 3 | Covered |
| D4, AC6 | FR-4, §3.6 | 5.3, 5.9 step 2 | Covered |
| AC7 | FR-5 | 5.9 step 8 | Covered |
| D11, D14, AC8 | FR-4, NFR-1, dropped signatures | 5.2, 5.3, 5.7 | Covered |
| D3, D10, AC9 | FR-6, FR-7 | 5.3, 5.7, 5.9 step 3 | Covered |
| D5, D5b, D11, AC10 | FR-8 | 5.3, 5.7, 5.9 step 4 | Covered |
| D5a, D5b, AC10a | FR-8, §1.1 | 5.3, 5.5, 5.9 step 4 | Covered |
| D15, AC11 | FR-7, FR-8, `SG032` | 5.3, 5.9 step 5 | Covered; see C11 for a return of zero |
| AC11a | FR-2, policies of the lines | 5.2 | Covered |
| D6, D7, D8, D13, AC12 | FR-9, §3.7 | 5.4, 5.8 | Covered |
| D17, AC13 | FR-10 | 5.4 | Covered |
| D18, AC14 | FR-11, §3.8 | 5.1, 5.3, 5.8, 5.9 step 7 | Covered |
| D9, D23, AC15 | FR-14, §1.1, §3.9 | 5.5 | Covered; see C13 |
| D16, AC15a | FR-13 | 5.1, 5.9 step 8 | Covered |
| AC16 | FR-12 | 5.8, 5.9 step 6 | Covered |
| D19, AC17 | NFR-3, §3.6 | 5.9 | Covered |
| AC18 | – | every command | Covered; the tests that break are listed |

### Check against the code
Read only. No test, migration or query was run in this round.

- **Forms.** `submitWith` is at `calendar-forms.tsx:24-34`, and the counter at `:148-154`, as cited. That form already joins both the way §3.6 describes, with the fields in a component with the counter as `key` (`:165`). `SubmitButton` accepts `disabled={pending}` over its own value (`src/components/form.tsx:99-102`).
- **Lines cited for the tests** are right: `tv-parity.sql:72,75,158,161`, `tv.test.sql:333-334,472-475,510,515-519`, `settings.test.sql:83`, `tenant_isolation.test.sql:298-315`. The other place that deletes sales, `tv.test.sql:68-69`, deletes only those of one seller of the test, which have no lines. The calls to `record_sale` with a number in `tenant_isolation.test.sql:120,125,260` also need the new argument; §5.2 already changes that file.
- **Signatures.** The ones in the table of §3.1, the three dropped ones and the rollback agree with each other and with the current migrations. `SG039` and `SG040` are free.
- **Audit.** `audit_entries` filters by the actions that it receives and returns the whole payload (`20270101120000_audit.sql:142,165`), so the new subject needs no change in the database.
- **Field names.** `flattenError` is only used in `form.ts:20`, and `payloadErrors` keeps the first part of the path (`webhooks/schema.ts:47`), so these are the two places to change.
- **Repeated deliveries.** The comparison uses the code kept in the line, so it does not depend on the product of today.

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.6: the `key` is a counter that only goes up after a recorded sale. 5.9 step 3 tries an error right after one |
| C2 | RESOLVED | §3.6: `submitWith` and `pending`. Both files are in §3.10. The seller is inside the part with the `key` |
| C3 | RESOLVED | §3.10, §5.5 and §5.8 name the four files, and say to delete the units and the lines first |
| C4 | RESOLVED | §3.6: ids of the lines in the order in which they were sent, for the sale and for the return |
| C5 | RESOLVED | §3.6: the `key` of the return is made of the units left. 5.9 step 4 checks it |
| C6 | RESOLVED | §3.5 has a text and a field for each new code, and the translation of the names. `detail` has every position, and 5.8 tests two unknown codes |
| C7 | RESOLVED | `SG039` and `SG040` before the insert, tied to their fields in §3.4 with `SG005`, and in 5.1 |
| C8 | RESOLVED | The rollback says create, revoke and grant, and why |
| C9 | RESOLVED | 5.2 (internal functions), 5.5 (deleting an organization), §3.4 (`record_sales`), §3.9 (`archived_at`), §4 (AC10a) |
| C10 | RESOLVED | The button is gone |

### Findings

#### C11 — LOW (Accuracy) — correction — A return of zero for a sale without lines gets the wrong message
- **Problem:** `refundSchema` takes zero for every return, and for a sale without lines the refusal comes from `SG005`. Its text is "Enter an amount like 50000.00, without commas.", as a message of the form. Today the field itself says "Enter an amount greater than zero." D15 and AC11 say "as today", and AC17 asks for errors tied to their fields.
- **Evidence:** §3.5; `src/server/amount.ts:3,17`; `src/server/sales/service.ts:26-27`; `src/server/sales/actions.ts:49`.
- **Correction:** in `returnSaleSchema`, refuse zero on `amount` with the message of today when `items` is missing. The database keeps its check.

#### C12 — LOW (Consistency, valid references) — correction — The first steps of the webhook include one that leaves
- **Problem:** §3.1 keeps the steps of `20261228120000_sales_webhook.sql:186-226`, but `:226` is `check_amount(amount)`, and that argument no longer exists.
- **Correction:** cite `:187-224`.

#### C13 — LOW (Completeness) — correction — The new amounts of the demo can pass the goals by far
- **Problem:** the goals of the demo do not change, and the sales of today match them: an average of about 925 for each sale gives about 40,000 a month for each seller, which is also the average goal. With 1 to 3 lines of 1 or 2 units, a sale has about 3 units. An average price of 700, for example, would give 2,100 a sale, and most sellers would be above 200% of their goal. The daily goal and the forecast would then show little.
- **Evidence:** `scripts/generate-seed.ts:127,155,165`; §3.9 only gives the range of the prices, 40 to 2,000.
- **Correction:** say that prices, or how often each product is sold, are chosen so that the average sale stays near 900.

#### C14 — LOW (Completeness, tests) — correction — Step 5 of the manual test looks for a date that moves
- **Problem:** "one of the first sales of November" is only right in the text of the seed. Loading it moves every sale, so that the last day becomes today (`scripts/generate-seed.ts:228-232,279-287`). Loaded today, the first sales are from November 8, and in January they are from later still.
- **Correction:** say "sale #1", which is always one of them. The same goes for any text of the README about them.

### Security
- Nothing changed for the worse since round 1. The three new tables have `organization_id`, RLS, explicit grants and composite foreign keys, and `anon` gets nothing.
- Sellers are blocked from the products in Settings on the page (404), in the service and in the three functions of the database, and cannot write to the table. The notice of attempts stays out, by the user's decision (D21a).
- NFR-2 now holds for products too: no error has the values received.
- The rollback closes the old functions again. No service role key, no new dependency, no secret.

### What is good
- The corrections reuse what the project already has (`submitWith`, the counter of `AddDateForm`) instead of adding another way to do it.
- The `key` made of the units left covers both a new return and a canceled one.
- The reasons for `submitWith`, for the revoke in the rollback and for the foreign keys without cascade are written next to each rule, so they will not be undone by accident.
