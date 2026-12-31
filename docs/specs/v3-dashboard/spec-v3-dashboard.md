# Spec — Dashboard, list of sales and TV mode (V3)

> **Story:** [story-v3-dashboard.md](story-v3-dashboard.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (2026-12-31). APPROVED (rev. 3, score 4.4, 2026-12-31). Approved in round 2; rev. 3 only settles its LOW findings
> **Branch:** `feat/v3-dashboard`
> **Complexity:** COMPLEX. 2 migrations, no new table, 1 new permission, 3 screens, 1 new route (the dialog of a sale). No new dependency.

---

## 1. Overview

The dashboard becomes one screen: a strip of numbers, one chart with a switch, the best-selling products and the goals of the team with a podium. Sales becomes a list with tabs and filters; recording a sale and seeing one happen in dialogs. TV mode gets a ring for the company and the same podium. The database gets the permission `view_top_products` and three additions to what it already returns: the products of the month, the sales returned in full, and which sellers have a result above zero.

**Why closed months do not change.** A product leaves the numbers on the day of its return (`returned_on`), as amounts already do. A return can only be canceled on its own day, and a sale on its own day (`SG010`), so nothing moves in a past month.

**Why TV mode still hides the amounts.** `above_zero` is a boolean made from the value that already orders the ranking. It says whether that value is positive, and nothing about how much.

## 2. Requirements

### 2.1 Functional
- **FR-1** `public.dashboard` returns `products` for who has `view_top_products`, and `full_return_count` in `own` and `company`. *(D4, D5, D5a, D5b, D6, AC4 to AC7)*
- **FR-2** New sellers get `view_top_products`; existing ones only with `view_company_progress`. The page of permissions, the menu, the landing page and the audit know it. *(D6, D6a, AC7, AC8)*
- **FR-3** The numbers of sales leave out the ones returned in full and are never shown below zero, on the dashboard and on the TV. *(D4, D4a, AC4)*
- **FR-4** The strip shows the month, today, the forecast and the amounts, with the mark of the working days. *(D2 to D3, AC2, AC3)*
- **FR-5** The best-selling products, with a switch between number of sales and amount. *(D5, AC5, AC6)*
- **FR-6** Team goals: podium, list, orders, direction, and the other numbers of a seller with a click. *(D7 to D7b, AC9, AC9a)*
- **FR-7** One chart at a time: daily, accumulated or table. *(D8, AC10)*
- **FR-8** The layout of the dashboard on one screen, for each combination of parts. *(D1, D14, AC1, AC11)*
- **FR-9** The list of sales and the one of returns, with tabs, filters and pages in the address. *(D9 to D9g, AC12, AC13, AC17)*
- **FR-10** The dialog of a new sale. *(D10, D10a, AC14, AC16)*
- **FR-11** The dialog of a sale over the list, and its page. *(D11, AC15, AC16)*
- **FR-12** The new layout of TV mode. *(D12, D12a, AC18, AC19)*
- **FR-13** README and brief. *(AC21)*

### 2.2 Non-functional
- **NFR-1** The dashboard makes the same number of calls to the database as today. Sales reads only the list of the open tab. *(D16)*
- **NFR-2** Permissions are enforced by the database; the page only hides. *(AC7, AC13)*
- **NFR-3** Contrast, keyboard, and no information by color alone. *(AC16, AC20)*
- **NFR-4** 360, 1024 and 1440 px, in both themes. *(AC1, AC18)*

### 2.3 Constraints
- **CON-1** No new runtime dependency: `radix-ui`, `recharts` and `lucide-react` are already there.
- **CON-2** Business rules in `src/server/`. Components only choose what to draw.
- **CON-3** Colors come from the variables of `globals.css`, in pairs that `tests/colors.test.ts` covers. A new pair goes into the test.

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 Migration `20270103120000_top_products_permission.sql`

Only `alter type public.seller_permission add value 'view_top_products';`, because a new value cannot be used in the transaction that adds it (same as S4a).

### 3.2 Migration `20270103120100_top_products.sql`

**Permission.** `private.grant_default_permissions` is replaced with its current list plus `view_top_products`. Then:

```sql
insert into public.seller_permissions (organization_id, seller_id, permission)
select p.organization_id, p.seller_id, 'view_top_products'
from public.seller_permissions p
where p.permission = 'view_company_progress';
```

**`public.dashboard`** is replaced (`create or replace`, same arguments), starting from the text in `20261230120000_working_days.sql`:
- `sees_products := private.can(organization_id, 'view_top_products')`, also in the first check, which raises `42501` when every part is hidden.
- `month_sales` also selects `s.id`, and `month_returns` also selects `r.id`.
- `own` and `company` get `full_return_count`. The one of the company is `(select count(*) from full_returns)`.
- The calendar is not sent for `view_top_products` alone, because the part does not use it.
- New CTE and part:

```sql
month_products as (
  select l.product_id, sum(l.count) as sale_count, sum(l.amount) as amount
  from (
    select i.product_id, 1 as count, i.price as amount
    from month_sales v
    join public.sale_items i
      on i.organization_id = dashboard.organization_id and i.sale_id = v.id
    union all
    select i.product_id, -1, -i.price
    from month_returns v
    join public.sale_return_items x
      on x.organization_id = dashboard.organization_id and x.return_id = v.id
    join public.sale_items i
      on i.organization_id = x.organization_id and i.id = x.sale_item_id
  ) l
  group by l.product_id
)
-- …
'products', case when sees_products then (
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', p.name, 'sale_count', m.sale_count, 'amount', m.amount
  ) order by p.name), '[]')
  from month_products m
  join public.products p
    on p.organization_id = dashboard.organization_id and p.id = m.product_id
  where m.sale_count > 0 or m.amount > 0
) end
```

A product is in a sale only once (`unique (organization_id, sale_id, product_id)`), so counting lines counts sales. An organization has up to 1,000 products, so the list has a limit.

**`private.tv_numbers`** is replaced, starting from the text in `20261231120000_tv_mode.sql`:
- `'sale_count'` in `shown` becomes `greatest(r.sale_count, 0)`. `ranked` still orders by the exact number.
- Each seller of `ranking` gets `'above_zero', coalesce(s.value > 0, false)`; `shown` carries `r.value`. The company does not have it.

The functions keep their owner, arguments and grants. No policy and no table change.

### 3.3 Permissions in the app — `src/lib/permissions.ts`

After "Charts", in the group "Dashboard":

```ts
{
  value: "view_top_products",
  label: "Best-selling products",
  note: "The names of the products that the company sold most, and their amounts.",
  shows: ["view_company_progress"],
},
```

- `DASHBOARD_PERMISSIONS` gets it at the end. The menu, the landing page and the page read that list.
- The note of `view_ranking` becomes "The goals of the team: totals and goals of every seller, also of today in TV mode."
- `permissions-form.tsx`: the plural "show" also for `view_top_products`.

### 3.4 `src/server/dashboard/`

**`schema.ts`:** `totalsSchema` gets `full_return_count`; `dashboardSchema` gets `products: array({ name, sale_count, amount }).nullable()`.

**`view.ts`:**
- `summarize` returns `saleCount: Math.max(0, sale_count - full_return_count)` and `fullReturnCount`.
- `rankSellers` also returns `aboveZero`: `value !== null && value.top > 0`. Bottoms are always positive.
- `describeToday` also returns `daysPassedPercent`: the working days before today plus today, when it is one, over all the working days of the month, with `percentOf`; null without working days.
- `topProducts(products)` returns `{ byCount, byAmount }`, each one with up to five products above zero in that number, as `{ name, saleCount, amount, share }`. `share` is the percentage of the first one, for the bar. Ties: the other number, then the name (`localeCompare`, "en"). Amounts compare in cents.
- `buildDashboard` adds `products`, null without the permission.

**`src/lib/podium.ts`** (new, used by the dashboard and by the TV):

```ts
/** The first three of a ranking, highest first, whose result is above zero. */
export function splitPodium<Seller extends { aboveZero: boolean }>(sellers: readonly Seller[]) {
  const first = sellers.slice(0, 3).findIndex(({ aboveZero }) => !aboveZero);
  const count = first === -1 ? Math.min(3, sellers.length) : first;
  return { podium: sellers.slice(0, count), others: sellers.slice(count) };
}
```

The dashboard does not call it with the lowest first: everyone goes to the list.

### 3.5 The dashboard page

`page.tsx` stays a server component. Its parts, each one in its own file in `dashboard/`:

| File | What it has |
| --- | --- |
| `page.tsx` | Data, heading and grid |
| `month-strip.tsx` (replaces `progress-card.tsx`) | One strip: "Your month" or "Company" |
| `chart-card.tsx` (client) | The switch, the chart or the table |
| `charts.tsx` | The two charts of today, with a height that follows the card |
| `top-products.tsx` (client) | The switch and the five rows |
| `team-goals.tsx` | Orders, podium and list |
| `seller-details.tsx` (client) | The button of a seller and its dialog |

`countText` moves to `src/lib/count.ts` and `ProgressBar` to `src/components/progress-bar.tsx`, because the TV also uses them. `ProgressBar` gets an optional `mark` (percentage): a line of 2 px in `--foreground`, with 2 px of `--card` on each side, 3 px taller than the bar above and below. So it always stands out from `--card`, a pair that the test has. Over the green of the dark theme, the line alone would not have enough contrast.

**Heading.** `MonthNav` gets an optional `actions` slot, beside its links, where the dashboard puts "TV mode". The other pages do not pass it and do not change.

**Strip.** A card with four cells, divided by lines:
1. **Goal:** percentage (the largest text), "Net R$X of R$Y", the bar with the mark, and "R$Z left" or "Goal reached" with "R$Z above the goal". Below the bar, in the current month: "35.00% of the working days passed, with today", or without ", with today" on a day off. The title of the strip, "Company" or "Your month", is a heading for screen readers only, because the first cell says whose goal it is. Without a goal: "Company" or "Your month", the net as the largest text, "Net amount", and "No goal for this month." With a goal, the net appears as in the table of heights below.
2. **Today:** the lines of `describeStatus`, as they are. The first one is the largest.
3. **Forecast:** the amount, "At the current rate", and its percentage of the goal. Without one, the cell says "No forecast yet" when no working day has passed, and "The working days of the month are over" when none is left.
4. **Sold and returned:** two pairs of amount and count. When `fullReturnCount` is above zero: "Sales returned in full do not count."

A past month has only the cells 1 and 4. "Your month" comes first when both exist.

**Grid.** The page has the attribute `data-wide`. In `src/app/org/[orgId]/layout.tsx`, `main` keeps `max-w-4xl` and gets `has-data-wide:max-w-[90rem]`.
- From 1280 px: the strips in the whole width; below them, two columns (3fr and 2fr) with the chart over the products on the left, and the team on the right. The page has at least the height of the window, and the chart takes what is left, with at least 10 rem.
- Below 1280 px: one column, with the chart at 16 rem: strips, team, chart, products.
- With only one of the two columns, it takes the whole width.

**Heights at 1440 × 900**, for the demo. With `data-wide`, from 1280 px, `main` has 20 px of padding and gaps of 16 px.

| Part | Budget |
| --- | --- |
| Padding, gaps and heading | 112 px |
| Strip: cells with 16 px of padding | 150 px; up to 190 px on a day off, whose text has five lines |
| Left for the two columns | 638 px, or 598 px |
| Left column: products with five rows of 28 px | 230 px |
| Left column: chart, with title and switch in one line | what is left, from 350 to 390 px |
| Right column: title and orders | 80 px |
| Right column: podium | 13 to 17 rem |
| Right column: two rows of 64 px, with spacing | 180 px |

- The cells take 1.7, 1, 1 and 1 parts of the width, so the first one has about 400 px, enough for its texts in one line.
- In the first cell of the strip, "Company goal" (or "Your goal") and "Net R$X of R$Y" share a line, and so do the percentage and "R$Z left". The text of the working days is one line: "35.00% of the working days passed, with today".
- The three orders are one row of links of 13 px, and the direction is a button with only its arrow and an accessible name.
- When something does not fit, first the chart shrinks down to 10 rem, then the podium down to 13 rem, and only then the page scrolls. Nothing is cut.

**Chart.** `ChartCard` keeps the choice in its state: "Daily", "Accumulated" or "Table". The table has day, net, daily goal, accumulated and even pace, with the texts of today ("Day off", "Reached", "–"), and scrolls inside the card.

**Switches.** `src/components/segmented.tsx` (client, new): a `fieldset` with a hidden legend and radio inputs, so the arrows of the keyboard work without code. The chosen one has a border and a different background, not only a color.

**Products.** An ordered list: name (up to two lines), bar, "12 sales" and amount. The number in use is bold. Empty: "No products were sold in this month." Below the title: "Products that came back do not count."

**Team goals.**
- Title "Team goals". The orders are the links of today, with `aria-current`, and the direction is the same link, with only the arrow visible. The note about sales returned in full stays in the order by number of sales.
- `SellerDetails` is a button with the content of the seller and a `Dialog`: sold (count), returned (count), net, goal, percentage, and what is left or above, with the note about sales returned in full when there is one. Its accessible name starts with the position and the name.
- Podium: an `ol` in the order 1, 2, 3 for screen readers; CSS (`order`) puts the first one in the middle. Each place has the initials, the name (up to two lines), a trophy or medal with "1st", "2nd" or "3rd" by the real position, the result in the chosen order, the bar and the percentage. With fewer than three, the places keep their width and stay centered. No goal: "No goal".
- List: position, initials, name, result, bar, "75.20% of R$X" and "R$Y left" or "Goal reached".
- Without sellers: "No sellers have joined yet."

### 3.6 The list of sales

**Address:** `?tab=returns&month=2026-12&seller=<id>&product=<id>&status=canceled&page=2`. Defaults are left out of the links. Anything invalid is ignored, as today: `listSchema` in `src/server/sales/schema.ts` uses `.catch`.

**`getSales(organizationId, query)`** in `service.ts`:
- Reads, in parallel: the list of the open tab, `sales_total`, the sellers (owners and managers) and, with `record_sales`, all the products in one query (`getProductChoices`, which replaces `getSellableProducts`: id, name, price and `archived`).
- Returns two lists: `filterProducts`, with all of them, and `products`, only with the active ones, for the form. Both are null without `record_sales`.
- `PAGE_SIZE = 20`, with `count: "exact"` instead of the extra row. PostgREST answers `PGRST103` for a page past the end; then the first page is read instead.
- A filter that the person does not have is dropped before the query, and from the links.
- Seller: `.eq("seller_id", …)`, only for owners and managers. In returns, `sales!inner` and `sales.seller_id`.
- Product: only with `record_sales`. In sales, a second embed `filter:sale_items!inner(product_id)` with `.eq("filter.product_id", …)`, so that the row keeps all its products. In returns, the same through `sale_return_items` and `sale_items`.
- Status: `canceled_at` is null or not null.
- An id of another organization finds nothing, because every query has `organization_id` and RLS.

**`view.ts`:** `toSale` also returns `situation` (`"active" | "partly_returned" | "returned" | "canceled"`; returned when nothing is left) and `products` (names in the order of the sale). `toReturn` returns `products` with what came back.

**Page.** `sales/page.tsx`, with `data-wide`:
- `MonthNav` with "New sale" in `actions`. Its links keep the tab and the filters.
- The status region of the new sale (§3.7).
- One card: the tabs as links in a `nav` ("Sales", "Returns"); "Net total of December 2026: R$X"; the filters in a `Form` of `next/form` with the button "Filter", as in the audit, plus "Clear" when there is one; and "Sale number" with "Open", in its own form.
- The table. Columns of sales: Sale, Day, Seller, Products, Source, Status, Amount. Below 768 px, Products and Source go under the number, in small text, and the table keeps Sale, Day, Status and Amount, with the seller under the day. Same for returns, without Source.
- Products: the first name and a badge "+2" with the hidden text "and 2 more". A dash, with the hidden text "Not recorded", for a sale without lines.
- Status is a badge with text. "Partly returned" also has "R$X returned" under the amount.
- The number is a link that covers the row (`after:absolute after:inset-0`), so the whole row opens the sale and there is only one link for the keyboard.
- "1–20 of 398", "Newer" and "Older". Without results: "No sales match these filters." or, without filters, "No sales in this month."

**Finding by number.** `findSaleAction` stops redirecting: it returns `{ number }` in a state of its own, and the form calls `router.push`, which opens the dialog of §3.8. Errors stay in the field.

### 3.7 The dialog of a new sale

`NewSaleDialog` (client) has the button, the `Dialog` and the message. The content is `RecordSaleForm`, inside `DialogContent` with up to 42 rem. `SaleFields` and `LineFields` stay as they are.
- `RecordSaleForm` keeps `useActionState`, so closing the dialog unmounts it with its errors, and the next opening starts clean. It tells the dialog, with `onPendingChange` and `onRecorded(number)`, that it is sending and what was recorded. `recordedCount` and the status inside the form leave. The form gets a "Cancel" button beside "Record sale".
- `recordSaleAction` returns `RecordSaleState = FormState & { number?: number }`. `findSaleAction` returns `FindSaleState`, of the same shape. Both types are in `src/lib/form-state.ts`.
- On success the dialog closes, and a `role="status"` element on the page, always present, shows "Sale #399 recorded." with a link to it. It goes away when the dialog opens again, also if nothing is recorded then. The button is in the `actions` of `MonthNav`, and the message below the heading, both drawn by `NewSaleDialog`, which wraps the heading.
- `onInteractOutside` is prevented. Escape, "Cancel" and the close button close it, and the typed values are discarded.
- Closing is blocked while the sale is being sent.
- Without active products (also when there are only archived ones) or without sellers, the dialog has the texts of today instead of the form.
- The button only exists with `record_sales`.

### 3.8 The dialog of a sale

```
sales/layout.tsx                     children and modal
sales/@modal/default.tsx             null
sales/@modal/page.tsx                null
sales/@modal/(.)[number]/page.tsx    <SaleDialog><SaleContent …/></SaleDialog>
sales/[number]/page.tsx              the page, with <SaleContent …/>
sales/[number]/sale-content.tsx      what both show (server)
```

- `SaleContent` calls `getSale`, which already checks the access, and `notFound()` when there is none. It gets the heading as a prop: `h1` on the page, `DialogTitle` in the dialog.
- `SaleDialog` (client) starts open, with its own state. Closing sets the state first, so the dialog leaves the screen at once and accepts nothing else, and then calls `router.back()`, only once for each opening. It can only exist after a navigation inside the app, so there is always a page to go back to. Going forward opens it again: if the component was kept, it opens when the address changes to its own, and not while it stays the same.
- The rows open it with `scroll={false}`.
- Forms of return and cancellation are the ones of today. `revalidateSales` already revalidates the layout, which has both the list and the dialog.
- The page has a link "All sales", to the list.
- `sales/@modal/(.)[number]/not-found.tsx` returns its own `<SaleDialog>`, with the title "Sale not found" and the text "This sale was not found.", because `notFound()` replaces everything that the page returns.
- Radix only returns the focus to a trigger, and here there is none. `SaleDialog` reads `document.activeElement` in `onOpenAutoFocus`, before the dialog takes the focus. `onCloseAutoFocus` focuses it if it is still on the page and is not `body`; if not, the heading of the list, which has `tabIndex={-1}`. "Open" loses the focus while it is disabled, so it ends in the heading.
- The overlay stays until the closing animation ends, so a second click on the close button does not reach a row behind.

### 3.9 TV mode

- `src/server/tv/schema.ts`: each seller of `ranking` gets `above_zero: z.boolean()`.
- `tv-screen.tsx`: the columns become 2fr and 3fr. The header, the controls and what happens without data do not change.
- `company.tsx`: a ring in SVG (`--track` and `--chart-1`), full from 100% and empty from 0%, with the percentage as text inside. The other lines stay, centered. Without a goal: "No goal", without the ring.
- `ranking.tsx`: `splitPodium` with `aboveZero: above_zero`. Podium above, others below in pages of 5 that change every 15 seconds; without a podium, pages of 8, as today. Every place and row keeps the data of today: percentage or "No goal", bar, amounts when they are on, number of sales in that order, today, and "Goal reached". "Page 1 of 3" only counts the list.
- Sizes keep following the height of the window (`em`), as today.
- `celebration.tsx`, `use-tv-data.ts`, `controls.tsx`, the routes and the Realtime channel do not change.

### 3.10 Data access

| Data | Select | Write |
| --- | --- | --- |
| `dashboard().products` | owners, managers, sellers with `view_top_products` | – |
| `products`, `sale_items`, `sale_return_items` | unchanged (V2) | unchanged |
| `seller_permissions` | unchanged | `set_seller_permissions`, unchanged; it already accepts every value of the type |

**Rollback SQL** (after the app of before is back):

```sql
begin;
-- 1. Run again the text of private.grant_default_permissions in 20261229120100_dashboard.sql,
--    of public.dashboard in 20261230120000_working_days.sql, and of private.tv_numbers in
--    20261231120000_tv_mode.sql, all with "create or replace".
-- 2. The permission, which nothing reads anymore.
delete from public.seller_permissions where permission = 'view_top_products';
commit;
```

The value stays in the type `seller_permission`, because Postgres cannot remove it. Nothing uses it. Entries of the audit with it appear with the technical name of their action.

### 3.11 Files

| File | New/changed | FR |
| --- | --- | --- |
| `supabase/migrations/20270103120000_top_products_permission.sql`, `20270103120100_top_products.sql` | new | 1, 2, 3, 12 |
| `src/types/database.ts` | generated | 1, 2 |
| `src/lib/permissions.ts`, `members/[sellerId]/permissions/permissions-form.tsx` | changed | 2 |
| `src/lib/podium.ts`, `src/lib/count.ts` | new | 3, 6, 12 |
| `src/server/dashboard/{schema,view}.ts` | changed | 1, 3 to 6 |
| `src/components/{segmented,progress-bar}.tsx` | new | 4, 5, 7 |
| `src/components/month-nav.tsx`, `src/app/org/[orgId]/layout.tsx` | changed | 8, 9 |
| `src/app/org/[orgId]/dashboard/` (§3.5) | new, changed; `progress-card.tsx` and `progress-bar.tsx` leave | 4 to 8 |
| `src/server/sales/{schema,service,view,actions}.ts`, `src/server/products/service.ts` | changed | 9, 10 |
| `src/app/org/[orgId]/sales/` (§3.6 to §3.8) | new, changed | 9 to 11 |
| `src/server/tv/schema.ts`, `src/app/tv/{tv-screen,company,ranking}.tsx` | changed | 12 |
| Tests (§5; existing ones in §5.0), `README.md`, `docs/PROJECT_BRIEF.md` | changed, new | 13 |
| `src/lib/form-state.ts` | changed | 9, 10 |

## 4. Acceptance criteria (story numbering)

| AC | Covered by | Verified by |
| --- | --- | --- |
| AC1, AC11 | FR-8 | §5.7 |
| AC2, AC3 | FR-4 | §5.4, §5.7 |
| AC4 | FR-1, FR-3 | §5.1, §5.3, §5.4, §5.6 |
| AC5, AC6 | FR-1, FR-5 | §5.1, §5.2, §5.4, §5.7 |
| AC7, AC8 | FR-1, FR-2 | §5.1, §5.4, §5.7 |
| AC9, AC9a | FR-6 | §5.4, §5.7 |
| AC10 | FR-7 | §5.7 |
| AC12, AC13 | FR-9 | §5.5, §5.7 |
| AC14, AC16 | FR-10 | §5.5, §5.7 |
| AC15, AC16, AC17 | FR-9, FR-11 | §5.5, §5.7 |
| AC18, AC19 | FR-12 | §5.3, §5.6, §5.7 |
| AC20 | NFR-3 | `tests/colors.test.ts`, §5.7 |
| AC21 | all | all commands |

## 5. Test plan

### 5.0 Existing tests that change

| File | Why |
| --- | --- |
| `supabase/tests/permissions.test.sql`, `sales.test.sql` | Lists of default permissions. In the audit, the new one comes last, in the order of the type |
| `supabase/tests/dashboard.test.sql` | Exact answers without `full_return_count` and `products`; the parts that each role sees; the defaults; 7 parts become 8 |
| `supabase/tests/dashboard_seed.test.sql` | The helper sums "in full" of the sellers; now the company has its own, and the test compares both |
| `supabase/tests/tv.test.sql` | Exact answers with `above_zero` |
| `tests/server/dashboard/{service,view}.test.ts`, `tests/server/tv/numbers.ts` | Fixtures of the new shape, and the list of permissions |
| `tests/server/products/service.test.ts`, `tests/server/sales/service.test.ts` | `getProductChoices`, and the reads of one tab |
| `tests/server/sales/view.test.ts` | Exact answers of `toSale` and `toReturn`, with `situation` and `products` |
| `tests/server/actions.test.ts` | The two actions that return a number |
| `tests/lib/permissions.test.ts` | The group of the dashboard and its warnings |

### 5.1 `supabase/tests/dashboard.test.sql`
- Products: the numbers of AC5; a sale with two products counts once in each; a canceled sale does not count; a product returned in this month from a sale of the month before leaves this month, and the month before keeps its numbers; a canceled return counts again.
- A renamed and archived product appears once, with its new name. A product at zero is not in the list. Sales without lines add nothing.
- Only `view_top_products`: only that part is not null, without the calendar. Without it: null. Without any part: `42501`.
- With only `view_top_products`, a direct query returns no rows of `products`, nor sales or lines of others.
- `full_return_count` of `own` and `company`, also with a sale of an earlier month.
- Organization B never adds to the products of A.
- Defaults of a new seller. The insert of the migration for existing sellers is run again in the test on two sellers, with and without `view_company_progress`.

### 5.2 `supabase/tests/dashboard_seed.test.sql`
- Products of both organizations in a past month and in the current one, with numbers worked out from the text of `seed.sql` by a script, not from the database.

### 5.3 `supabase/tests/tv.test.sql`
- `above_zero` in the three orders: positive, zero, negative, and without a goal in the order by goal. It is there with amounts off, and the answer still has no other new field.
- `sale_count` is 0, and not −1, with only a sale of an earlier month returned in full.

### 5.4 Vitest, `tests/server/dashboard/view.test.ts`, `tests/lib/podium.test.ts`, `tests/lib/permissions.test.ts`
- `summarize` with sales returned in full, and never below zero. `rankSellers` keeps the exact order.
- `daysPassedPercent`: AC3, on a day off, on the last day, and without working days.
- `topProducts`: both orders, more than five, ties in each step, at zero in one number only, empty.
- `splitPodium`: four tied, one above zero, none, fewer than three, first by net without counted sales (AC9).
- Permissions: the new one, its warning, the menu, and the landing page with only it.

### 5.5 Vitest, `tests/server/sales/`, `tests/server/actions.test.ts`
- `listSchema`: valid, invalid and repeated parameters. `seller` is ignored for a seller, and `product` without `record_sales`.
- The queries of each filter and tab; `PGRST103` reads the first page.
- An archived product is in `filterProducts` and not in `products`; with only archived ones, `products` is empty.
- `situation` in its four values; products of a sale and of a return; a sale without lines.
- `recordSaleAction` and `findSaleAction` return the number.

### 5.6 `npm run test:parity`
- Also compares the number of sales, and `above_zero` with `aboveZero`, in the three orders.

### 5.7 In the browser, with the production build and the local database
- Dashboard as owner at 1440 × 900 without scrolling; at 360 and 1024 px; a past month; an organization without goals, without sales and without sellers; both themes.
- A seller with each permission alone, and with all.
- Switches, orders, direction, details of a seller, all also by keyboard.
- Sales: each filter alone and together, both tabs, pages, reload, back; as a seller, and with ids of another organization in the address.
- New sale: error, success, link of the message, click outside, Escape, without products; error, close and open: no error; success, open and cancel: no message.
- A page past the end of the list, with a signed-in user, against the real API.
- A sale: open from the list with filters, close by button, Escape and back; Escape twice and a double click on the close button leave the person on the list, also right after a return; forward opens it again; the focus goes back to the row; reload; return, cancellation and error inside the dialog, and the list after them; an unknown number.
- TV: 1, 3, 8 and 20 sellers, with and without amounts, one part off, at 1280 × 720 and 1920 × 1080, and on a phone; a celebration.
- Everything created is undone, so that only the demo data stays.

### 5.8 Manual
1. `npx supabase db reset` and `npm run dev`. Sign in as the owner of the demo.
2. Look at the dashboard on a large window: everything fits. Change the chart, the products and the order of the team. Click on a seller.
3. Go to the month before: there is no today nor forecast.
4. On Sales, filter by a seller and by a product, open a sale and close it: the filters are still there.
5. Record a sale with "New sale". Open it by the link of the message. Go back to the dashboard and find its products.
6. Return a sale of an earlier day in full: the number of sales goes down by one, and its products too.
7. In Members, turn off "Best-selling products" of a seller, and sign in as them: the part is not there.
8. Open TV mode in full screen.
9. Repeat 2 and 4 on a phone and in the other theme.

## 6. Risks and points of attention

- **Order of deployment:** the migrations first, then the app, right after. The app of before ignores the new fields. Do not change permissions in between (story R1).
- **Intercepted route:** behaves differently in the dialog and on a reload; both are in §5.7.
- **`revalidatePath` with the dialog open** has to refresh the list behind it. §5.7 checks it with the real app.
- **Two embeds of the same table** in one query need an alias. The generated types may need help; the test with the real database decides.
- **Height of the first screen:** the budget of §3.5 is worked out, not measured. §5.7 measures it with the demo. The longest text of today ("Returns of today brought the month below its goal…") and more than five sellers may scroll.

## 7. Out of scope

What the story lists in its §6.

## 8. Critique resolution

**Round 1 (NEEDS_REVISION, 3.9)**
- C1 → fixed in §3.6, §3.7 and §5.5: two lists.
- C2 → fixed with §5.0.
- C3 → fixed in §3.8 and §5.7.
- C4 → fixed in §3.5, with the budget of heights and what gives way first.
- C5 → fixed in §3.7.
- C6 → fixed in §3.8.
- C7 → fixed in CON-3 and §3.5. The pair with the bar was not added to the test: in the dark theme it does not reach 3:1, so the mark has a border of the color of the card.
- C8 → fixed in §3.8.

**Round 2 (APPROVED, 4.4)**
- C9 → fixed in §3.7 and §5.7.
- C10 → fixed in §3.8.
- C11 → fixed in §5.0.
- C12 → fixed in §3.5.
