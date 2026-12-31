# Critique — Story V3 (Dashboard, list of sales and TV mode)

## Round 1 — 2026-12-31 — story rev. 1

**Verdict:** NO-GO — score 9/10
The scope matches the request and the split, the three answers of the user are in D4, D6 and D11, and the reading of the code holds. One point needs the user: D7 drops numbers of each seller that the user had asked to be always visible (C1). Two gaps change behavior: the rule of the podium can leave out the first place (C2), and the tab of returns is not described (C3). The rest is LOW.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | Gaps in C2, C3 and C6 |
| 4 | Scope IN and OUT | Yes | §6 separates V4, V5, performance and notices |
| 5 | Dependencies | Yes | V2, merged at `a5db0f5` |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 is incomplete (C8) |
| 9 | Definition of done | Yes | AC21 and the manual test |
| 10 | Aligned with the request and docs | No | D7 changes an earlier decision of the user without saying so (C1) |

### Findings

#### C1 — MEDIUM — user decision — The sold and returned amounts of each seller disappear
- **Problem:** D7 and AC9 give each seller a position, result, bar, goal and what is left. Today each one also has the sold and returned amounts and the number of sales and returns, and the net in every order. The story does not say that they leave. For owners and managers, no other page has these totals by seller: D9b keeps the total of the Sales page outside the filters.
- **Evidence:** `src/app/org/[orgId]/dashboard/page.tsx:148` and `:161-165`. S4a D4, source "user, 2026-12-27": "Sold, returned, net, percentage, and the numbers of sales and returns are always visible" (`docs/specs/s4a-dashboard/story-s4a-dashboard.md:52`, and its AC3).
- **Question for the user:** "Today the ranking shows, for each seller, how much was sold and returned, with the number of sales and returns. The new Team goals shows only the result, the goal and what is left. What happens to the other numbers?"
  - (a) They open with a click on the seller, so the screen stays clean.
  - (b) They stay always visible, in a small line, and the part gets taller. This makes AC1 harder.
  - (c) They leave the dashboard.
- **Then:** write the answer as a decision that replaces that part of S4a D4, and add it to AC9.

#### C2 — MEDIUM — correction — The podium can be without its first place
- **Problem:** D7a asks for a position and "at least one counted sale". Counted sales are the sales of the month minus the ones returned in full in it, also from earlier months (D4a). A seller with one sale of 500.00 and one old sale of 100.00 returned in full has a net of 400.00 and 0 counted sales. By net amount they can be first and still not go on the podium, which would then start at second place, with the first place in the list below.
- **Ties are also open:** equal results share the position (S4a D6), so four sellers can be first. AC9 says "the first, the second and the third", but not who takes the three places, nor which position each one shows.
- **Evidence:** `src/server/dashboard/view.ts:47-59` (value of each order) and `:81-86` (shared positions); `20261231120000_tv_mode.sql:123-125`.
- **Correction:** use a rule that always takes the start of the list. For example: "the first three of the list, in its order, whose value in the chosen order is above zero. Each shows its own position, also when shared; other ties go to the list". Add both examples to AC9.
- **Careful with the TV:** without amounts, its answer has no net, so by net amount the page cannot know whether a seller without a goal is above zero. Either the database says who goes on the podium, and D12a and AC19 mention that new field, or the rule only uses what is already sent.

#### C3 — MEDIUM — correction — The tab of returns is not described
- **Problem:** D9 creates the tab, but D9a and AC12 only describe the rows of sales. For returns, the story does not say:
  1. which columns there are, and if the day is the one of the return;
  2. if the products are the ones that came back or all of the sale. This also decides what the filter of products finds;
  3. how a canceled return appears. The filter "canceled or not" is only for sales, but canceled returns are in the list today.
- **Also missing in the rows of sales:** what a sale from before V2, which has no lines, shows as product; if the returned amount stays below the amount, as today; and if a seller still has no column of sellers.
- **Evidence:** `src/app/org/[orgId]/sales/page.tsx:123` and `:137` (column only with `sellers`), `:142-146` (returned amount), `:181-190` (returns, canceled ones included); `20270102120000_products.sql:22`.
- **Correction:** add a decision with the row and the filters of returns, complete D9a, and extend AC12. The products that came back is the reading that agrees with D5a.

#### C4 — LOW — correction — D6 opens the names of products to people who could not read them
- **Problem:** V2 D21 says "Everyone who can record sales can read the products, and nobody else". With D6, a seller without `record_sales` sees the names of up to five products per order. This follows from the answer of the user, but the story does not say it, and D9d applies the old rule on another page.
- **Evidence:** `docs/specs/v2-products/story-v2-products.md:76`; the policy at `20270102120000_products.sql:742-744`; the row "View the products" of the roles table in the brief.
- **Correction:** say in D6 or D6a that the part shows these names and amounts without `record_sales`, and that the list itself stays closed. Add it to AC7 and to the roles table.

#### C5 — LOW — correction — D9d contradicts itself
- **Problem:** "the products that the person can choose in a sale, archived ones included": an archived product cannot be chosen in a sale.
- **Evidence:** `getSellableProducts` leaves them out (`src/server/products/service.ts`, `.is("archived_at", null)`), and the database refuses them (SG030).
- **Correction:** write "every product, archived ones included, for those who can record sales". The form of a new sale must still offer only the active ones, so AC14 should say it, because both now read the same list.

#### C6 — LOW — correction — Ties and the switch of the best-selling products
- **Problem:** with counts of sales, ties are common, and D5 does not say which product comes first or which one is fifth. The story also does not say if the switch stays in the address, like the order of the sellers, or only on the screen, like the chart (AC10).
- **Correction:** define the order of ties (for example, by the other number and then by name), and include the switch in AC10 or AC9.

#### C7 — LOW — correction — The new count of sales needs its explanation
- **Problem:** after D4, a strip can say "Sold 500.00, 0 sales, Returned 500.00, 1 return". Today the page explains the rule in the order by number of sales, and the story does not say if that notice stays. D4a also replaces a decision of S4a ("The result can be negative") without saying so, and two sellers with "0 sales" can have different positions.
- **Evidence:** `dashboard/page.tsx:100-102`; S4a D3 (`story-s4a-dashboard.md:51`).
- **Correction:** say where the text "Sales returned in full do not count" appears, and that D4 and D4a replace S4a D3.

#### C8 — LOW — correction — R1 misses the permissions page of the old app
- **Problem:** between the migration and the deploy, the old app does not know the new permission. Saving the permissions of a seller there sends only the ones it knows, and the database replaces the whole list, so the new one is removed without notice.
- **Evidence:** `src/server/permissions/schema.ts` (`ALL_PERMISSIONS.filter`) and `set_seller_permissions` (`20261227120000_sales_and_permissions.sql:417-420`).
- **Correction:** add it to R1: deploy right after the migration, and do not change permissions in between.

#### C9 — LOW — correction — The mark of the goal has cases without a rule
- **Problem:** D2a divides by the working days of the month. The week always has one, but days off can fill a month, which is rare. And without a goal there is no bar for the mark.
- **Correction:** add to D2a and AC3 that there is no mark without a goal or without working days.

#### C10 — LOW — correction — Small inaccuracies
- The width of the pages is at `src/app/org/[orgId]/layout.tsx:26`, not `:27`, and `public.dashboard` ends at line 483, not 480.
- The task "the seed with the new permission" has nothing to do: a trigger gives the defaults, and the generator only writes the extra ones (`scripts/generate-seed.ts:323-325`). If the seed does not change, say so.
- The part becomes "goals of the team", but the permission and the settings of the TV call it "Ranking". Say if the label stays. If it does, a manager has to know that "Ranking" turns off the goals of the team.
- D7 keeps the orders, but does not say that it still opens by net amount.

#### C11 — LOW — correction — D1 takes the layout of the prototype as approved
- **Problem:** the user said of this screen "bem melhor mas acho que da pra ficar melhor". D1 has the user as its source and gives the prototype as the reason, but does not say what changed after that comment, or that the user saw the result. I could not find a record of it in the repository.
- **Correction:** say in D1 what answers the comment, or mark the arrangement as a technical proposal for the user to confirm with the spec.

### What is good
- D4 to D5b follow the rule that a closed month never changes, and AC4 and AC5 have numbers that a test can copy.
- D6a repeats the care of S4a: the update shows nobody what a manager had hidden.
- AC7 and AC13 ask for the block on the page and in the database, as the user requires.
- D12a and AC19 protect the hidden amounts of the TV while its layout changes.
- D16 keeps the pages from getting heavier before the stage of performance: no new query on the dashboard, and only the open tab on Sales.

## Round 2 — 2026-12-31 — story rev. 2

**Verdict:** GO — score 10/10
C1 to C11 are resolved, and the four answers of the user are in D4, D6, D7b and D11. No HIGH or MEDIUM finding is open. Two LOW corrections remain, both created by the new text. They need no answer from the user and can be fixed before the spec.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC9a needs the count of C12 |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | V2, merged at `a5db0f5` |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 now covers the page of permissions |
| 9 | Definition of done | Yes | AC21 and the manual test |
| 10 | Aligned with the request and docs | Yes | D4, D4a and D7b say which decisions of S4a they replace |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D7b has the answer of the user and replaces that part of S4a D4; AC9a tests it. What its count means is C12 |
| C2 | RESOLVED | D7a takes the first three of the list above zero in the chosen order; AC9 has the four tied sellers and the first place with zero counted sales. D12a adds true or false to the TV, and AC19 limits it. Without it, by net amount, `tv_numbers` says nothing about a seller without a goal (`20261231120000_tv_mode.sql:162-173`) |
| C3 | RESOLVED | D9f has the row and the filters of returns; D9a has the dash, the returned amount and the column of sellers; AC12 tests both tabs |
| C4 | RESOLVED | D6 and AC7. The roles table is in the documentation task, and §7 says so |
| C5 | RESOLVED | D9d and AC14 |
| C6 | RESOLVED | D5 (ties, and the switch only on the screen) and AC6 |
| C7 | RESOLVED | D4 has the text and where it goes; D4a covers the shared "0 sales"; both replace S4a D3. The notice of the ranking is in C12 |
| C8 | RESOLVED | R1 |
| C9 | RESOLVED | D2a and AC3 |
| C10 | RESOLVED | §2 cites `layout.tsx:26` and `:307-483`; §5 says that the seed does not change; D7 keeps the name "Ranking" and opens by net amount |
| C11 | RESOLVED | D1 is a technical proposal, which the user confirms with the approval |

### Findings

#### C12 — LOW — correction — The number of sales of each seller is not defined in "Team goals"
- **The numbers that open:** D7b shows "sold and returned with their counts", but D4 only changes "the strips". Today the row of a seller counts every sale, also in the order by number of sales. Read literally, a seller with 3 sales, one returned in full, has "2 sales" in their strip and "3 sales" in the numbers that open. D4 gives "the numbers agree everywhere" as its reason, so 2 is the reading that fits.
- **The list:** D7 shows the "result", and D7a speaks of the "result in the chosen order". By number of sales, the story does not say if the row and the podium show that number. If they show the net, the positions have no visible reason, because the count now needs a click.
- **The notice:** today the ranking explains the rule in that order. D4 puts the text only in the strips, and a seller with only "Ranking" has no strip.
- **Evidence:** `src/server/dashboard/view.ts:38` (`saleCount` is the raw count) and `:57` (the order takes away the full returns); `src/app/org/[orgId]/dashboard/page.tsx:100-102` and `:161-165`.
- **Correction:** extend D4 to the numbers of D7b; say in D7 what the podium and the list show in each order; keep the notice in "Team goals" for the order by number of sales. Add the count to AC4 or AC9a.

#### C13 — LOW — correction — A filter in the address that the person does not have
- **Problem:** filters stay in the address (D9), so a manager can send a filtered link to a seller. The seller has no filter of sellers, and without `record_sales` no filter of products (D9d). AC13 only covers ids of another organization. If the hidden filter still applies, the seller sees a short or empty list without the reason and without a way to clear it.
- **Evidence:** D9, D9d and AC13; `src/server/sales/service.ts:151-152` (sellers and products are only read for those who can use them).
- **Correction:** say that a filter that the person does not have is ignored, and add it to AC13. No access is at stake: RLS already limits the rows to their own sales.

### What is good
- D7a is one rule for the dashboard and the TV, and AC9 has an example for each hard case.
- D12a says why the database needs the new field, and AC19 limits what it can tell.
- D9f takes the products that came back, which agrees with the best-selling products of D5a.
- D6 opens the names of the best-selling products without opening the list, and AC7 tests it with a direct query.
- R1 now has the case that would remove a permission without notice.
