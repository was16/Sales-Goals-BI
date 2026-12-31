# Story — Dashboard, list of sales and TV mode (V3)

> **Status:** Implemented and tested by the user (2026-12-31), rev. 3. [Validation](validacao-v3-dashboard.md): APPROVED in round 1. Analysis: GO in round 2, 10/10. [Spec](spec-v3-dashboard.md) approved in round 2, score 4.4
> **Branch (proposed):** `feat/v3-dashboard`
> **Original request:** "dashboard (uma tela com barra de rolagem com dados jogados sem organizacao)"; "Sales (uma tela dificil de definir, podendo ser uma tela onde lista as vendas e o lacanemnto sendo feito por um botao nova veda onde abre o modal para lancamento)". About the prototype: "Dashboard - bem melhor mas acho que da pra ficar melhor"; "sales - muito bom, a nova venda da pra melhorar [...]"; "dar um dado importante, qual seu produto/serviço é mais vendido"; "Goals é uma informacao que deveria estar no dash". After testing V2: "o produto mais vendido vem da quantidade de vendas qu e esse produto esta". Brief, V3: "The dashboard shows the goals of the sellers and the best-selling products. TV mode gets a new layout. Recording a sale happens in a dialog. The page Goals keeps its link until V4, because goals are still set there."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — three screens change, with a new part of the dashboard in the database and a new permission.

---

## 1. Objective

The dashboard is a long column of cards that has to be scrolled to be read. The Sales page mixes a form, a search and two tables. TV mode still has the plain look from before V1.

With this story, the dashboard shows the situation of the month on one screen: the goal, today, the forecast, the sales per day, the goals of the team and the best-selling products. The Sales page becomes a list with filters, where recording a sale and seeing one happen in a dialog. TV mode gets a layout made to be read from far away.

The look comes from the prototype that the user reviewed. It stays outside the repository; this story and its spec hold what the implementation needs from it.

## 2. Findings

**Dashboard**
- `src/app/org/[orgId]/dashboard/page.tsx:46-75` puts everything in one column: up to two cards of progress, the ranking and two charts. The layout limits every page to 56 rem (`src/app/org/[orgId]/layout.tsx:26`).
- `src/server/dashboard/view.ts` works out all the numbers. The database only sends totals and versions of goals.
- `public.dashboard` (`supabase/migrations/20261230120000_working_days.sql:307-483`) returns four parts, each one null without its permission. It is security definer, because sellers cannot read the sales of others.
- The cards count every sale of the month (`:444`). The ranking by number of sales and TV mode leave out the ones returned in full (`view.ts:57`, `20261231120000_tv_mode.sql:123-126`). That difference can be negative, when a sale of an earlier month is returned in full in this one.
- The ranking has three orders and two directions, in the address of the page (`page.tsx:20-31`).
- Each chart has a table with its numbers (`page.tsx:231-261`), for people who cannot read the chart.

**Products**
- Each line of a sale has its product and its price (`20270102120000_products.sql:26-42`), and `sale_return_items` has the lines that came back. Sales from before V2 have no lines.
- Sellers only read the lines of their own sales (`:746-751`), so the numbers of the company have to come from a function.

**Permissions**
- `src/lib/permissions.ts` is the only list in the app. It must match the type `seller_permission` in the database, and says which permissions show data of others (`shows`).
- `private.grant_default_permissions` gives them to new sellers (`20261229120100_dashboard.sql:4-21`). In S4a, sellers who already existed only got the parts that showed nothing that a manager had hidden from them (`:23-38`).

**Sales**
- `src/app/org/[orgId]/sales/page.tsx` shows the form of a new sale, "Find a sale", the sales and the returns of a month. Each table has its own pages of 50 rows (`src/server/sales/service.ts:22`). There are no filters and no products in the list.
- `sales/[number]/page.tsx` has the products, the return and the canceling of one sale.
- "Find a sale" opens a sale of any month (`src/server/sales/actions.ts:66-75`).

**TV mode**
- `src/app/tv/` draws what `private.tv_numbers` returns. Its numbers are the ones of the dashboard, checked by `npm run test:parity`. With amounts turned off, the answer has none.
- The ranking changes page every 15 seconds, with 8 sellers on each one (`ranking.tsx:10-11`).

**Shared**
- `MonthNav` is the title of the dashboard, Sales, Goals and Audit.
- The user finds the app slow. Performance is the last stage, after V5; until then, pages must not get heavier.

**Roles affected:** owners and managers see everything. Sellers see the parts of the dashboard that they have permission for, now with one more, and only their own sales. Non-members get a 404.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The dashboard has, from top to bottom: the month and the button of TV mode; a strip with the numbers of the month; and below it, the chart with the best-selling products on the left and the goals of the team on the right. On narrow screens they follow each other | "uma tela com barra de rolagem com dados jogados sem organizacao". The user found the first prototype "bem melhor mas acho que da pra ficar melhor"; this arrangement, with the podium, the products and the goals, came after that comment | technical proposal, confirmed by the user with the approval |
| D2 | The strip has the goal of the month (percentage, net, what is left), today, the forecast, and the sold and returned amounts with their counts. The net, the sold and the returned amounts are always visible | The prototype. "precisa ter os numero bem visiveis, total de vendas, devolucoes, total validas/liquidas" (S4a) | user |
| D2a | A mark on the bar of the goal shows the share of the working days that passed, today included. There is no mark without a goal, without working days in the month, or in a past month | Tells at a glance whether the month is late | technical proposal, from the prototype |
| D2b | Every situation of today that S4b describes keeps its text: day off, goal reached before or today, reopened by returns, no days left, no goal. A past month has neither today nor forecast | No rule changes | technical proposal |
| D3 | Someone with their own progress sees a strip of their own, "Your month", above the one of the company | Same parts as today | technical proposal |
| D4 | A sale returned in full leaves the number of sales of the strips and of the numbers that open for a seller (D7b), as in the ranking and on the TV. Sold, returned and net stay as they are. This replaces S4a D3 for the cards. While there is one, the strip and those numbers say "Sales returned in full do not count", and so does the order by number of sales, as today | "Sai da contagem". The sale was lost, and the numbers agree everywhere | user, 2026-12-31; the text: technical proposal |
| D4a | A number of sales is never shown below zero, on the dashboard and on the TV. The order still uses the exact number, so in that rare case two sellers with "0 sales" can have different positions. This replaces "the result can be negative" of S4a D3 | A sale of an earlier month returned in full in this one would show "-1 sales" | technical proposal |
| D5 | The best-selling products of the company in the month: the five first, by number of sales, with their amount. A switch orders them by amount, only on the screen, without the address. Equal products go by the other number, and then by name | "qual seu produto/serviço é mais vendido"; "vem da quantidade de vendas qu e esse produto esta" | user, 2026-12-31; five, the switch and ties: technical proposal |
| D5a | A product that came back leaves the numbers in the month of the return, as every return does. Only products above zero are listed. Canceled sales do not count | "o produto devolvido/cancelado sai". The result of a closed month never changes | user (V2, D5); technical proposal |
| D5b | A product appears with its current name, also when archived. Sales from before V2 have no products and are not in this part | They are the same product. The others are not known | technical proposal |
| D6 | The best-selling products have a permission of their own, "Best-selling products", on for new sellers. The database enforces it. Who has it sees the names and amounts of this part also without permission to record sales; the list of products stays closed to them (V2, D21) | The user chose it over joining it to the charts | user, 2026-12-31 |
| D6a | Its amounts add up to almost the total of the company, so it warns when "Company progress" is off, as the charts do. Sellers who already exist get it only if they have "Company progress" | Same rule as in S4a: nobody starts seeing what a manager hid | technical proposal |
| D7 | The part "Team goals" replaces the ranking: the three first on a podium, and the others in a list with position, result, bar, goal and what is left. The orders and the direction stay, and it opens by net amount, highest first, as today. The permission keeps the name "Ranking", and its note says that it shows the goals of the team | The prototype; "Goals é uma informacao que deveria estar no dash" | user, 2026-12-31; names: technical proposal |
| D7b | A click on a seller, on the podium or in the list, opens their other numbers: sold and returned with their counts, net, goal and percentage. The podium and the list show the result in the chosen order: the net amount, the percentage or the number of sales. This replaces "always visible" of S4a D4 for the sellers | The user chose it over a line that is always there and over losing the numbers | user, 2026-12-31 |
| D7a | The podium takes the first three of the list, in its order, whose result in the chosen order is above zero. Each one shows its own position, also when shared; whoever does not fit goes to the list. With the lowest first, there is no podium, only the list | A podium of zeros on the first day means nothing, and a podium shows the best | technical proposal |
| D8 | One chart at a time, with a switch: daily, accumulated or a table with the numbers | One screen (D1), and the numbers stay readable without the chart | technical proposal, from the prototype |
| D9 | The Sales page is a list with two tabs, sales and returns, for one month. The filters are seller (owners and managers), product, and canceled or not. They stay in the address | The prototype: "sales - muito bom" | user, 2026-12-31 |
| D9a | A row of a sale has the number, the day, the seller, the first product and how many more, the source, the situation and the amount, with the returned amount below it. The situations are Active, Partly returned, Returned and Canceled. A sale from before V2 shows a dash as product. A seller does not have the column of sellers, as today | The prototype, plus "Returned" for a sale lost in full | technical proposal |
| D9f | A row of a return has the number of the sale, the day of the return, the seller, the products that came back in the same form, the situation (Active or Canceled) and the amount. Its filters are the same three, and the one of products looks at what came back. A click opens the sale | Agrees with D5a | technical proposal |
| D9b | The net total above the list is the one of the month and does not follow the filters. Its label says so | A total that changes with filters could be read as the result of the month | technical proposal |
| D9c | The list has 20 rows per page, with the number of results | The prototype; 50 rows bring back the long scroll | technical proposal |
| D9d | The filter of products has every product, archived ones included, for those who can record sales. Others do not have the filter. The form of a new sale still offers only the active ones | They can read the list (V2, D21) | technical proposal |
| D9g | A filter in the address that the person does not have is ignored | A manager can send a filtered link to a seller, who would see a short list without the reason | technical proposal |
| D9e | Finding a sale by its number stays as today: it opens a sale of any month | It is the only way to a sale whose month is not known | technical proposal |
| D10 | "New sale" opens a dialog with the form of V2. After recording, the dialog closes and the page says which sale was recorded, with a link to it. An error keeps the dialog open with everything typed | "um botao nova veda onde abre o modal para lancamento" | user, 2026-12-31 |
| D10a | A click outside does not close the form of a new sale; Escape, "Cancel" and the close button do | A sale of several products is easy to lose by accident | technical proposal |
| D11 | A sale opens in a dialog over the list, which keeps its filters. Its address stays, and opens as a page when it is reloaded or comes from a link. Returning and canceling happen in both | The user chose it over a separate page | user, 2026-12-31 |
| D12 | TV mode has the company on the left, with a ring, and the podium with the others in a list on the right. The podium stays while the others change every 15 seconds, when they do not fit | The prototype | user, 2026-12-31 (split); technical proposal |
| D12a | TV mode shows the same data as today: parts, order, amounts, celebrations, link and controls do not change. The podium follows D7a. The database adds one field for each seller, whether their result is above zero, because without amounts the page cannot know it | Only the layout changes. The field tells no amount | technical proposal |
| D13 | The best-selling products do not go to TV mode | Not asked | technical proposal |
| D14 | The dashboard gets wider, up to 90 rem, and so does Sales. The other pages keep their width until V4 | Two columns need the room | technical proposal |
| D15 | The page Goals keeps its link and does not change | Goals are still set there until V4 | user, 2026-12-31 (split) |
| D16 | No new query on the dashboard: the products come with the other numbers, in the same call. On Sales, only the list of the open tab is read | The user finds the app slow | technical proposal |

## 4. Acceptance criteria

**Dashboard**
- [ ] **AC1** Given the demo data and an owner, at 1440 × 900, the whole dashboard of the current month is visible without scrolling the page. At 360 and 1024 px, nothing scrolls sideways.
- [ ] **AC2** The strip shows the percentage of the goal, the net, the goal, what is left or how much above it is, today with its goal, the forecast, and the sold and returned amounts with their counts. Each situation of D2b appears with its text. Without a goal, it says so and still shows the amounts.
- [ ] **AC3** Given 10 working days of which 4 passed, today included, the mark is at 40%. There is no mark in the cases of D2a.
- [ ] **AC4** Given 3 sales in the month, one of them returned in full in it, the strips of the company and of its seller say 2 sales and 1 return, with the text of D4, and the numbers that open for the seller, the ranking by number of sales and the TV say 2 as well. Sold, returned and net do not change. With no sales in the month and one of an earlier month returned in full, they say 0 sales.
- [ ] **AC5** Given product A in 3 sales and B in 2 with a higher amount, A comes first by number of sales and B by amount. After one of the products A comes back, A has 2 sales and loses its price. A canceled sale does not count. A return in the next month changes only the next month.
- [ ] **AC6** Only products above zero in the chosen order are listed, five at most, with ties as in D5. Without any, the part says so. A renamed product has one row with its current name. The switch works with the keyboard and does not ask the server again.
- [ ] **AC7** A seller without "Best-selling products" does not see the part, and the database does not return it to them. With only that permission, the dashboard opens with only that part, the menu has its link, and a direct query of the products or of the sales of others still returns nothing.
- [ ] **AC8** New sellers get the permission. After the migration, a seller who already existed has it only with "Company progress". The page of permissions has it, with the warning of D6a, and the audit explains its changes.
- [ ] **AC9** The podium and the list follow D7 and D7a. Given four sellers tied in first place, three are on the podium and the fourth is first in the list, all of them as 1st. Given one seller above zero and two at zero, only one is on the podium. Someone first by net amount is on it also when their counted sales are zero. The three orders and the two directions work, and stay in the address with the month. Sellers without a goal say so.
- [ ] **AC9a** A click, Enter or a touch on a seller shows the numbers of D7b, and Escape closes them.
- [ ] **AC10** The chart changes between daily, accumulated and table with the mouse and with the keyboard, without asking the server again.
- [ ] **AC11** Each combination of permissions of a seller shows only its parts, without empty spaces where the others would be.

**Sales**
- [ ] **AC12** The list of sales has the columns of D9a, and the one of returns those of D9f. Filters by seller, product and situation work together in both, keep the month, go back to the first page, and survive a reload and the back button. A product that was sold but did not come back is not found among the returns. Without results, the page says so.
- [ ] **AC13** A seller sees only their own sales, without the filter of sellers. An address with the seller or the product of another organization returns no rows and no error. A filter that the person does not have is ignored (D9g).
- [ ] **AC14** "New sale" opens the dialog, only for those who can record sales. It offers only active products. After recording, it closes, the list has the sale when it fits the month and the filters, and the message has a link to it. An error keeps every value. Without products or sellers, the dialog explains what is missing.
- [ ] **AC15** A sale opens over the list and closing it returns to the same list, also with the back button. Reloading its address shows it as a page. A return, a cancellation and their errors work in both, and the list behind has the new situation after closing.
- [ ] **AC16** In the dialogs, the focus starts inside, stays inside and returns to what opened them, and Escape closes them.
- [ ] **AC17** Finding a number opens the sale of any month, and an unknown one shows an error in the field.

**TV mode**
- [ ] **AC18** The new layout fits one screen at 1280 × 720 and at 1920 × 1080, with 1, 3, 8 and 20 sellers, with and without amounts, and with one part turned off. On a phone, it scrolls only down.
- [ ] **AC19** With amounts turned off, the page, its data and the database still give none to the link; the new field of D12a is only true or false. Celebrations, "Reconnecting", the end of the link, the controls and the full screen work as before.

**All**
- [ ] **AC20** Both themes keep a contrast of 4.5:1 in texts, and nothing is told only by a color.
- [ ] **AC21** Lint, typecheck, build, `npm test`, `test:db` and `test:parity` are green, with new tests for the products of the month, the permission, the count of sales, the filters and the podium. The numbers of the products of the demo are compared with the text of the seed.

## 5. Tasks

- [x] Migrations: the new value of `seller_permission` in its own file; then the default permissions, the sellers who already exist, `public.dashboard` with the products and the sales returned in full, and `private.tv_numbers` with the field of D12a. The rollback is in the spec. Applied locally by the agent, remotely by the user
- [x] `npm run db:types`. The seed does not change: a trigger gives the default permissions
- [x] `src/lib/permissions.ts` and what lists permissions
- [x] `src/server/dashboard/` and `src/app/org/[orgId]/dashboard/`
- [x] `src/server/sales/`, `src/app/org/[orgId]/sales/`, with the dialogs
- [x] `src/app/tv/`
- [x] `src/components/month-nav.tsx` and the width of the layout
- [x] Tests: Vitest, pgTAP and parity
- [x] Documentation: `README.md`, `docs/PROJECT_BRIEF.md`
- [x] Manual test (spec §5)

**File List:** (all in Git, no file outside it)

- **New, database:** `supabase/migrations/20270103120000_top_products_permission.sql`, `supabase/migrations/20270103120100_top_products.sql`
- **New, shared:** `src/components/progress-bar.tsx`, `src/components/segmented.tsx`, `src/lib/count.ts`, `src/lib/initials.ts`, `src/lib/podium.ts`
- **New, dashboard (`src/app/org/[orgId]/dashboard/`):** `chart-card.tsx`, `month-strip.tsx`, `seller-details.tsx`, `team-goals.tsx`, `top-products.tsx`
- **New, sales (`src/app/org/[orgId]/sales/`):** `layout.tsx`, `list-heading.ts`, `new-sale-dialog.tsx`, `sale-dialog.tsx`, `[number]/sale-content.tsx`, `@modal/default.tsx`, `@modal/page.tsx`, `@modal/(.)[number]/page.tsx`, `@modal/(.)[number]/not-found.tsx`
- **New, tests:** `tests/lib/podium.test.ts`
- **Changed, app:** `src/app/org/[orgId]/layout.tsx`, `menu.tsx`, `dashboard/charts.tsx`, `dashboard/page.tsx`, `sales/page.tsx`, `sales/sales-forms.tsx`, `sales/[number]/page.tsx`, `members/[sellerId]/permissions/permissions-form.tsx`; `src/app/tv/company.tsx`, `ranking.tsx`, `tv-screen.tsx`; `src/components/month-nav.tsx`
- **Changed, server and shared:** `src/lib/form-state.ts`, `src/lib/permissions.ts`, `src/server/dashboard/{schema,view}.ts`, `src/server/products/service.ts`, `src/server/sales/{actions,schema,service,view}.ts`, `src/server/tv/schema.ts`, `src/types/database.ts` (generated)
- **Changed, SQL tests (`supabase/tests/`):** `dashboard`, `dashboard_seed`, `permissions`, `sales`, `tenant_isolation` and `tv` (`.test.sql`)
- **Changed, Vitest (`tests/`):** `colors.test.ts`, `db/tv-parity.test.ts`, `lib/permissions.test.ts`, `server/actions.test.ts`, `server/dashboard/{service,view}.test.ts`, `server/products/service.test.ts`, `server/sales/{schema,service,view}.test.ts`, `server/tv/numbers.ts`
- **Changed, docs:** `README.md`, `docs/PROJECT_BRIEF.md`
- **Removed:** `src/app/org/[orgId]/dashboard/progress-bar.tsx` (moved to `src/components/`), `src/app/org/[orgId]/dashboard/progress-card.tsx` (now `month-strip.tsx`)

## 6. Out of scope

- V4: Settings in tabs, setting goals, permissions in a dialog, integrations as cards, the audit and its period, and taking Goals, Members and Integrations out of the menu.
- V5: Portuguese.
- Best-selling products of one seller, in TV mode, or compared with other months; the number of sales in the list of products in Settings.
- Filters by returned in part or in full, by source or by amount, and exporting the list.
- Performance beyond D16: its own stage, after V5.
- Notices of blocked attempts of signed-in members: their own story.

## 6.1 Dependencies and risks

- Depends on V2, merged in pull request #10.
- **R1** `public.dashboard` changes its answer → the app of before ignores the new fields, so the migration goes first. In between, saving the permissions of a seller in the app of before would remove the new one without notice → deploy right after, and do not change permissions in the meantime.
- **R2** A new value of an enum cannot be removed by a rollback → the spec says what stays behind, and that it does nothing.
- **R3** A sale that opens over the list and also as a page has two ways in → AC15 covers both.
- **R4** The one screen of AC1 depends on the number of sellers → with more, the page scrolls; the demo has five.
- **R5** The numbers of the demo in the tests of the products → worked out from the text of the seed, not from the database.

## 7. Analysis resolution

**Round 1 (NO-GO, 9/10)**
- C1 → answered by the user: D7b, AC9a.
- C2 → fixed in D7a, D12a, AC9 and AC19: the podium always takes the start of the list, and the database says who is above zero.
- C3 → fixed in D9, D9a, D9f and AC12.
- C4 → fixed in D6 and AC7. The table of roles of the brief changes with the implementation.
- C5 → fixed in D9d and AC14.
- C6 → fixed in D5 and AC6.
- C7 → fixed in D4, D4a and AC4.
- C8 → fixed in R1.
- C9 → fixed in D2a and AC3.
- C10 → fixed in §2, §5 and D7.
- C11 → fixed in D1: the arrangement came after the comment, and the user confirms it with the approval.

**Round 2 (GO, 10/10)**
- C12 → fixed in D4, D7b and AC4.
- C13 → fixed with D9g and AC13.
