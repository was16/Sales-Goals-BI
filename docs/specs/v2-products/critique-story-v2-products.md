# Critique — Story V2 (Products and new sale)

## Round 1 — 2026-12-31 — story rev. 1

**Verdict:** NO-GO — score 8/10
The scope matches the request and the accepted split, the four answers of the user are in the decisions, and most of the reading of the code holds. Two points need the user: the story leaves out half of a permanent rule, telling owners and managers about attempts (C1), and D5 creates sales with every unit returned but money left, which nobody has decided how to count (C2). Two more gaps change behavior and need a correction (C3, C4). The rest is LOW.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | Yes | Some decisions have no AC (C8) |
| 4 | Scope IN and OUT | Yes | §6 separates V3 and V4 |
| 5 | Dependencies | Yes | V1, merged at `0cdf930` |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | Missing: the effect of D5 on the number of sales (C2), and the old functions staying callable (C4) |
| 9 | Definition of done | Yes | AC18 and the manual test |
| 10 | Aligned with the request and docs | No | The rule about attempts is quoted only in part (C1) |

### Findings

#### C1 — HIGH — user decision — Attempts are blocked, but nobody is told
- **Problem:** the permanent rule of the user has two halves: block on the page and in the database, and "se alguem tentar deve bloquear a avisar q teve a tentativa". D21 quotes only the rule about Settings, and AC2 only says that the call "is refused". Nothing in the story records an attempt or says why it does not.
- **Evidence:** the only attempt recorded today is `tv.amounts_refused` (`src/server/audit/schema.ts:18`), and the notice only counts that action (`20270101120000_audit.sql`, `tv_attempts`). Refusals elsewhere raise 42501 (`20261227120000_sales_and_permissions.sql:114-116`, `:216-218`), and an exception undoes whatever the same call wrote. So this does not come for free: the functions would have to record and return a refusal instead of raising. A direct write to a table is refused by Postgres before any code runs, as S5a already accepted (its R2).
- **Question for the user:** "When a seller tries to change the products by calling the database directly, it is blocked. Should owners and managers also be told, as with the TV link?"
  - (a) Yes, in V2, for the functions of products: the attempt goes to the audit log and to the notice.
  - (b) Yes, but in a story of its own that covers every blocked action (products, settings, goals, permissions, recording for another seller). V2 only blocks.
  - (c) No: for signed-in members, blocking is enough.
- **Then:** add a decision and an AC, or an entry in §6 with the user as the source. With (a), also say which attempts count (only members, or strangers too), and the limit of one record a minute.

#### C2 — MEDIUM — user decision — Every unit returned for less than its value
- **Problem:** D5 lets the amount of a return be lowered. A sale of 2 × 100.00 can have both units returned for 150.00. The story does not say:
  1. if that sale still counts as a sale. The rule in the database is by amount: `having sum(r.amount) = s.amount` (`20261230120000_working_days.sql:365`, `20261231120000_tv_mode.sql:116`). With nothing changed, it counts in the ranking by number of sales and on the TV, although every product came back. Today that only happens when someone chose to return a part.
  2. what happens to the 50.00 left. AC10 asks for units "not returned yet", and there are none, so the money can never be returned. But `canReturn` is `leftCents > 0` (`src/server/sales/view.ts:49`), so the page would still offer a form with nothing to choose, and "Amount left" would show 50.00.
- **Question for the user:** "All the products of a sale came back, but the customer got less money than they paid. Does it still count as a sale in the ranking and on the TV?"
  - (a) No: with every unit back, it leaves the count, and no other return is possible. The money kept stays in the net.
  - (b) Yes: it only leaves the count when all the money was returned, as today.
- **Then:** add the decision and an AC with this example, and say that the form disappears when no units are left. With (a), `dashboard` and `tv_numbers` change, so D9 ("do not change"), AC15 ("keep their rules") and the tasks must say so, and `test:parity` needs the case. Sales without products (D15) keep the rule by amount in both options.

#### C3 — MEDIUM — correction — How the webhook compares codes is not defined
- **Problem:** D12 makes codes unique without distinction between capital and small letters, but no decision says if the webhook finds `PLAN-6M` when it gets `plan-6m`. One reading records the sale and the other answers 422. D17 has the same doubt when it compares the code that the sale kept: the same delivery could be a duplicate or a 409.
- **Evidence:** the existing code lookup is exact (`c.code = record_webhook_sale.seller_code`, `20261228120000_sales_webhook.sql:220`), so copying it gives the strict reading without anyone choosing it.
- **Also in D17:** D14 allows the same product twice "with different prices", but does not say if the same product with the same price twice is refused, kept as two lines or added up. This decides if `A × 1, A × 1` equals `A × 2` in a repeated delivery.
- **Correction:** state both rules in D13, D14 and D17, and add one example of each to AC12 or AC13. Ignoring case in both places is the reading that agrees with D12.

#### C4 — MEDIUM — correction — The old functions must stop existing
- **Problem:** R2 and the tasks speak of "new versions" of `record_sale`, `return_sale` and `record_webhook_sale`. In Postgres, a function with other arguments is a second function, and the old one stays, with its grants. A seller could then call `record_sale(organization_id, amount, seller_id)` directly and record a sale without products, and `anon` could do the same through the old webhook function. This breaks AC8 and AC12.
- **Evidence:** the grants are by signature (`20261227120000_sales_and_permissions.sql:527-529`, `20261228120000_sales_webhook.sql:304-306`). The isolation test lists the functions open to `anon` by name (`tenant_isolation.test.sql:287-292`): a second version with the grant would show there as a repeated name, but nothing similar checks `authenticated`.
- **Correction:** say in the migration task that the old signatures are dropped, and add to AC8: "the previous versions of the three functions no longer exist". The rollback has to bring them back.

#### C5 — LOW — correction — The total of a sale has no limit in the decisions
- **Problem:** D14 limits quantity and items, but gives no maximum or number of decimals for a price, and no maximum for the total. 50 items × 9,999 units passes the limit of `sales.amount` with a price above about 20,000.
- **Evidence:** `numeric(12, 2)` (`20261227120000_sales_and_permissions.sql:17`) and `check_amount`, up to 9999999999.99 (`:134-136`). Today that error is tied to the field `amount` (`src/server/webhooks/service.ts:19-20`), which leaves the payload.
- **Correction:** in D14, prices have up to two decimals and up to 9,999,999,999.99, and so does the total. Say where the error of the total appears, in the form and in the webhook.

#### C6 — LOW — correction — The answer of the webhook should name the code
- **Problem:** the user chose to refuse "saying which code does not exist". D7 and AC12 say "which item".
- **Evidence:** the database cannot put the code in its message, because Postgres logs it (`20261228120000_sales_webhook.sql:115`), but it can give the position of the item, and the server has the payload. Also, `payloadErrors` only keeps the first part of the path (`src/server/webhooks/schema.ts:47`), and `Object.fromEntries` keeps one problem per name, so every error of an item would become a single `items`.
- **Correction:** AC12: the answer has the position, the field and, for an unknown or archived product, its code. Show the shape of `fields` in the story or leave it explicitly to the spec.

#### C7 — LOW — correction — Findings of §2 that do not match the code
- "A sale leaves the number of sales of the dashboard when the whole amount was returned": only in the ranking by number of sales (`src/server/dashboard/view.ts:57`) and in TV mode (`20261231120000_tv_mode.sql:124-125`, `:132`). The cards of the dashboard show every sale (`view.ts:38`, `progress-card.tsx:86`). C2 depends on this. The finding also has no reference.
- The list of pgTAP tests that call `record_sale` is wrong. They are sales, isolation, settings, TV mode and **webhook**. Permissions and dashboard do not call it: `dashboard.test.sql` inserts into `sales` directly, and so do parts of the sales, isolation and TV tests and `tests/db/tv-parity.sql:177`. This matters for the spec: a rule in the table that requires items would break them, and D15 needs sales without items anyway.
- The rule about messages is at line 115 of `20261228120000_sales_webhook.sql`, not 113.
- `cancel_sale` and `cancel_return` are not mentioned. Their signatures stay, but AC10 (canceling gives the units back) depends on the second one.

#### C8 — LOW — correction — Decisions without an AC
- D22: no AC says what happens with product 1,001.
- D16: the currency can still change with products and no sales, and the form has the note. Only a task mentions it.
- D11: returning a sale whose product was archived later.
- D23: the demo has products, and its first sales have none. The decision also does not mention the returns of the demo, which today have random amounts (`scripts/generate-seed.ts:187`) and now need units that agree with them.
- **Correction:** one line for each, in the existing ACs.

#### C9 — LOW — correction — Small gaps in the products
- D6 creates a code when it is left empty on creation. Say what an empty code does when editing: keep the current one, create another or show an error.
- D18 and AC14 show prices before and after, but D16 lets the currency change later. The payload has to keep the currency of that moment, as sales and goals do (`src/server/audit/schema.ts:40`, `:50`), or old entries would show the wrong one.
- AC10 says "the units of each product", but D14 allows the same product twice with different prices. The return has to choose the line of the sale, because the value depends on it.
- AC16 needs a product of the organization for the example call. Say what the Integrations page shows without active products. It uses a placeholder when there are no sellers (`integrations/page.tsx:18`).

### What is good
- The four answers of the user are recorded as such, and proposals are marked as proposals.
- D9 and D10 keep the result of closed months safe: the total stays in `sales.amount`, and a sale keeps the name, code and price of its moment.
- D15 is honest about past sales, and keeps their returns working.
- D17 thinks about repeated deliveries after a product is renamed or archived, which is easy to miss.
- D22 found a real limit (`supabase/config.jsonc:20`) before it could hide products.
- No new dependency is needed for the dialog: `radix-ui` is already installed and used by `alert-dialog.tsx` and `sheet.tsx`.

## Round 2 — 2026-12-31 — story rev. 2

**Verdict:** GO — score 10/10
All nine findings of round 1 are resolved. The reading of the user's answer about returns is faithful, and it works with the SQL of the dashboard and of TV mode as it is. What is left is LOW: four clauses to add to existing decisions and ACs, and one point to confirm with the user when the story is approved.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | Yes | AC10a has numbers; small gaps in C10, C11 and C13 |
| 4 | Scope IN and OUT | Yes | §6 now has D21a and the fees |
| 5 | Dependencies | Yes | V1, merged at `0cdf930` |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R4 covers the old functions |
| 9 | Definition of done | Yes | AC18 and the manual test |
| 10 | Aligned with the request and docs | Yes | The rule about attempts has a decision of the user (D21a) |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D21 has both halves of the block, D21a records the user's choice, §6 leaves the notice out, and the task of the brief includes the new story |
| C2 | RESOLVED | D5, D5a, D5b, AC10 and AC10a. See the check below |
| C3 | RESOLVED | D13 (`plan-6m` finds `PLAN-6M`), D14 (lines are never joined), D17, with examples in AC12 and AC13 |
| C4 | RESOLVED | AC8, the migration task (dropped, and brought back by the rollback) and R4. The new `return_sale` still needs a rule: C10 |
| C5 | RESOLVED | D14 limits the price and the total to what `numeric(12, 2)` holds; AC5 and AC12 say where the error appears |
| C6 | RESOLVED | D7 and AC12 have the position, the field and the code. Leaving the shape to the spec is explicit |
| C7 | RESOLVED | §2 matches the code: `view.ts:57` and `:38`, `sales_webhook.sql:115`, the five pgTAP files that call `record_sale`, and `cancel_sale` and `cancel_return` |
| C8 | RESOLVED | AC1 (D22), AC10 (D11), AC15 (D23), AC15a (D16) |
| C9 | RESOLVED | D6, D18, AC10 ("each line of the sale"), AC14, AC16 |

**Check of D5, D5a and D5b**
- *Faithful:* "se um venda for devolvida parcial conta, e o produto devolvido/cancelado sai" is D5 and the end of D5a. "se for completo n tem produdo nem venda, idependente se o valor n foi completo" is D5a. "esses 50 n deveria ser retido, nem contato, a n ser q é mult" is D5b: the difference counts nowhere and is only shown as a fee. The name "fee" is marked as a proposal.
- *Works with the SQL:* the amount of a return is the full value of its units (D9). Prices have two decimals and quantities are whole (D14), so the returns of all the units add up exactly to `sales.amount`. That is what `having sum(r.amount) = s.amount` looks for (`20261230120000_working_days.sql:365`, `20261231120000_tv_mode.sql:116`), also when the units came back in several returns. The net, the charts, `sales_total` and `canReturn` (`src/server/sales/view.ts:49`) use the same amount, so they agree too.
- *A refund of zero is possible:* `sale_returns.amount` must be above zero (`20261227120000_sales_and_permissions.sql:33`), and it still is, because it has the value of the units and not the refund.

### Findings

#### C10 — LOW — correction — The two ways to return must not mix
- **Problem:** D15 keeps returns by amount for sales without products, so the new `return_sale` accepts both an amount and units. No AC says that the database refuses an amount for a sale with products, or units for one without. If it accepted the first, a direct call could take money out of a sale without saying which units came back, against D5, and then the units left would no longer match the amount left.
- **Evidence:** AC8 only covers the old signature, and AC10 and AC11 only describe the form.
- **Correction:** add to AC10 or AC11: "a sale with products is never returned by amount, nor one without products by units, also with a direct call". Also add to AC10 that the refund can be zero (D5b).

#### C11 — LOW — correction — Who reads the products of a sale has no AC
- **Problem:** §2 says that everyone sees the products "of the sales that they already see", but D21 and AC3 only talk about the list of products. The items of sales and of returns are two more tables of the tenant, and their prices give away the amounts of the sales of other sellers.
- **Evidence:** the returns already follow the policy of their sale (`20261227120000_sales_and_permissions.sql:547-552`), so the pattern exists.
- **Correction:** add to D21 and AC3: "a seller reads the items only of their own sales and returns, also with a direct query, and also without permission to record sales; nobody reads those of another organization".

#### C12 — LOW — user decision — The dashboard still shows the number of a sale that came back in full
- **Problem:** the user wrote that with everything back "n tem produdo nem venda" and "a venda n conta". D5a applies it to the ranking by number of sales and to the TV, which is what the question was about. The cards and the lines of the ranking keep showing it: "Sold 500.00 (1 sale) · Returned 500.00 (1 return)".
- **Evidence:** `src/server/dashboard/view.ts:38`, `progress-card.tsx:86`, `dashboard/page.tsx:162-164`. §2 says so, but no decision does.
- **Question for the user:** "On the dashboard, a sale that came back in full appears as 1 sale and 1 return, and the net is zero. Keep it like this?"
  - (a) Yes, as today: the card shows what was sold and what came back, each with its number (recommended; nothing changes).
  - (b) No: the number of sales on the cards leaves those sales out, as in the ranking. This changes `view.ts`, and D9 and AC15 have to say so.
- **Then:** write the answer in D5a. It does not block the spec: the story already has a defined behavior, (a).

#### C13 — LOW — correction — The name of a product has no limits
- **Problem:** D13 and D14 give the limits of the code, quantity and price, but not of the name, and AC1 tests "invalid values".
- **Evidence:** the other names have them: 1 to 80 characters for a calendar date, 2 to 80 for an organization, without spaces around (`20261230120000_working_days.sql:24`, `20261224120000_accounts_and_organizations.sql:15`).
- **Correction:** add to D12 or D14: 1 to 80 characters, without spaces at the ends. Without the second part, "Plan" and "Plan " would pass as two names.

#### C14 — LOW — correction — One rule of D17 has no AC
- **Problem:** a repeated delivery of a sale from before this version is compared by seller and total, because it has no lines. AC13 does not test it.
- **Correction:** add to AC13: "a sale from before this version is found by seller and total, and another total answers 409".

### What is good
- Counting the units at their full value solves the question of the user without touching the SQL of closed months, the dashboard or the TV.
- AC10a turns the answer of the user into numbers that a test can copy, for the whole and for the partial return.
- D17 compares with what the sale kept, so a code that later goes to another product does not break a repeated delivery.
- The decisions, ACs, tasks and risks of the old functions now agree with each other.
