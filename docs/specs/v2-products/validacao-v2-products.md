# Validation — Products and new sale (V2)

## Round 1 — 2026-12-31

**Verdict:** REJECTED (one open finding, V1: a gap in one test. No defect was found in the product)

lint ok · typecheck ok · tests 1030/1030 in 49 files · test:db 1223/1223 in 14 files · test:parity 7/7 · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:parity`, `npm run build`). The generated types match the local database.

Base `bf4d4e2`, uncommitted working tree with the untracked files. "Live" means the production build on port 3123 with the real local database, in headless Chrome. "SQL" means calls made directly in the local database, in a transaction that was undone. The database was reset at the end.

### Conformance (spec → code)

`M` is `supabase/migrations/20270102120000_products.sql`.

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 / AC1 | OK | `M:285,326,381`, `src/server/products/*`, `settings/products/*`. Live: create, repeated name and code on their fields with the values kept, empty code refused when editing, edit, archive and restore, at 360 and 1440 px. Product 1,001: `products.test.sql` |
| FR-2 / AC2, AC3 | OK | `M:704-755`. SQL: `seller2` and a non-member get `42501` on the three functions. The four `private` functions are denied to `authenticated`, and `anon` has no usage of the schema. `anon` cannot read the tables. A product of the other organization gives `SG029`. Live: the page is a 404 for a seller |
| FR-3 / AC4, AC5 | OK | `sales-forms.tsx:22,68,158`, `src/lib/sale-lines.ts`. Live: price fills in, total follows, focus after "Add product" and "Remove". An error in the second sale stays on its line, loses nothing, follows the line when another is removed, and goes away when the line changes |
| FR-4 / AC5, AC6, AC8 | OK | `M:147,432`. Live: total above the limit gives a message in the form; a product archived while the form was open gives the error on its select. SQL: a seller cannot record for a colleague |
| FR-5 / AC7 | OK | `sales/page.tsx:67`. Read in the code; not repeated live |
| FR-6, FR-7 / AC9 | OK | `sales/[number]/page.tsx:68`. Live: after changing name, code and price, the page of the sale did not change |
| FR-8 / AC10, AC10a, AC11 | OK | `M:469`, `sale-forms.tsx:75`. Live, 2 × 250.00 with 450.00 refunded: net −500.00, one more return in full, fee 50.00, no form left. Canceled: the net and the units come back. One unit with a refund of zero: net −250.00, and the sale still counts. Too many units, a refund above the value, no units, and an old tab after a full return: all refused with their messages. Sale #1: zero refused, 10.50 returned by amount |
| AC10a on the TV | OK | `tests/db/tv-parity.sql` ("returned units"): one sale in full with a fee and one in part |
| AC11a | OK | SQL: `seller2` reads 165 lines, none of a colleague, and products of one organization only. `tenant_isolation.test.sql` has the units too |
| FR-9 / AC12 | OK | `webhooks/schema.ts:40`, `webhooks/service.ts:29`. Live: `plan-6m`, two unknown codes with two errors, archived code, three problems in one item, total above the limit, old format. All 422, and nothing recorded |
| FR-10 / AC13 | OK | `M:593-690`. Live: two deliveries at the same time give one 201 and one 200 with the same number; other order after renaming, changing the code and archiving gives 200; two lines of 1 instead of one of 2 gives 409; a sale without lines gives 200 with the same total and 409 with another |
| FR-11 / AC14 | OK | `audit/schema.ts:8`, `audit/view.ts:104`. Live: the sentences of §3.8 with fee and changes, and both filters |
| FR-12 / AC16 | OK in the code, test incomplete (V1) | `integrations/page.tsx`, `integrations/service.ts:28-34`, README |
| FR-13 / AC15a | OK | `settings-forms.tsx:28`, `products.test.sql` ("products do not lock the currency") |
| FR-14 / AC15 | OK | `scripts/generate-seed.ts`. Running it in another folder gives the same `seed.sql`. Users, identities, organizations, memberships and goals are equal to the base |
| Expected numbers of the seed | OK | Worked out again with a new script that only reads the text of `seed.sql`: every number of `dashboard_seed.test.sql` that was compared is equal, including both months and the days. No sale differs from the sum of its lines, no return from the value of its units, and one return has a fee |
| NFR-1 | OK | The rules are in the functions; see FR-2, FR-4 and FR-8 |
| NFR-2 | OK | SQL: 11 invalid lists and 5 invalid products, with recognizable texts as values. No message, detail or hint had them; only positions and names of fields |
| NFR-3 / AC17 | OK | Live, 40 screens (products, dialog with errors, new sale and return in both themes at 360, 1024 and 1440 px; the others in light at the three widths and in dark at 360 px): no sideways scrolling and no text under 4.5:1. A sale was recorded only with the keyboard; Escape closes the dialog and gives the focus back |
| Rollback of §3.2 | OK | SQL: ran in full, with `items_payload` and the three old functions of the earlier migrations. No function of V2 was left, the 658 sales stayed, `anon` could not execute the two old functions of members. The migration then applied again over that data |
| Old signatures | OK | `M:427-429`; `to_regprocedure` in `tenant_isolation.test.sql` |
| Tests §5.1–5.7 | OK | The scenarios are there |
| Tests §5.8 | PENDING in one item | V1. The others are there |
| Files §3.10, File List | OK | Every changed file is in the spec or in a declared divergence. No new dependency |
| AC18 | OK | Commands above |

### Findings

#### V1 — PENDING — The test of the example of the webhook does not check that the product is active

Spec §5.8 asks for "The first active product in the example, and none". `tests/server/integrations/service.test.ts` ("the product of the example") gives one product to a fake query that ignores every filter, order and limit, and expects it back. It passes also if `getIntegrations` offers an archived product, or not the first one by name, and then the example call would answer 422 (AC16).

The code is right today: `src/server/integrations/service.ts:28-34` has `.is("archived_at", null)`, `.order("name")` and `.limit(1)`.

What needs to happen: the test also checks those filters, as `tests/server/products/service.test.ts` does for `getSellableProducts`.

### Declared divergences

All accepted as technical or as details of presentation that keep the FRs. None changes a rule or the scope.

- 1 (`private.check_product`): one place for the checks of both functions, granted to nobody, and in the rollback.
- 2 (null `archived` gives `22004`), 3 (shape of the errors), 5 (id of the line in the JSON, which Zod removes) and 7 (`handler.ts` did not need to change): confirmed.
- 4 (`src/lib/sale-lines.ts`) and 6 (`hint` in `TextField`): used by both forms, with tests or seen live.
- 8 (the hint also has the price of each unit) and 9 (quantity and price under the name on narrow screens): visible, but only presentation. The user may prefer the shorter hint of the spec.
- 10 (7 products in each organization, average sale of 836.12 and 879.18): confirmed from the text of the seed. "About six" and "near 900" allow it.
- 11 (other days in the test of the seed): the new days have the same purpose, and Harbor still has a day with more returns than sales.

### Notes (non-blocking)

- The error of the whole list in the new sale (`sales-forms.tsx:127`) has an id that no field refers to. The form always sends 1 to 50 lines, so it only appears if the request is changed by hand.
- In the webhook, an item that is not an object gets the default text of Zod, without the style of the other messages.
- The line of the ranking by number of sales still shows every sale, also the ones returned in full, which only change the order. It was like this before V2.
- Not repeated live: the message without products and the note of the currency in a new organization. Both were read in the code, and the implementer reports them as seen with the real database.

## Round 2 — 2026-12-31

**Verdict:** APPROVED

lint ok · typecheck ok · tests 1030/1030 in 49 files · test:db, test:parity and build: not run again, nothing that they cover changed since round 1 (1223/1223, 7/7 and ok) (`npm run lint`, `npm run typecheck`, `npm test`)

Short round: it checks the correction of V1 and that nothing else changed. The table of conformance of round 1 still holds, with the changes below.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-12 / AC16 | OK | `src/server/integrations/service.ts:28-34,43`, `tests/server/integrations/service.test.ts:135-143` |
| Tests §5.8 | OK | First active product: `tests/server/integrations/service.test.ts:136-142`. None: `:124` (`product: null` with no products) |

### Status of previous findings

- **V1 — FIXED.** The fake query now records the calls of the query of products only (`tests/server/integrations/service.test.ts:30,43,68`), and the test asks for `.is("archived_at", null)`, `.order("name")` and `.limit(1)` (`:139-141`). Checked by taking each call out in memory, without changing the file of the project: each time this test failed on the call that was missing, and the other 9 passed. With nothing taken out, the 10 pass.

### Changes since round 1

- By date of modification, only `tests/server/integrations/service.test.ts` and `src/server/integrations/service.ts` are newer than round 1.
- `src/server/integrations/service.ts` has a new date but the same content: the lines are the ones that round 1 describes, and Vitest reused the module it had stored at 12:28, before round 1, which it only does for equal content. This agrees with the report (each call taken out, then restored).

### Findings

None open.

### Notes (non-blocking)

- The notes of round 1 still apply.

## Round 3 — 2026-12-31

**Verdict:** APPROVED

lint ok · typecheck ok · tests 1020/1020 in 49 files · test:db 1222/1222 in 14 files · test:parity 7/7 · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run test:parity`, `npm run build`). The generated types match the local database.

Full validation of rev. 4 (sales without quantities) against the base `bf4d4e2`. "Live" and "SQL" mean the same as in round 1. The database was reset at the end.

### Conformance (spec → code)

`M` is `supabase/migrations/20270102120000_products.sql`.

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 / AC1 | OK | `src/server/products/*`, `settings/products/*`, `products.test.sql`. Live: errors in the dialog, and a product created without a code. Editing, archiving and restoring were seen live in round 1, and this time only in the tests |
| FR-2 / AC2, AC3 | OK | Policies and grants at the end of `M`. SQL: `seller2`, a non-member and `anon` are refused; the four `private` functions are denied to `authenticated`; a product of the other organization gives `SG029`. Live: 404 for a seller |
| FR-3 / AC4, AC5 | OK | `sales-forms.tsx`, `src/lib/sale-lines.ts`. Live: the price fills in, the total follows, a product chosen in one line is disabled in the others, and an error loses nothing, stays on its line and goes away when the line changes |
| FR-4 / AC5, AC6, AC8 | OK | `private.add_sale` and `record_sale` in `M`. `SG041` compares the id that was found: the same product with its id in capital letters is refused (`sales.test.sql`), and so are `PLAN-6M` with `plan-6m` (`webhook.test.sql`, live). `unique (organization_id, sale_id, product_id)` backs it |
| FR-5 / AC7 | OK | Live, with every product archived: a link for the owner, "Ask an owner or a manager" for the seller |
| FR-6, FR-7 / AC9 | OK | `sales/[number]/page.tsx`, `sales.test.sql` ("the lines keep the name, the code and the price") |
| FR-8 / AC10, AC10a | OK | `return_sale` in `M`, `sale-forms.tsx`. Live, 250.00 + 250.00 with 450.00 refunded: net −500.00, one more return in full, fee 50.00, no form left. Canceled: the net comes back and nothing is marked. One product with a refund of zero: net −250.00, and it still counts. A refund above the value, no product, and an old tab: refused, each with its message |
| Two returns of the same line at once | OK | SQL, two connections: one is recorded and the other gets `SG033` |
| FR-8 / AC11 | OK | Live, sale #1: says that it has no products; zero and more than what is left are refused; 10.50 is returned by amount |
| AC11a | OK | SQL: `seller2` reads 167 lines, none of a colleague |
| FR-9 / AC12 | OK | `webhooks/schema.ts`, `webhooks/service.ts`. Live, all 422: `quantity`, `unit_price`, repeated, two unknown codes, archived, total above the limit, old format. Nothing recorded |
| FR-10 / AC13 | OK | Live: the same delivery 200, in another order and other letters 200, another price 409, two at once 201 and 200 with one number. Renamed, other code, archived, and a sale without lines: `webhook.test.sql` |
| FR-11 / AC14 | OK | `audit/view.ts`. Live: sale, return with fee, and a product in the currency of its moment after the currency changed |
| FR-12 / AC16 | OK | `integrations/page.tsx`, README. Live: the payload of the example answers 201; without active products, the placeholder and the link |
| FR-13 / AC15a | OK | Live, in a new organization: the note appears with the first product, and 12.50 keeps its number from USD to EUR |
| FR-14 / AC15 | OK | Running the generator in another folder gives the same `seed.sql`. Users, organizations, members and goals are equal to the base. Company and seller totals of both months, worked out from the text of the seed, equal the ones of the test. Each sale has different products and is their sum; one return has a fee; averages 854.71 and 849.24 |
| NFR-1, NFR-2 | OK | SQL: invalid lists and products with recognizable texts; no message, detail or hint had them |
| NFR-3 / AC17 | OK | Live, both themes at 360, 1024 and 1440 px: 72 screens of owner and sellers, and the new sale with an error in the 6 combinations. No sideways scrolling of the page, no text under 4.5:1. Keyboard only: a new sale, and a return with its checkboxes, with visible focus |
| Rollback of §3.2 | OK | SQL, undone: ran in full with the three old functions; no function of V2 left, the 644 sales stay with the same total, and `anon` can only execute the one of the webhook. The migration applied again after it |
| Old signatures | OK | `tenant_isolation.test.sql` |
| Leftovers of quantities | OK | No `quantity`, `unit_price` or units in code, seed, README or brief, apart from the sentences that say there are none and the test that refuses `quantity` |
| Tests §5.1–5.8 | OK | The scenarios are there |
| Files §3.10, File List | OK | Every changed file is in the File List. No new dependency, no secret in the changed files |
| AC18 | OK | Commands above |

### Status of previous findings

- **V1 — FIXED.** Still in place (`tests/server/integrations/service.test.ts`, "is the first active one by name").

### Findings

None open. Story and spec rev. 4 do not contradict each other. Small gaps in the texts are in the notes.

### Declared divergences

- 1 ("Add product" disabled with as many lines as products, also with an empty one): confirmed live. Accepted: the extra line could never get a product.
- 2 (`disabled` for each option of `SelectField`): accepted, needed by AC4. The file is in the File List of the story.
- 3 (a repeated product in the webhook is only checked by the database): as spec §3.7.
- 4: the ones accepted before stay.

### Notes (non-blocking)

- Spec §3.10 does not list `src/components/form.tsx` and `src/lib/sale-lines.ts`, and §3.6 could say that "Add product" also stops at one line for each product.
- The texts do not say what a repeated product gives when the `external_id` was already used. The comparison comes first, so it is a 409, or a 200 for a sale without lines with the same total. This follows D17 and spec §3.1.
- The error of the refund stays visible until the next submit, also after the marks change and the refund fills in again with a valid value.
- A direct call to the SQL functions ignores an extra field in an item. The webhook refuses it before.
- The notes of round 1 about the error of the whole list, the item that is not an object, and the ranking still apply.
