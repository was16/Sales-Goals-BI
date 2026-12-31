# Story — Products and new sale (V2)

> **Status:** Implemented (2026-12-31), tested by the user, pull request pending. [Validation](validacao-v2-products.md): APPROVED in round 3. Rev. 4: the user tested it and asked for sales without quantities. Rev. 3, analysis: GO in round 2, 10/10. [Spec](spec-v2-products.md) approved in round 2, score 4.8
> **Branch:** `feat/v2-products` (created on the user's request, from `main` at `0cdf930`)
> **Original request:** "fiz o merge, pode iniciar-demanda V2 na branch nova". From the review of the prototype: "sales - muito bom, … produto/serviço … qual seu produto/serviço é mais vendido" and "pode ter mais de um produto na venda, exigir no webhook tbm se n qm faz td no webhook n tem dado de produtos vendidos". From the brief, V2: "Owner/manager keeps a list of products and services in Settings, with a name and a price, without stock. A sale has one or more products. Their prices fill in but can change. A seller records only for themselves; owners and managers choose the seller. The webhook also requires the products."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — three new tables, new contracts for recording a sale, returning it and the webhook, and a new seed.

---

## 1. Objective

A sale today is only an amount, so nobody can tell what the team sells. With this story, owners and managers keep a list of products and services, and every new sale says which ones were sold, and at what price, also when it comes from the webhook. Returns say what came back.

V3 uses this data to show the best-selling products on the dashboard.

## 2. Findings

**Recording a sale**
- `record_sale(organization_id, amount, seller_id)` is the only way to record one by hand (`supabase/migrations/20261227120000_sales_and_permissions.sql:200-247`). Clients cannot write to the tables. A seller already records only for themselves, and owners and managers have to choose a seller (`:211-227`).
- The form sends one amount (`src/app/org/[orgId]/sales/sales-forms.tsx:7-50`), validated by `recordSaleSchema` (`src/server/sales/schema.ts`). `parseForm` reads each field once (`src/server/form.ts`), so a list of products needs its own shape.
- `sales.amount` feeds the dashboard, the ranking, the charts and TV mode, always in SQL (`20261230120000_working_days.sql:338-360`, `20261231120000_tv_mode.sql:91-112`), and also `sales_total`. While it stays the total of the sale, none of them changes.

**Returns**
- `return_sale(organization_id, sale_id, amount)` accepts any amount up to what is left, from the day after the sale (`20261227120000_sales_and_permissions.sql:289-330`). The form fills in the amount left (`sales/[number]/sale-forms.tsx`).
- A sale whose whole amount was returned leaves the count only in the ranking by number of sales (`src/server/dashboard/view.ts:57`) and in TV mode (`20261231120000_tv_mode.sql:107-125`). Both compare the sum of the returns with the amount of the sale (`having sum(r.amount) = s.amount`, also in `20261230120000_working_days.sql:365`). The cards of the dashboard show every sale (`view.ts:38`).
- The page offers a return while there is an amount left (`src/server/sales/view.ts:49`). `cancel_sale` and `cancel_return` keep their arguments.

**Webhook**
- `record_webhook_sale` receives `external_id`, `seller_code`, `amount` and `currency` (`20261228120000_sales_webhook.sql:171-279`). `webhookSaleSchema` refuses any other field, and the body has a limit of 10 KB (`src/server/webhooks/schema.ts`, `handler.ts:7`).
- A repeated `external_id` returns the original sale if the seller and the amount are the same, and 409 if not (`20261228120000_sales_webhook.sql:228-237`).
- The database never puts arguments in its messages, because Postgres logs them (`:115`).

**Audit**
- `sale.recorded` and the other actions of sales have the amount in the payload. The page explains each action by its payload, and shows the technical name of one that it does not know (`src/server/audit/schema.ts`, `view.ts`).

**Settings**
- One page for owners and managers (`src/app/org/[orgId]/settings/page.tsx`), checked again on the server by `requireManager` and in the database by `private.lock_organization`.
- The currency can only change while there are no goals or sales (`20261230120000_working_days.sql:266-290`).

**Demo data and tests**
- `scripts/generate-seed.ts` gives each sale a random amount. `supabase/tests/dashboard_seed.test.sql` compares the dashboard with fixed numbers of that data.
- The pgTAP tests of sales, isolation, settings, TV mode and the webhook call `record_sale` with an amount. Those of the dashboard, part of the others, and `tests/db/tv-parity.sql` insert into `sales` directly, without products.
- The returns of the demo have random amounts too (`scripts/generate-seed.ts:187`).
- The API returns at most 1,000 rows (`supabase/config.jsonc:20`).

**Roles affected:** owners and managers get the list of products. Sellers who can record sales choose from it, and never reach its settings. All of them see the products of the sales that they already see. Non-members see nothing.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | Owners and managers keep a list of products and services: a name, a price and a code. No stock, no categories | Request | user, 2026-12-31 (code: D6) |
| D2 | A sale has one or more products, each one once, with its price and **without a quantity**. The price of the list fills in and can be changed | Products are like services: the app is for companies that sell services. "esse dash n é pra ter quantidade, o roduto é tipo um servico" | user, 2026-12-31 |
| D2a | A product counts as sold once for each sale that has it. V3 finds the best-selling ones this way | "o produto mais vendido vem da quantidade de vendas qu e esse produto esta" | user, 2026-12-31 |
| D3 | Any seller who can record sales can change the price, without a limit. The sale shows the price of the list next to a price that is different | The user chose it over a permission of its own | user, 2026-12-31 |
| D4 | A seller records only for themselves, and sees their own name instead of a choice. Owners and managers choose the seller | Request; already the rule in the database | user, 2026-12-31 |
| D5 | A return says which products of the sale came back. They leave the sale at their full price. V3 can then take them out of the best-selling products | "o produto devolvido/cancelado sai" | user, 2026-12-31 |
| D5a | With every product back, the sale no longer counts in the ranking by number of sales nor on the TV, whatever the customer got back. With some of them back, it still counts | "se for completo n tem produdo nem venda, idependente se o valor n foi completo" | user, 2026-12-31 |
| D5b | The refund fills in with the value of those products, and can be lowered down to zero, never raised. The difference is recorded as a fee and shown with the return, and counts nowhere: not in the net, the goals, the ranking, the charts or the TV | "esses 50 n deveria ser retido, nem contato, a n ser q é mult ou algo assim mas a venda n conta pq foi perdida" | user, 2026-12-31; recording it as a fee: technical proposal |
| D6 | The webhook identifies a product by a code that owners and managers choose, for example the one of the other system. Left empty when creating, the app creates one. When editing, it cannot be empty | Nobody has to translate codes | user, 2026-12-31 (editing: technical proposal) |
| D7 | The webhook refuses a sale with an unknown or archived product: 422, with the position of the item and its code | A typing mistake in the other system must not create products | user, 2026-12-31 |
| D8 | The webhook takes `items`, each with `product_code` and `price`, both required. `amount` leaves the payload: the total is the sum | One source for the total. The price is explicit because money from another system must not depend on the list | technical proposal; requiring products: user, 2026-12-31 |
| D9 | `sales.amount` stays, and the database works it out from the products. The amount of a return stays too, and is the full value of its products (D5) | The rules of the dashboard, TV mode and totals do not change. The cards still show a sale returned in full as one sale and one return, with a net of zero, as today: with every product back, the returns add up to the sale, which is what they already look for (D5a) | technical proposal |
| D10 | A sale keeps the name, the code and the price of the list that each product had at that moment | Renaming a product or changing its price never changes a past sale | technical proposal |
| D11 | A product is archived, never deleted. An archived one cannot be sold, and can be restored. Returns of past sales still work | Past sales refer to it | technical proposal, from the prototype |
| D12 | Name and code are unique in the organization, without distinction between capital and small letters, also among archived products | Two equal names in the list could not be told apart | technical proposal |
| D13 | A name has 1 to 80 characters, without spaces at the ends or control characters. A code has 1 to 40 letters without accents, digits, dots, hyphens or underscores. It can be changed: past sales keep theirs (D10). The webhook ignores capital letters: `plan-6m` finds `PLAN-6M` | Safe in any other system, and the same reading as D12 | technical proposal |
| D14 | Prices are greater than zero, with up to two decimals, up to 9,999,999,999.99, and so is the total. A sale has 1 to 50 products, and the same one cannot be in it twice | Clear limits. Counting sales by product (D2a) needs each one once. Two of the same service in one sale go in one price, or in two sales | technical proposal, from D2 |
| D15 | Sales recorded before this version have no products, and nobody can add them. Their page says so, and they are returned by amount, as today | Their products are not known, and sales never change | technical proposal |
| D16 | The price list does not lock the currency. The numbers of the prices stay when it changes, and the form says so | Otherwise one product created before choosing the currency would lock it for good. Sales and goals still lock it | technical proposal |
| D17 | A repeated `external_id` returns the original sale if the seller and the products are the same, in any order. Products are compared by the code (without capital letters) and the price that the sale kept. Otherwise 409. A sale from before this version is compared by seller and total | Repeating a delivery stays safe, also after a product is renamed or archived | technical proposal |
| D18 | Creating, changing, archiving and restoring a product go to the audit log, with a subject of their own in its filter. The entries keep the currency of that moment. Recorded sales and returns also list their products there, and a return its fee | Project rule: every write is logged. The currency can change later (D16) | technical proposal |
| D19 | The list is a page inside Settings, reached by a link on the Settings page, with a dialog to create and edit. V4 turns it into a tab | The Settings page is already long | technical proposal, from the prototype |
| D20 | The form of a new sale stays on the Sales page | V3 moves it to a dialog, together with the new list of sales | user, 2026-12-31 (split) |
| D21 | Everyone who can record sales can read the products, and nobody else. Sellers cannot write to them, on the page or with a direct call to the database | The form needs them. "saller n deve ter acesso a pagina de settings, nem visual nem pela api"; "o bloqueio deve ser sempre em ambos os lugares" | user (rule); technical proposal |
| D21a | A blocked attempt of a signed-in member is not announced yet. It gets a story of its own, which covers every blocked action: products, sales, goals, permissions and settings | Today none of them announces it, and it needs another design of the functions | user, 2026-12-31 |
| D22 | An organization has at most 1,000 products, archived ones included | The API returns at most 1,000 rows, so more would disappear without notice | technical proposal |
| D23 | The demo gets products, and its sales and returns are generated from them, so the amounts change. The first sales of the demo stay without products, to show D15. One return has a fee | The demo has to show the feature | technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** Owners and managers create a product with a name, a price and an optional code, edit it, archive it and restore it. Invalid values, an empty code when editing, and a name or a code already used (D12) show an error in the field. Product 1,001 is refused with a message (D22).
- [ ] **AC2** Given a seller or a non-member, the page of products is a 404, and a direct call to the database that creates, changes, archives or restores a product is refused.
- [ ] **AC3** Given a seller without permission to record sales, a direct query returns no products. Members of organization A never read or use products of B, also when recording a sale.
- [ ] **AC4** Given the form of a new sale, when a product is chosen, then its price fills in. Changing the price updates the total at once. Products can be added and removed, and at least one stays. One that is already in the sale cannot be chosen again.
- [ ] **AC5** When the sale is recorded, its amount is the exact sum of the prices, worked out by the database. A total above the limit is refused, with a message in the form. After an error, the form keeps what was typed.
- [ ] **AC6** A seller sees their own name in the form and cannot record for another one, also with a direct call. Owners and managers have to choose the seller.
- [ ] **AC7** Without active products, the form is replaced by a message, with a link to the list for owners and managers.
- [ ] **AC8** A sale with an archived product, one of another organization, no products, the same one twice, or values outside D14 is refused by the server and by the database. The previous versions of `record_sale`, `return_sale` and `record_webhook_sale` no longer exist, so nobody can record a sale without products by calling them.
- [ ] **AC9** The page of a sale lists its products with the price, and the price of the list where it was different. A later change to the product changes nothing there.
- [ ] **AC10** A return asks which products of the sale came back, among those not returned yet, also when the product was archived later. The refund fills in with their value, can be lowered down to zero, and is refused above it, also in the database. Canceling the return gives the products back. With none left, the form is not there.
- [ ] **AC10a** Given a sale of two products of 250.00 with both returned and 450.00 refunded, then the net goes down by 500.00, the sale leaves the ranking by number of sales and the TV, and the page of the sale shows a fee of 50.00. With one returned, the net goes down by 250.00 and the sale still counts.
- [ ] **AC11** A sale without products says so, and is returned by amount as today. The database refuses an amount alone for a sale with products, and products for a sale without them.
- [ ] **AC11a** A seller reads only the products of their own sales and returns, also with a direct query. Members of another organization read none.
- [ ] **AC12** The webhook records a sale with several items, and finds `PLAN-6M` with `plan-6m`. Without `items`, with an unknown or archived code, with an invalid or repeated item, or with a total above the limit, it answers 422. Each problem of an item has its position and field, and an unknown or archived code is in the message. `amount` and `quantity` are refused as unknown fields.
- [ ] **AC13** (Example of a sale from before this version: the same seller and total is a repeated delivery, another total is a 409.) Repeating a delivery returns the original sale (D17), also with the items in another order, and after the product was renamed, got another code or was archived. The same `external_id` with other items answers 409.
- [ ] **AC14** The audit page explains the four actions of products with the values before and after, in the currency of that moment, filters by them, and lists the products of new sales and returns, with the fee. Entries from before this version read as today.
- [ ] **AC15** Dashboard, ranking, charts and TV mode keep their rules, and match the new demo data in the tests. The demo has products, returns by product, one fee, and a few sales without products.
- [ ] **AC15a** With products but no goals or sales, the currency can still change, the prices keep their numbers, and the form says so.
- [ ] **AC16** The Integrations page and the README have the new payload, and the example call works with a product of the organization. Without active products, the example has a placeholder and says where to create one.
- [ ] **AC17** The new page, the form and the return work at 360, 1024 and 1440 px in both themes, with the keyboard, without sideways scrolling, and errors are tied to their fields.
- [ ] **AC18** Lint, typecheck, build, `test:db` and `test:parity` are green, with new tests for the products, the isolation, the items of sales and returns, the webhook and the audit.

## 5. Tasks

- [x] Migration, with the rollback SQL in the spec — applied locally by the agent, remotely by the user: products, items of sales and of returns, their policies, the functions of products, and `record_sale`, `return_sale` and `record_webhook_sale` with new arguments. The old signatures are dropped, and the rollback brings them back
- [x] `src/server/products/` — schema, service and actions
- [x] `src/server/sales/` — items when recording, reading and returning
- [x] `src/server/webhooks/` — new payload and errors
- [x] `src/server/audit/` — new subject, actions and sentences
- [x] Page of products in Settings, its link, and a dialog component
- [x] Form of a new sale, page of a sale, form of a return
- [x] Integrations page — example and explanation; note about prices in the form of the currency
- [x] Generated types (`npm run db:types`) and seed (`npm run db:seed`)
- [x] Tests (Vitest and pgTAP), and the existing ones that record sales
- [x] Documentation — README (features, webhook, demo data), `docs/PROJECT_BRIEF.md` (data model, roles, S3a and S3b, and the story of D21a), `docs/specs/README.md`
- [x] Manual test (spec §5)

**File List:**

- `supabase/migrations/20270102120000_products.sql` — new
- `supabase/seed.sql` — generated
- `scripts/generate-seed.ts` — changed
- `src/types/database.ts` — generated
- `src/server/field-name.ts` — new
- `src/server/form.ts`, `src/server/amount.ts` — changed
- `src/server/products/schema.ts`, `service.ts`, `actions.ts` — new
- `src/server/sales/schema.ts`, `service.ts`, `actions.ts`, `view.ts` — changed
- `src/server/webhooks/schema.ts`, `service.ts` — changed
- `src/server/integrations/service.ts`, `src/server/organizations/service.ts` — changed
- `src/server/audit/schema.ts`, `view.ts` — changed
- `src/lib/submit-with.ts` — new, moved from calendar-forms.tsx
- `src/lib/sale-lines.ts` — new
- `src/components/ui/dialog.tsx` — new
- `src/components/form.tsx` — changed
- `src/app/org/[orgId]/settings/products/page.tsx`, `product-forms.tsx` — new
- `src/app/org/[orgId]/settings/page.tsx`, `settings-forms.tsx`, `calendar-forms.tsx` — changed
- `src/app/org/[orgId]/sales/page.tsx`, `sales-forms.tsx` — changed
- `src/app/org/[orgId]/sales/[number]/page.tsx`, `sale-forms.tsx` — changed
- `src/app/org/[orgId]/integrations/page.tsx`, `src/app/org/[orgId]/audit/page.tsx` — changed
- `supabase/tests/products.test.sql` — new
- `supabase/tests/sales.test.sql`, `webhook.test.sql`, `tenant_isolation.test.sql`, `settings.test.sql`, `tv.test.sql`, `dashboard_seed.test.sql` — changed
- `tests/db/tv-parity.sql`, `tv-parity.test.ts` — changed
- `tests/lib/sale-lines.test.ts`, `tests/server/form.test.ts`, `tests/server/products/schema.test.ts`, `service.test.ts` — new
- `tests/server/actions.test.ts`, `amount.test.ts`, `sales/{schema,service,view}.test.ts`, `webhooks/{handler,schema}.test.ts`, `audit/{schema,view}.test.ts`, `integrations/service.test.ts`, `organizations/service.test.ts` — changed
- `README.md`, `docs/PROJECT_BRIEF.md` — changed
- `docs/specs/README.md`, `docs/specs/v2-products/` — changed
- Outside git: none

## 6. Out of scope

- V3: best-selling products on the dashboard, number of sales in the list of products, products and filters in the list of sales, and the new sale in a dialog.
- V4: Settings in tabs, integrations as cards.
- Telling owners and managers about blocked attempts of signed-in members (D21a): its own story.
- Reports of fees, and a fee in returns of sales without products.
- Stock, categories, taxes, discounts on the whole sale, gifts (price zero), quantities of any kind (D2), and importing products from a file.
- A limit or a permission for changing prices (D3).
- Adding products to past sales, and editing a sale.
- The list of organizations that stays open when the window narrows (known detail of V1).

## 6.1 Dependencies and risks

- Depends on V1, merged in pull request #9.
- **R1** The contract of the webhook changes: calls in the old format get a 422 → stated in the README and in the pull request. There is no production yet.
- **R2** `record_sale` and `return_sale` change their arguments, so the app of before does not work with the new database → migration and code are deployed together, the migration first.
- **R3** A product created before the currency is chosen keeps its number when the currency changes → accepted in D16, with a note in the form.
- **R4** A function left with its old arguments would stay callable → AC8 checks that it is gone.
- **R5** The numbers of the demo change, and the tests that depend on them have to be worked out again → the test keeps calculating from the text of the seed, not from the database.

## 7. Analysis resolution

**Round 1 (NO-GO, 8/10)**
- C1 → answered by the user: a story of its own (D21a, §6).
- C2 → answered by the user: D5, D5a, D5b, AC10, AC10a. Because products leave at their full value, the SQL of the dashboard and of TV mode needs no change (D9).
- C3 → fixed in D13, D14, D17, AC12 and AC13.
- C4 → fixed in AC8, the migration task and R4.
- C5 → fixed in D14, AC5 and AC12.
- C6 → fixed in D7 and AC12. The shape of the answer is left to the spec.
- C7 → fixed in §2.
- C8 → fixed in AC1 (D22), AC10 (D11), AC15 (D23) and AC15a (D16).
- C9 → fixed in D6, D18, AC10, AC14 and AC16.

**Round 2 (GO, 10/10)**
- C10 → fixed in AC10 and AC11.
- C11 → fixed in AC11a.
- C12 → the story keeps the cards of the dashboard as today (D9). The user confirms it with the approval.
- C13 → fixed in D13.
- C14 → fixed in AC13.

**Rev. 4 (after the test of the user, 2026-12-31)**
- The user asked for sales without quantities: D2, D2a, D5, D5b, D8, D14, D17, and AC4, AC5, AC8 to AC13.
