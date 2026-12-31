# Spec critique — Dashboard, list of sales and TV mode (V3)

## Round 1 — 2026-12-31 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 3.9) · **Conformance with the story:** CONFORMANT

The SQL, the permission, the filters and the intercepted route hold against the code and the installed Next.js. No finding is HIGH, and none needs the user. Four MEDIUM corrections remain: the form of a new sale would get archived products (C1), the tests that break are not listed (C2), closing a sale twice leaves the page (C3), and the sizes given do not seem to fit the one screen of AC1 (C4).

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR; the "only active products" of AC14 is missing (C1) |
| Completeness | 25% | 3 | Existing tests that break are not listed (C2); no height budget for AC1 (C4) |
| Consistency | 20% | 4 | "Stay as they are" (C5) and CON-3 (C7) are not true as written |
| Feasibility | 15% | 4 | The approach works; closing (C3), focus (C6) and height (C4) need more |
| Alignment | 15% | 5 | Rules in `src/server/`, Zod, new migrations only, access checked by the database |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D14, AC1, AC11 | FR-8, §3.5 | 5.7 | Covered; the height is in doubt (C4) |
| D2, D2b, D3, AC2 | FR-4, §3.5 | 5.4, 5.7 | Covered |
| D2a, AC3 | FR-4, `daysPassedPercent` | 5.4 | Covered |
| D4, D4a, AC4 | FR-1, FR-3 | 5.1, 5.3, 5.4, 5.6 | Covered |
| D5, D5a, D5b, AC5, AC6 | FR-1, FR-5 | 5.1, 5.2, 5.4, 5.7 | Covered |
| D6, D6a, AC7, AC8 | FR-1, FR-2 | 5.1, 5.4, 5.7 | Covered; existing tests break (C2) |
| D7, D7a, AC9 | FR-6, `splitPodium` | 5.4, 5.7 | Covered |
| D7b, AC9a | FR-6, `SellerDetails` | 5.7 | Covered |
| D8, AC10 | FR-7 | 5.7 | Covered |
| D9 to D9c, D9e, D9f, AC12, AC17 | FR-9, §3.6 | 5.5, 5.7 | Covered |
| D9d, D9g, AC13 | FR-9 | 5.5, 5.7 | Covered |
| D10, D10a, AC14 | FR-10, §3.7 | 5.5, 5.7 | **Partial:** archived products in the form (C1) |
| D11, AC15 | FR-11, §3.8 | 5.7 | Covered; closing twice (C3) |
| AC16 | FR-6, FR-10, FR-11 | 5.7 | Covered; the focus needs code (C6) |
| D12, D12a, D13, AC18, AC19 | FR-12, §3.9 | 5.3, 5.6, 5.7 | Covered |
| D15 | §7 | – | Covered, nothing changes |
| D16 | NFR-1 | 5.5 | Covered |
| AC20 | NFR-3, CON-3 | colors test, 5.7 | One pair of colors is not checked (C7) |
| AC21 | FR-13, §5 | every command | Not reachable without C2 |

No requirement in the spec is missing from the story.

### Check against the code
Everything was read. On the local database there were only selects, and requests to PostgREST without a user.

**SQL**
- `20261230120000_working_days.sql:307` and `20261231120000_tv_mode.sql:81` have the latest text of `public.dashboard` and `private.tv_numbers`, and `20261229120100_dashboard.sql:4` the one of `private.grant_default_permissions`. No later migration replaces them, so the starting points and the rollback are right.
- The new part uses names that exist: `sale_items.product_id` and `price`, `sale_return_items.return_id` and `sale_item_id` (`20270102120000_products.sql:23-54`). The two new ids in `month_sales` and `month_returns` clash with nothing. The joins start with columns that have an index.
- A product is in a sale only once (`:34`), so counting lines counts sales. A sale with an active return cannot be canceled (SG011), so no return is subtracted without its sale.
- `full_returns` has one row per sale (`group by s.id`), so its count is right for the company.
- `create or replace` keeps the owner and the grants. A new enum value in its own file is the pattern of S4a.

**Hidden amounts of TV mode**
- `value` stays inside `shown`; only the comparison goes out. The position by the same value and the percentage are already sent, so `above_zero` tells no amount. Sending it with amounts off is what D12a decided.
- The order by goal divides with 40 decimals, so the smallest positive net is still above zero, as `value.top > 0` is.

**PostgREST**
- The two queries with `filter:` were sent to the local PostgREST. Both got past the check of relations, up to the refusal of the table for `anon` (`42501`). An embed that does not exist gave `PGRST200`. So the aliases and the nested embeds are not ambiguous.
- Without a count, a page past the end is an empty list. With `count=exact` it is an error, `PGRST103`, so the spec is right to handle it. This was not run, because it needs a user.
- `max_rows` is 1,000 (`supabase/config.jsonc:20`), the same as the limit of products.
- Who has `record_sales` reads archived products too (`20270102120000_products.sql:742-744`), so the filter can list them.

**Intercepted route (Next.js 16.5.3)**
- `@modal/default.tsx`, `@modal/page.tsx` and `(.)[number]` follow `parallel-routes.md` and `intercepting-routes.md`. `children` needs no `default.tsx`: in an intercepted route the other slots keep their content (`next-app-loader/index.js`, `isInterceptionHost`).
- The interception only happens from inside `/sales`, so `router.back()` always has a page of the app before it. The claim of §3.8 is right.
- A server action that revalidates evicts the cache of the browser and refreshes all the data (`server-action-reducer.js`, `invalidateBfCache` and `RefreshAll`), so the list behind can be refreshed. Keeping the check in §5.7 is right.
- `notFound()` replaces the whole page, with its `SaleDialog` (C8).

**Files that use what moves**
- `ProgressBar` and `countText`: `dashboard/page.tsx`, `progress-card.tsx`, `tv/company.tsx:2-3` and `tv/ranking.tsx:4-5`. All of them are in §3.11.
- `getSellableProducts`: `src/server/sales/service.ts:7` and two test files (C2). `findSaleAction`: `sales-forms.tsx:234` and `tests/server/actions.test.ts:233`.
- `src/lib/paths.ts:10` and `src/server/organizations/menu.ts:16` read `DASHBOARD_PERMISSIONS`, as the spec says.
- The audit validates permissions with `ALL_PERMISSIONS` (`src/server/audit/schema.ts:91`) and falls back to the technical name (`view.ts:190`, `:209`). The note in the rollback is right.

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered) — correction — The form of a new sale gets archived products
- **Problem:** §3.6 replaces `getSellableProducts` with `getProductChoices`, which returns all the products. §3.7 says that the form stays as it is. Nothing says that the archived ones are taken out before the form. They would be offered, and the database would refuse the sale with SG030.
- **Also:** "Without products" in the dialog must mean without active ones. With only archived products, the form would appear instead of the explanation.
- **Evidence:** story D9d and AC14 ("It offers only active products"); `src/server/products/service.ts:63-74`, whose `.is("archived_at", null)` leaves.
- **Correction:** say in §3.6 that `getSales` returns two lists, all the products for the filter and the active ones for the form, and that the texts of §3.7 look at the second. Add a test to §5.5, also with only archived products.

#### C2 — MEDIUM (Completeness, files listed) — correction — Tests that break are not listed
- **Problem:** §5 names the new cases, but several existing tests have the list of permissions, or the exact answer of a function, and fail with this change. The last row of §3.11 points to §5, so they are nowhere. V2 had the same finding.
- **Evidence:**
  - `supabase/tests/permissions.test.sql:42`, `:56` and `:65`: the default permissions, and the audit entry with them.
  - `supabase/tests/sales.test.sql:289`: the permissions of a seller.
  - `supabase/tests/dashboard.test.sql:95`, `:112`, `:127`, `:142`, `:263` and `:295-297`: exact answers without `full_return_count` or `products`; `:256` and `:258` (parts that a manager and an owner see), `:306` (defaults) and `:314` (7 parts become 8).
  - `supabase/tests/dashboard_seed.test.sql`: the comment and the helper that say the function only returns "in full" for the sellers.
  - `tests/server/dashboard/service.test.ts:27-43` (the answer no longer passes the schema) and `:50-55` (four permissions).
  - `tests/server/tv/numbers.ts:13-22`, without `above_zero`, used as type `Tv`.
  - `tests/server/products/service.test.ts:73`, `:108` and `tests/server/sales/service.test.ts:85`, `:153-159`: `getSellableProducts` and the two lists read together.
- **Correction:** list these files in §3.11 or §5, each with what changes. The new order of the default permissions in the audit follows the type, so the new one comes last.

#### C3 — MEDIUM (Feasibility, approach works) — correction — Closing a sale twice leaves the page
- **Problem:** `SaleDialog` "is always open and calls `router.back()` when it closes". Until the list is back, the dialog stays on the screen and still accepts Escape and the close button. A second Escape or a double click calls `back()` again, and the person leaves Sales.
- **When it is likely:** after a return or a cancellation, the cache of the browser is empty, so going back asks the server for the list. There is no `loading.tsx` in the app, so the dialog waits for that answer.
- **Evidence:** §3.8; story AC15; `server-action-reducer.js` (`invalidateBfCache` after a revalidation).
- **Correction:** close the dialog at once with its own state, and call `router.back()` only once. Say that it must open again when the person goes forward. Add both cases to §5.7: Escape twice, and closing after a return.

#### C4 — MEDIUM (Feasibility, approach works) — correction — The sizes do not seem to fit 1440 × 900
- **Problem:** AC1 asks for the whole dashboard of the demo without scrolling. The spec gives a minimum for the chart and nothing else, and §6 only expects a scroll with the longest text of today.
- **Estimate, with the spacing of today** (`main` with 32 px of padding and gaps of 24 px in `layout.tsx:26`, cards with 20 px in `card.tsx:14`). The inside is about 1,144 px wide.

| Part | Height |
| --- | --- |
| Padding, two gaps and the heading | about 144 px |
| Strip: title, percentage, "of", bar, the text of the working days in two lines, "left", "Net" | about 250 px |
| **Left for the two columns** | **about 505 px** |
| Left: chart with 10 rem, switch and legend (275), gap (24), products with title, note and five rows (240) | about 540 px |
| Right: title, orders in two lines (the four buttons need more than the 415 px of the column), podium, two rows | 505 to 545 px |

- **These are estimates, not measurements**, but both columns are at or above the limit before any long name.
- **Correction:** give the wide pages a budget of heights. For example: less padding and smaller gaps with `data-wide`, the text of the working days in one line, the orders in one line, and a maximum height for the podium. Say what gives way first when it does not fit.

#### C5 — LOW (Consistency) — correction — `RecordSaleForm` does not stay as it is
- **Problem:** §3.7 says so, but the dialog needs three things from it: to know that the sale was recorded and its number, to know that it is being sent, and a "Cancel" button. Its own `role="status"` would disappear with the dialog, and `recordedCount` has no use anymore.
- **Evidence:** `sales-forms.tsx:38-68`: `pending`, `recordedCount` and the message live inside the form. `FormState` has no `number` (`src/lib/form-state.ts`).
- **Correction:** say that only the lines stay, and list what the form tells the dialog, with the type of the state that has `number`.

#### C6 — LOW (Feasibility) — correction — The focus does not return by itself
- **Problem:** §3.8 expects the focus to go back to the row, with `onCloseAutoFocus` only if the browser check fails. Radix only gives it back to a `DialogTrigger`, and `SaleDialog` has none.
- **Evidence:** `node_modules/@radix-ui/react-dialog/dist/index.mjs:214-217` prevents the default and focuses the trigger, which is empty here. `permissions-form.tsx` already has the comment "Radix only gives the focus back to a trigger, and here there is none".
- **Correction:** make `onCloseAutoFocus` part of the design: keep the element that had the focus when the dialog opened, and focus it if it is still on the page. The dialog also opens from "Open" and from the message of a new sale.

#### C7 — LOW (Consistency, valid references) — correction — The color of the mark is not in the test
- **Problem:** CON-3 says that all the colors are covered by `tests/colors.test.ts`. The mark uses `--foreground` over `--track` and over `--chart-1`, and the test has neither pair.
- **Evidence:** `tests/colors.test.ts`, lists `TEXT` and `MARKS`: `foreground` is only checked on `background`, `card`, `sidebar` and `muted`.
- **Correction:** add the two pairs to `MARKS`, and the file to §3.11.

#### C8 — LOW (Completeness) — correction — The page of "not found" needs its own dialog
- **Problem:** `notFound()` in `SaleContent` replaces everything that the page returns, including `SaleDialog`. "Shows … inside the dialog" only happens if `not-found.tsx` draws the dialog again, with a title. Without that, the text would appear loose on the list.
- **Evidence:** `not-found.md` ("renders between `loading.js` and `page.js`").
- **Correction:** say that the file returns `<SaleDialog>` with a `DialogTitle` and the text.

### Security
- The new numbers come from a `security definer` function with an empty `search_path`, and each part checks `private.can`. `products`, `sale_items` and `sale_return_items` keep their policies, so AC7 holds for direct queries.
- Every join of the new part has `organization_id`. No new table, grant or policy. No service role key, secret or dependency.
- The filters are validated with Zod. Dropping the ones that the person does not have is only for the page: RLS already limits the rows.
- The insert for existing sellers copies `organization_id` and `seller_id` from existing rows, so it cannot cross organizations.
- The rollback is only in the spec.

### What is good
- The podium is one small function for the dashboard and the TV, and the parity test compares its input on both sides.
- `count: "exact"` comes with the case that it creates, `PGRST103`.
- The second embed for the filter of products keeps all the products of each row, which is easy to get wrong.
- The numbers of the demo come from the text of the seed, not from the database that they check.
- The risks of the intercepted route are written, with a check for each one.

## Round 2 — 2026-12-31 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.4) · **Conformance with the story:** CONFORMANT

C1 to C8 are resolved. The changes added no contradiction with the story, no new requirement and no change to the SQL or the access rules. Four new LOW corrections remain, all about details that the new text leaves open. None needs the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added to the story |
| Completeness | 25% | 4 | One test file that breaks is not in §5.0 (C11) |
| Consistency | 20% | 4 | The rule that opens the dialog again (C10) and the four lines of the strip (C12) are not true as written |
| Feasibility | 15% | 4 | The approach works; the state of the new sale and the focus need one more decision each (C9, C10) |
| Alignment | 15% | 5 | Same as in round 1 |

### Traceability (story → spec → test)
The table of round 1 stays, with these changes:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D14, AC1, AC11 | FR-8, §3.5 with heights | 5.7 | Covered; it fits by the estimate below |
| D9d, D10, D10a, AC14 | FR-9, FR-10, §3.6, §3.7 | 5.5, 5.7 | Covered; the old errors have no check (C9) |
| D11, AC15 | FR-11, §3.8 | 5.7 | Covered |
| AC16 | FR-6, FR-10, FR-11 | 5.7 | Covered; the way from "Open" needs care (C10) |
| AC20 | NFR-3, CON-3, §3.5 | colors test, 5.7 | Covered |
| AC21 | FR-13, §5.0 | every command | Covered; one file is missing from the list (C11) |

### Check against the code
Only files were read. Nothing was run in a browser.

- **`SaleDialog` kept or not:** without `cacheComponents`, the router keeps one entry for each level (`bfcache-state-manager.js`, `MAX_BF_CACHE_ENTRIES`). So the dialog unmounts when the list is back, and going forward mounts it again, open. The reset of §3.8 is only a protection.
- **Closing while a return is being sent:** the navigation discards the state of the action, but the router refreshes the data afterwards (`app-router-instance.js:81-87`, `:153-154`). The list behind still gets the new situation.
- **Two lists:** `RecordSaleForm` and `LineFields` receive the products as a prop (`sales-forms.tsx:22-37`), so the form only needs `products` with the active ones. The message about missing products reads the same list.
- **Mark on the bar:** `--foreground` on `--card` is in `TEXT` of `tests/colors.test.ts`. The bar has `overflow-hidden` (`progress-bar.tsx:4`), so the mark has to be outside that element to be taller than it.
- **Height at 1440 × 900, by estimate:** the right column needs about 532 px (80 + 272 + 180) of the 638 px, and the left one fits by design, because the chart takes what is left. Even a strip of 200 px leaves the podium whole and a chart of about 340 px. So AC1 is reachable, with room for the errors of C12.

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.6 returns `filterProducts` and `products`; §3.7 looks at the active ones; §5.5 tests both, also with only archived ones |
| C2 | RESOLVED | §5.0 has every file that C2 listed. One more was found (C11) |
| C3 | RESOLVED | §3.8 closes with its own state and calls `router.back()` once; §5.7 has Escape twice, the double click, after a return, and forward |
| C4 | RESOLVED | §3.5 has the budget, smaller padding and gaps, and the order in which things shrink |
| C5 | RESOLVED | §3.7 says who owns the state, what leaves the form, and the two types. The reopening is C9 |
| C6 | RESOLVED | §3.8 makes `onCloseAutoFocus` part of the design, with the heading as the second choice |
| C7 | RESOLVED | The mark stands on the color of the card, a pair that the test has. The reason to not add the pair with the bar is right |
| C8 | RESOLVED | `not-found.tsx` returns its own `SaleDialog`, with a title |

### Findings

#### C9 — LOW (Feasibility) — correction — How the old state of a new sale disappears
- **Problem:** `NewSaleDialog` owns `useActionState` and stays on the page, so its last state stays too. §3.7 says that the old errors do not appear and that the message goes away on opening, but not how. React has no way to clear that state, and a new `key` on the form does not help, because the state is above it.
- **What would appear:** the general message and the errors of the seller and of `items`. The errors of the lines mostly disappear, because `lineErrors` compares them with what was sent (`src/lib/sale-lines.ts:18-22`).
- **Also:** opening and canceling after a success must not bring the old message back. And the button is in `actions` of `MonthNav`, while the message is in another place of the page (§3.6), so one component cannot draw both without saying how.
- **Correction:** say the way. For example, the form owns `useActionState` again, so it starts empty at each opening, and tells `NewSaleDialog` the number and whether it is sending; the number is a plain state, cleared on opening. Say where the message is drawn. Add to §5.7: error, close, open; and success, open, cancel.

#### C10 — LOW (Consistency) — correction — Opening again and the focus of `SaleDialog`
- **Opening again:** §3.8 resets the state "when its address is the current one". Right after closing, the address is still the one of the sale until the list is back, so by the letter the dialog would open again at once. It has to be when the address *changes* to its own, and the "only once" starts again with it.
- **Focus from "Open":** `SubmitButton` is disabled while the action runs (`src/components/form.tsx:120-123`), and a disabled button loses the focus. The element kept would then be `body`, which is always on the page, so the heading would not be used and the focus would be lost. Treat `body` as nothing, or give the focus back to the form before `router.push`.
- **When to read it:** before the dialog takes the focus. Effects of children run first, so an effect of `SaleDialog` can be too late. `onOpenAutoFocus` runs before the focus moves.
- **Double click on the close button:** the dialog leaves in 100 ms (`dialog.tsx`, `duration-100`), and the whole row behind it is a link. A slower second click can open another sale. §5.7 has the check; the spec should say what prevents it, such as ignoring clicks on the list until the address is back. This was not reproduced.

#### C11 — LOW (Completeness, files listed) — correction — One test file is missing from §5.0
- **Problem:** `tests/server/sales/view.test.ts` compares the exact answer of `toSale` (`:29-41`) and `toReturn` (`:106-114`). `situation` and `products` break both, and its fixtures have no lines. §5.5 only names the new cases.
- **Correction:** add it to §5.0.

#### C12 — LOW (Consistency) — correction — Some texts of the strip do not fit in the budget
- **Problem:** §3.5 says "at most four lines each". With four equal cells at 1440 px, each one has about 260 px inside. The widths below are estimates.
  - **A day off with an open goal:** "Today" and the four lines of `describeStatus` (`progress-card.tsx:31-37`) are five lines, and "Goal for each of the next working days: R$…" needs two. The demo has this on every Sunday.
  - **Cell 1:** "35.00% of the working days passed, with today" needs about 290 px at 14 px, so it does not stay in one line. "Goal reached" with "R$Z above the goal" does not fit beside the percentage either.
  - **The title:** "Your month" or "Company" has no place in the budget.
- **Effect:** the strip can reach about 160 to 190 px instead of 150. The chart absorbs it, so AC1 does not depend on this.
- **Correction:** give the first two cells more width or a smaller text, say where the title goes, and change the budget to the day off. §6 can then list it beside the longest text of today.

### Security
- The changes of rev. 2 are in the page, the forms and the tests. The function, the permission, the policies and the rollback are the same as in round 1, and so is the conclusion.
- `filterProducts` has archived products only for who has `record_sales`, who can already read them (`20270102120000_products.sql:742-744`).
- `FindSaleState` returns only a number that the person typed and can see, because `getSale` runs before.

### What is good
- §3.8 closes first and navigates later, which also makes the dialog feel faster after a return.
- The budget says what shrinks first and that nothing is cut, so a wrong estimate costs only some height of the chart.
- §5.0 gives the reason for each file, not only its name.
- The mark was solved with the shape, instead of a new color or an exception in the test.
