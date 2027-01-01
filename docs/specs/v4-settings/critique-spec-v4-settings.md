# Spec critique — Settings, goals, members, integrations and audit (V4)

## Round 1 — 2026-12-31 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** CONFORMANT

The database part, the end of the two permissions, the redirects and the numbers of the demo hold against the code. No finding is HIGH, and none needs the user. Two MEDIUM corrections remain: the spec does not say which values the editing of goals compares with, and one reading of it undoes the goal of someone else (C1); and most forms that move into dialogs cannot say that they are saving, so a token can be created and never seen (C2).

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR; D6d depends on a detail that is not written (C1) |
| Completeness | 25% | 4 | Tests, files and rollback are listed; the saving state of the dialogs is missing (C2) |
| Consistency | 20% | 4 | Two functions are said to leave or to change, and the code says otherwise (C3) |
| Feasibility | 15% | 4 | The approach works in Postgres 17, Next.js 16.5.3 and Radix; edges in C4 to C7 |
| Alignment | 15% | 5 | Rules in `src/server/` and in the database, Zod, new migration, grants, no new dependency |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D1b, AC1 | FR-1, §3.2 | 5.5, 5.8 | Covered |
| D1a, D8, D14, AC2, AC12a | FR-2, §3.3 | 5.5, 5.8 | Covered; one extra trip on each opening (C10) |
| D2, D3, D3a, D3b, AC3, AC14 | FR-3, NFR-2, §3.1 a, §3.2 | 5.1 to 5.5, 5.8 | Covered |
| D4, D4d, AC5 | FR-2, FR-5, §3.4 | 5.8 | Covered |
| D4a, D4b, D4c, AC4 | FR-4, §3.1 b, §3.4 | 5.3, 5.5, 5.8 | Covered; one text passes Zod and not the database (C4) |
| D5 to D5d, AC6, AC7 | FR-6, §3.5 | 5.4, 5.8 | Covered |
| D6 to D6c, D6e, D6f, AC8, AC9, AC11, AC11a | FR-7, §3.1 c | 5.1, 5.5 | Covered |
| D6d, D6g, AC10 | FR-7, "Saving" | 5.1, 5.8 | **Partial:** the values of before (C1) |
| D7, AC12 | FR-8, "Demo" | 5.0, 5.1 | Covered |
| D9, D9a, AC13, AC15 | FR-9, §3.6 | 5.2, 5.5, 5.8 | Covered |
| D10, D10a, AC16 | FR-10, §3.7 | 5.5, 5.8 | Covered |
| D11, AC21 | NFR-3, §3.8 | 5.8 | **Partial:** "none closes while it is saving" (C2) |
| D12, D12a, D12c, D12f, AC17 | FR-11, §3.1 d, §3.9 | 5.3, 5.4, 5.6 | Covered; one hour a year in two time zones (C5) |
| D12b, AC18 | FR-11, `period-field.tsx` | 5.8 | Covered; typed days that are not valid (C6) |
| D12d, D12e, AC19, AC19a | FR-11, §3.9 | 5.6, 5.8 | Covered |
| D13, AC20 | FR-12, §3.10 | 5.7, 5.8 | Covered |
| D15 | CON-1 | – | Covered |
| AC22 | NFR-4, CON-3 | colors test, 5.8 | Covered |
| AC23 | FR-13, §5 | 5.9 | Covered |

The only thing in the spec that the story does not have is the digit that a phone needs (C4).

### Check against the code
Read: the story, the migrations, the services, the pages that move, the tests and the docs of Next.js 16.5.3. The local database answered the first selects and then stopped, because Docker went down. **What depends on running SQL after that was not run** and is marked "by reading".

**Confirmed**
- **The two permissions.** In the local database, the only policies that mention them are the ones of `goals` and `memberships`, and the only function is `private.grant_default_permissions`. For a seller, the app reads `memberships` for their own row (`src/server/organizations/service.ts:22-28`) and as the name on their own sales and returns (`src/server/sales/service.ts:135,170,275`). `listSellers` is not called for them on Sales (`:236`). Invitations are accepted by a `security definer` function, and notices come from `tv_attempts`, also `security definer`.
- **`set_goals`.** `lock_organization` checks the role first, so a stranger gets `42501` before anything about the content. The lock holds until the end of the transaction, and each query after it reads what the others saved, so AC10 holds in the database. An exception undoes goals, versions and audit together. Removals enter the same total.
- **`set_seller_permissions`.** It deletes and inserts in one transaction, so `23514` keeps the old ones (`20261227120000_sales_and_permissions.sql:417-422`).
- **Company.** Null passes the five checks, and an empty name breaks the one of the table. `Zod.trim()` removes more than `btrim`, and counts characters in a way that is never more generous, so the limits agree. The trigger on `time_zone, name` does not fire with `sale_count`.
- **Rollback and grants.** Signatures and the migrations to run again are the right ones. The rollback is only in the spec, not in `supabase/migrations/`.
- **Redirects** run before the proxy, use 307 with `permanent: false`, and keep the query (`redirects.md`, `proxy.md`, "Execution order"). None of them points at itself.
- **`revalidatePath`** in an action renders the open page again also when the action returns an error, and a card with the same `key` keeps its state.
- **The leave warning.** A listener on `document` in the capture phase runs before the ones of React, so it stops `next/link`, also inside the sheet of narrow screens and the list of organizations.
- **Dialogs.** The warning of permissions already returns the focus by hand (`permissions-form.tsx`, `onCloseAutoFocus`), which still works over a dialog.
- **Demo.** Aurora has 21 months below and Harbor 22, 43 in total. Rounding down gives 9,558,500 and 5,766,000. The company goals to change in `dashboard_seed.test.sql` are the ones of November and December of each organization.
- **Existing tests.** No file is missing from §5.0. `tests/db/tv-parity.sql` writes goals directly and does not use the two permissions.
- `destructive` over `destructive-muted` is in `tests/colors.test.ts:38`.

**Not true as written:** `requirePermission` and `getSellerPermissions` (C3).

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered) — correction — The spec does not say when `before` is read
§3.5 sends every line with `before` and `after`, and says that after `SG042` the props of the card get the current values while what is typed stays. It does not say if `before` is the value of when the editing started or the one of the props.

With the props, this happens: Ana opens the month with Bia at 10,000. Someone lowers Bia to 5,000. Ana changes another seller and gets `SG042`. The props now say 5,000 and her field still says 10,000, so the next "Save goals" sends Bia as a change and undoes the goal that Ana never touched. This breaks D6d and AC10. The same happens with any other refresh of the page while editing.

**Fix:** "Edit goals" copies the saved values once. `before`, "something changed" and the state of the button use that copy until "Cancel" or a save. Only seeing and the next "Edit goals" read the props. Add to §5.5 or §5.8: after `SG042`, saving again does not send the line that only the other person changed. Revalidate also after `SG003` and `SG004`, so that "Cancel" shows a month that closed or a list without that person.

#### C2 — MEDIUM (Completeness, NFR) — correction — Most dialogs cannot know that a form is saving
D11 says that no dialog closes while it is saving. `FormDialogContent` gets `isBusy`, but only `PermissionsForm` gets `onPendingChange`. §3.7 says that the other dialogs "use the forms of today", and those keep the state to themselves: `CreateTokenForm` and `RevokeTokenForm` (`integrations/token-forms.tsx`), `TvSettingsForm` and `TvLinkForms` (`settings/tv-forms.tsx`), `EndTvLinkForm`, `InviteForm` and `AddDateForm`.

Escape while a token, a TV link or an invitation is being created closes the dialog. The token exists, the previous TV link has ended, and nobody saw the new one.

**Fix:** give each of these forms `onPendingChange`, optional in `EndTvLinkForm`, which the audit also uses. In dialogs with more than one form, the dialog is busy while any of them is. Add to step 5 of §5.8: Escape while a token is being created.

#### C3 — LOW (Consistency, valid references) — correction — Functions that leave or stay
- "`requirePermission` leaves with its last use" (§3.2): it has another use, `getProductChoices` (`src/server/products/service.ts:64`), which recording a sale needs. It stays.
- `getSellerPermissions` "keeps only values of `ALL_PERMISSIONS`": its only caller is the page that leaves (`members/[sellerId]/permissions/page.tsx`), and `getMembers` replaces it. It should leave, and `getMembers` should filter.
- `MonthNav` keeps `showAllMonths` and the null month only for the audit, which stops using it. They should leave too.

#### C4 — LOW (Feasibility) — correction — Zod and the database disagree about the company details
- Zod accepts `HTTPS://example.com` (tried with the installed version) and `~ '^https?://…'` refuses it, by reading. The person gets "Check the details and try again." without the field, against AC4. Use `~*`, or make the scheme lowercase before saving.
- The check of the phone also asks for one digit, which D4b does not say. Say it in the story, with its message in Zod, or remove it.
- The generated types give `string` to every argument and column (as `src/types/database.ts:509-510` does), so sending null does not compile and reading looks as if it were never null. Send an empty text, which the function already turns into null, and type the answer as nullable in the service.

#### C5 — LOW (Accuracy, AC17) — correction — Midnight that happens twice
In `Atlantic/Azores` and `America/Havana` the clock goes back to 00:00 once a year. Postgres reads that midnight as the second one, so the entries of the first hour have that day on the page and are found in the day before. By reading, from the documented rule for ambiguous times. The other midnights are right.

**Fix:** keep both limits with one day more on each side, for the index, and add `private.day_at(zone, l.created_at)` between `from_day` and `to_day`. One case in `audit.test.sql`.

#### C6 — LOW (Completeness) — correction — "Apply" with days that are not valid
`max` does not stop someone from typing a later day, and a field can be incomplete. `readPeriod` would ignore a start after today, and the search would silently use the last 30 days. Say that "Apply" uses the same rules as `readPeriod` and that, when nothing valid is left, it stays open and says why.

#### C7 — LOW (Completeness) — correction — Malformed `changes` and errors of the list
- In SQL, `jsonb_typeof(null) <> 'array'` and `extract(day from 'infinity') <> 1` are null and not true, so the checks need `is distinct from` and `isfinite`. Compare repeated targets as `uuid` and not as text, or the same id in capitals passes.
- An id or an amount that is not one fails with `22P02` from the cast, not with `22023`. That is fine, but §5.1 should say it.
- In the service, a problem in one line becomes an error with a name like `goals[3].after` (`src/server/field-name.ts`), which no field shows. Say that the form shows it as its message. JSON that cannot be read must be an error of the schema and not an exception.

#### C8 — LOW (Completeness) — correction — A text that still says "Integrations page"
`src/server/webhooks/schema.ts:13` tells the other system to use the code "from the Integrations page". The README changes its two places; this one should say the same, "from Integrations, in Settings".

#### C9 — LOW (Completeness) — correction — "Everything" of the owner and what comes first
§3.6 points at D9 for the text of access, but only §5.5 says that it is tested. Say where the text is made (`permissions/service.ts` or `src/lib/`), so that the rule does not end in the page.

#### C10 — LOW (Alignment, weight of the pages) — correction — Settings always opens with a redirect
The link of the menu goes to `/settings`, which only redirects to `/settings/company`. Each click costs one more trip to the server, in an app that the user finds slow. Point the link of the menu at `/settings/company` and mark it with `/settings`. The redirect stays for who types the address.

### Security
- Every new function is `security definer` with an empty `search_path`, without `execute` for `public` and `anon`, and checks the role in the database.
- The five new columns have no grant, so a member cannot read them directly. The page of the details reads them through a function for managers.
- Layouts are not a barrier in the spec: each page calls a service that checks again (NFR-2). A seller gets the same 404 page as an unknown organization.
- The website is never shown as a link, so its text cannot run anything.
- `tenant_isolation.test.sql` covers the three new functions for another organization, an unknown one and without a session. There is no new table, no service role key and no secret.

### What is good
- The rule of the total is checked after all the changes and under the lock, so the order of the list does not matter and two people cannot pass it together.
- The key test on `changes` stops an empty object from removing the goal of the company.
- §5.0 says why each test changes, and that what it proves cannot change.
- Relative periods stay relative in the address, and old links and open notices keep working.

## Round 2 — 2026-12-31 — spec rev. 2

**Verdict:** NEEDS_REVISION (weighted average 4.3) · **Conformance with the story:** CONFORMANT

The ten findings of round 1 are resolved. One MEDIUM is new: the dialog of a product lives in one of the tabs, closes with a click outside and while it saves, and the spec says that nothing else changes in it (C11). It was there in round 1 and was missed. Three LOW complete the corrections of C1, C2 and C6. None needs the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR; AC21 does not reach the dialog of the products (C11) |
| Completeness | 25% | 4 | The corrections are written with their tests; edges in C12 to C14 |
| Consistency | 20% | 4 | §3.3 leaves the product list as it is, and step 5a of §5.8 asks of each dialog what that one does not do (C11) |
| Feasibility | 15% | 5 | Each correction works with the code and the installed versions, by reading |
| Alignment | 15% | 5 | Rules in `src/server/` and in the database, Zod, new migration, grants, no new dependency |

### Traceability (story → spec → test)
Only the rows that changed. The others stay as in round 1.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1a, D8, D14, AC2, AC12a | FR-2, §3.3 | 5.5, 5.8 | Covered; the link opens Company without a redirect |
| D4a, D4b, D4c, AC4 | FR-4, §3.1 b, §3.4 | 5.3, 5.5, 5.8 | Covered; the digit of the phone is in the story |
| D6d, D6g, AC10 | FR-7, "Editing" and "Saving" | 5.1, 5.8 | Covered |
| D11, AC21 | NFR-3, §3.8 | 5.8 | **Partial:** the dialog of the products (C11); dialogs with several forms (C12) |
| D12, D12a, D12c, D12f, AC17 | FR-11, §3.1 d, §3.9 | 5.3, 5.4, 5.6 | Covered, also when midnight happens twice |
| D12b, AC18 | FR-11, `period-field.tsx` | 5.8 | Covered; a day before 2000 (C14) |

Nothing in the spec is missing from the story.

### Check against the code
Everything below is by reading. Docker is down, so no SQL ran.

**Confirmed**
- **Copy of the goals.** With `before` from the copy, the second save after `SG042` sends only the lines that the person changed. If someone else already saved the same amount, `set_goals` writes nothing.
- **`onPendingChange`.** The `pending` of `useActionState` is also true when the server action is in `action`, so `CreateTokenForm`, `RevokeTokenForm`, `InviteForm`, `TvLinkForms` and `EndTvLinkForm` can give it. It is optional, so the audit page uses `EndTvLinkForm` as today. `RecordSaleForm` also clears it when the form leaves the screen (`sales/sales-forms.tsx:54-58`), which `EndTvLinkForm` needs, because it disappears when the link ends.
- **Period in SQL.** The two limits with a margin are plain comparisons on `created_at`, so `audit_log_organization_id_created_at_idx` still serves (`20261226120000_goals_and_settings.sql:45-46`). An entry of `to_day` is always before the midnight of `to_day + 2`, and one of `from_day` never before the midnight of `from_day - 1`, so the margin loses nothing. The day comes from `private.day_at`, the same function that gives the day on the page. The condition of older entries does not depend on the period.
- **`base`.** `isInSection` with `/settings` marks the menu in every tab. `aria-current="page"` still compares with `href`, so it is right on Company and `true` on the others.
- **What leaves and stays.** `requirePermission` is used by `src/server/products/service.ts:64`. `getSellerPermissions` is used only by the page that leaves. Only the audit uses `showAllMonths` and the null month.
- **Webhook text.** Only `src/server/webhooks/schema.ts:13` and `tests/server/webhooks/schema.test.ts:5` have it, so the condition in §5.0 is true for that file.
- **Website.** The installed Zod (4.6.7) refuses `http:example.com` when the protocol is `/^https?$/`, as the database does.
- `SG042` and `SG043` are free: the last code in use is `SG041`.

**Not proven, because the database is down:** that the migration and the rollback run; the plan of `audit_entries` with the four conditions; the repeated midnight of `America/Havana`; `SG042` with its detail through the API; the five checks of the company; and the policies for a seller. §5.1 to §5.3 cover them, except the rollback and the plan, which the implementer should run once and report.

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C1 | RESOLVED | §3.5 "Editing" and "Saving"; §5.8 step 3. An effect of the new refresh is in C13 |
| C2 | RESOLVED | §3.8 names the eight forms; §5.8 step 5a. Several forms in one dialog are in C12 |
| C3 | RESOLVED | §3.2 and §3.3 agree with the code |
| C4 | RESOLVED | `~*` in §3.1 b, empty text in §3.4, the digit in story D4b |
| C5 | RESOLVED | §3.1 d and §5.3 |
| C6 | RESOLVED | §3.9. One case left, in C14 |
| C7 | RESOLVED | §3.1 c, "Saving" in §3.5, and §5.1 |
| C8 | RESOLVED | §3.11 and §5.0 |
| C9 | RESOLVED | §3.6: `getMembers` gives the text |
| C10 | RESOLVED | §3.2: the link goes to `/settings/company` |

### Findings

#### C11 — MEDIUM (Accuracy, requirement covered) — correction — The dialog of a product does not follow D11
D11 speaks of every dialog with something typed, and AC21 of every dialog. `ProductDialog` uses `DialogContent` with `onOpenChange={setOpen}` (`settings/products/product-forms.tsx:143-155`): a click outside loses a new product, and Escape closes it while it is saving, so a refusal such as a repeated code is never seen. §3.3 says that nothing else changes in the list, and §3.8 gives `FormDialogContent` to "the new dialogs". Step 5a of §5.8 would fail there.

**Fix:** `ProductDialog` uses `FormDialogContent`, and `ProductForm` gets `onPendingChange`. Say it in §3.3 and add the form to the list of §3.8.

#### C12 — LOW (Completeness) — correction — Several forms in one dialog
The dialog of the webhook has the form of a new token and one for each token, and the one of the TV has three. If all of them set the same true or false, a form that ends or leaves says "not busy" while another is still saving, and Escape could close the dialog before the new token appears. It takes two actions in a row. React may end both together, but the spec should not depend on that.

**Fix:** say in §3.8 that the dialog is busy while any of its forms is, for example with a count.

#### C13 — LOW (Completeness) — correction — The refresh after an error can change the month or the list
- Goals opens without a month in the address, which means the current one. If the month ends while someone edits, the save gets `SG003`, the refresh of the page brings the next month, and `key={orgId + month}` starts the card again. What was typed and "This month is closed" disappear, and another month is shown without a reason.
- The copy has "the saved values", but not which lines exist. With the sellers of the new props, someone who joined meanwhile would be a line without `before`.

**Fix:** keep the message, for example by having the action go to `?month=` of the edited month after `SG003`, or do not refresh in that case and let "Cancel" do it. Say that the copy includes the list of sellers.

#### C14 — LOW (Completeness) — correction — A typed day before 2000
Someone who types "26" as the year gets the year 0026, and `min` does not stop it, because "Apply" is not a submit. `readPeriod` ignores a day outside 2000 to 2099, and the search would use the last 30 days without a word. "Apply" lists three cases that keep the panel open, and this is not one.

**Fix:** "Apply" keeps the panel open whenever `readPeriod` would ignore the days. An incomplete field has an empty value, so it is told apart by `validity.badInput`.

### Security
No change since round 1. The new parts add no way in: the SQL function of the audit still checks the role first, `base` only marks the menu, and `before` comes from the browser but only chooses which lines are sent, while the database checks the result.

### What is good
- The spec says why the copy must not follow the new props, so the reason will not be lost in the code.
- The two approximate limits and the two exact ones keep the index and the right day.
- The tests grew with each correction, including the second save after a refusal and the answer held back.

## Round 3 — 2026-12-31 — spec rev. 3

**Verdict:** APPROVED (weighted average 4.55) · **Conformance with the story:** CONFORMANT

C11 to C14 are resolved, and nothing is open at HIGH or MEDIUM. Two LOW are new, both about how to carry out what the spec already asks: how the forms report to the count (C15), and how to see the plan of a query inside a function (C16). Neither needs the user or another round.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC has an FR and a test, and D11 now reaches every dialog of the tabs |
| Completeness | 25% | 4 | Tests, files, risks and rollback are there; the check of the plan needs its method (C16) |
| Consistency | 20% | 4 | The count and the pattern that the forms are told to copy do not fit together as they are (C15) |
| Feasibility | 15% | 5 | The approach works with the code and the installed versions, by reading |
| Alignment | 15% | 5 | Rules in `src/server/` and in the database, Zod, new migration, grants, no new dependency |

### Traceability (story → spec → test)
Only the rows that changed. The others stay as in rounds 1 and 2.

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D8, AC12a | FR-2, §3.3, §3.8 | 5.8, steps 4 and 5a | Covered |
| D6d, D6g, AC10 | FR-7, "Editing" and "Saving" | 5.1, 5.5, 5.8 step 3 | Covered, also when the month ends while editing |
| D11, AC21 | NFR-3, §3.8 | 5.8, step 5a | Covered; the way to count is in C15 |
| D12b, D12c, AC18 | FR-11, `period-field.tsx` | 5.4, 5.8 step 6 | Covered, also for a year outside 2000 to 2099 |

Nothing in the spec is missing from the story, and the numbers of the ACs are the same in both.

### Check against the code
Everything below is by reading. Docker is down, so no SQL ran.

- **Dialog of a product.** On success it closes with its own `setOpen(false)` (`settings/products/product-forms.tsx:165-168`), not through `onOpenChange`, so `isBusy` does not stop the normal closing. Archive and restore have no dialog and need nothing.
- **Forms of §3.8.** The nine forms are all that save inside a dialog of Settings. `EndTvLinkForm` leaves the page when the link ends, and the cleanup of its effect gives its place back.
- **No refresh after `SG003`.** Next.js 16.5.3 skips rendering the page when an action revalidates nothing (`action-handler.js:975`, `:1008`), so the message and the fields stay. "Cancel" then shows the values from before the month ended, still with "Edit goals", and another save gets the same message. This is acceptable: nothing is written, and any navigation corrects it.
- **Refresh after `SG004` and `SG042`.** `set_goals` checks the month first, so these errors mean that the month was still open, and the refresh keeps it. The copy has the sellers too, so nobody becomes a line without `before`.
- **"Apply".** The cases that it refuses are the ones that `readPeriod` ignores, plus the incomplete field. One day alone, swapped days and an end after today are accepted in both.
- **§6.** The rollback and the plan are the two checks that no test covers, as round 2 asked. The check of AC14 on a seeded database is in §5.2.

**Not proven, because the database is down:** the same list as in round 2. The implementer must run all of it before the delivery.

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C1 to C10 | RESOLVED | Round 2; the corrections of rev. 3 did not undo them |
| C11 | RESOLVED | §3.3 sends the dialog of a product to §3.8, which lists `ProductForm`; §5.8 step 5a names it |
| C12 | RESOLVED | §3.8, `useBusyCount()`; §5.8 step 5a has two forms saving at once. A detail is in C15 |
| C13 | RESOLVED | §3.5: no refresh after `SG003`, and the copy has the sellers |
| C14 | RESOLVED | §3.9: "Apply" refuses whatever `readPeriod` would ignore, and incomplete fields |

### Findings

#### C15 — LOW (Consistency, no contradiction between sections) — correction — The pattern of `RecordSaleForm` breaks the count
§3.8 tells the forms to call `onPendingChange` "as `RecordSaleForm` does". That form calls it with `false` when it appears, and again with `false` in every cleanup (`sales/sales-forms.tsx:54-58`). This is harmless for a true or false, but a count that adds one for `true` and takes one for `false` goes below zero as soon as the dialog opens. With several idle forms, one that is saving does not bring it above zero, so Escape would close the dialog, which is what C12 wanted to avoid. Step 5a of §5.8 would show it.

**Fix:** say that each form reports only while it is saving: the effect does nothing when `pending` is false; otherwise it calls `onPendingChange(true)` and its cleanup calls `onPendingChange(false)`. Each `true` then has one `false`, which serves the count and the single form. The function that `useBusyCount()` gives must be the same in every render, because the effect depends on it.

#### C16 — LOW (Completeness) — correction — `explain analyze` does not show the plan inside `audit_entries`
§6 asks for `explain analyze` of the search by period. `audit_entries` is in `plpgsql` (`20270101120000_audit.sql:108-177`), so explaining a call to it shows only a "Function Scan" with its time, and not if the index is used.

**Fix:** explain the query of the function on its own, with the values in place of the parameters, or use `auto_explain` with `log_nested_statements` in that session. The time of the call itself is also worth reporting.

### Security
No change since round 2. The corrections of rev. 3 are in the browser, in when an action refreshes the page, and in the checks before the delivery. The rules of access, the grants, the policies and the rollback are the same, and the rollback is only in the spec.

### What is good
- "Apply" is defined by what `readPeriod` ignores, so the two cannot drift apart.
- The spec says why `SG003` does not refresh, which would otherwise look like something forgotten.
- What was not proven while planning is written down, with who proves it and how.
