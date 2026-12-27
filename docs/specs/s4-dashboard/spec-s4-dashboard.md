# Spec — Dashboard (S4)

> **Story:** [story-s4-dashboard.md](story-s4-dashboard.md) (approved by analysis, rev. 3)
> **Status:** APPROVED (rev. 3, score 4.8, 2026-12-27). Approved in round 2; rev. 3 applies its LOW finding
> **Branch:** `feat/s4-sales`
> **Complexity:** COMPLEX. 2 migrations (1 enum value, 1 API function, 1 changed trigger function), 2 new pages (one only redirects), 1 changed form, a seed that follows the calendar, 2 new dependencies (`recharts`, `react-is`), both approved.

---

## 1. Overview

One SQL function checks the new permission and returns the month in totals. `src/server/dashboard/` turns them into positions, percentages and days. The page shows a company card, the ranking and two charts. The permissions form warns about pages that show what another permission hides.

### 1.1 Why a function, and not wider policies

Sellers need the totals of their colleagues, not their sales. A wider policy on `sales` would give them every row through the API. The function runs with its own rights, checks `view_dashboard` first, and returns only totals, goals and names.

### 1.2 What is not affected

- **Policies and tables:** no change. A seller still reads only their own sales, and goals or members only with those permissions.
- **`sales_total` and the Sales page:** no change.
- **Webhook:** its sales count like any other.

## 2. Requirements

### 2.1 Functional

- **FR-1** `public.dashboard` returns the names of the sellers and the totals of one month, for whoever can see the dashboard. *(D2, D3, D13, D18; AC1, AC7, AC8, AC9)*
- **FR-2** Any month that is missing, invalid or after the current one becomes the current one, in the function and on the page. *(D17; AC13)*
- **FR-3** The company card shows total, goal, percentage, difference and number of sales. *(D9; AC1)*
- **FR-4** The ranking lists all sellers, in one of three orders, with shared positions. *(D4, D5, D6, D7; AC3)*
- **FR-5** Percentages lose their decimals and never reach 100% early. *(D8; AC4)*
- **FR-6** The daily chart has one bar for each day of the month. *(D10; AC5)*
- **FR-7** The accumulated chart compares the total with an even pace to the goal. *(D11; AC6)*
- **FR-8** The `view_dashboard` permission exists, is a default, and reaches existing sellers only if they had `view_goals` and `view_members`. *(D12, D15; AC10)*
- **FR-9** The permissions form warns about conflicts, without blocking. *(D14; AC11)*
- **FR-10** An organization opens on the dashboard, or on Sales without the permission. *(D16; AC9, AC12)*
- **FR-11** Loading the seed moves its sales and returns so that they end today. *(D19; AC14)*

### 2.2 Non-functional

- **NFR-1 (isolation)** The function refuses everyone without the permission with one error (42501), and `anon` cannot run it. *(D18; AC9)*
- **NFR-2 (consistency)** One call reads everything from one snapshot. Sums in TypeScript use whole cents. *(D18; AC1)*
- **NFR-3 (accessibility)** Each chart has a table with its numbers. No information depends on color alone. Everything works with the keyboard. *(D22; AC11, AC15)*
- **NFR-4 (layout)** No sideways scrolling at 375 px, also with six links in the navigation. *(AC15)*
- **NFR-5 (weight)** Only the dashboard loads Recharts. *(D21)*

### 2.3 Constraints

- **CON-1** New enum values cannot be used in the transaction that adds them, so there are two migration files. *(story §2)*
- **CON-2** Schema changes only through migrations, applied by the agent only to the local database.
- **CON-3** `supabase/seed.sql` must be identical on every run of the generator. *(D19)*

### 2.4 Extensions

None.

## 3. Technical approach

### 3.1 Migrations

`supabase/migrations/20261229120000_dashboard_permission.sql`:

```sql
-- S4: the permission to see the dashboard.
-- In its own file, because a new enum value cannot be used in the transaction that adds it.
alter type public.seller_permission add value 'view_dashboard';
```

`supabase/migrations/20261229120100_dashboard.sql`:

```sql
create or replace function private.grant_default_permissions()
-- same as today, plus (new.organization_id, new.id, 'view_dashboard')

-- Only for sellers who already see goals and members, because the dashboard shows both.
insert into public.seller_permissions (organization_id, seller_id, permission)
select g.organization_id, g.seller_id, 'view_dashboard'
from public.seller_permissions g
join public.seller_permissions m using (organization_id, seller_id)
where g.permission = 'view_goals' and m.permission = 'view_members';

-- The totals of a month, given by any of its days. Without a month, or with one after the current
-- one, returns the current month, so that nobody reads future goals here.
-- Security definer: sellers cannot read the sales of others. Returns only totals, goals and names.
create function public.dashboard(organization_id uuid, month date default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  today date;
  first_day date;
  next_month date;
begin
  if not private.can(organization_id, 'view_dashboard') then
    raise exception 'You do not have permission to do this' using errcode = '42501';
  end if;

  select private.day_at(o.time_zone, now()) into today
  from public.organizations o
  where o.id = dashboard.organization_id;

  first_day := date_trunc('month', today)::date;
  if month >= '2000-01-01' and month < first_day then
    first_day := date_trunc('month', month)::date;
  end if;
  next_month := (first_day + interval '1 month')::date;

  return (
    with movements as (
      select s.seller_id, s.sold_on as day, s.amount, 1 as sale_count
      from public.sales s
      where s.organization_id = dashboard.organization_id
        and s.sold_on >= first_day and s.sold_on < next_month
        and s.canceled_at is null
      union all
      select s.seller_id, r.returned_on, -r.amount, 0
      from public.sale_returns r
      join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
      where r.organization_id = dashboard.organization_id
        and r.returned_on >= first_day and r.returned_on < next_month
        and r.canceled_at is null
    ),
    month_goals as (
      select g.seller_id, g.target_amount
      from public.goals g
      where g.organization_id = dashboard.organization_id and g.period = first_day
    ),
    seller_totals as (
      select v.seller_id, sum(v.amount) as amount, sum(v.sale_count) as sale_count
      from movements v
      group by v.seller_id
    ),
    day_totals as (
      select v.day, sum(v.amount) as amount from movements v group by v.day
    )
    select jsonb_build_object(
      'today', today,
      'month', first_day,
      'amount', (select coalesce(sum(v.amount), 0) from movements v),
      'sale_count', (select coalesce(sum(v.sale_count), 0) from movements v),
      'goal', (select g.target_amount from month_goals g where g.seller_id is null),
      'sellers', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', m.display_name,
          'amount', coalesce(t.amount, 0),
          'sale_count', coalesce(t.sale_count, 0),
          'goal', g.target_amount
        ) order by m.display_name, m.id), '[]')
        from public.memberships m
        left join seller_totals t on t.seller_id = m.id
        left join month_goals g on g.seller_id = m.id
        where m.organization_id = dashboard.organization_id and m.role = 'seller'
      ),
      -- Only days with sales or returns.
      'days', (
        select coalesce(
          jsonb_agg(jsonb_build_object('day', d.day, 'amount', d.amount) order by d.day), '[]'
        )
        from day_totals d
      )
    )
  );
end;
$$;

revoke execute on function public.dashboard(uuid, date) from public, anon, authenticated;
grant execute on function public.dashboard(uuid, date) to authenticated;
```

The existing indexes on `(organization_id, sold_on)` and `(organization_id, returned_on)` serve it.

**Rollback** (only here, not a file). The enum value stays, unused, because Postgres cannot remove it (story R8):

```sql
drop function public.dashboard(uuid, date);
create or replace function private.grant_default_permissions() -- the S3a version
delete from public.seller_permissions where permission = 'view_dashboard';
```

### 3.2 Access

| Data | Owner, manager | Seller with permission | Seller without | Other organization | Signed out |
| --- | --- | --- | --- | --- | --- |
| `public.dashboard` | yes | yes | 42501 | 42501 | permission denied |
| Dashboard page and link | yes | yes | 404, no link | 404 | sign-in page |
| `sales`, `sale_returns` of others | yes | no | no | no | no |

### 3.3 Server: `src/server/dashboard/`

**`schema.ts`**
- `orderSchema`: `z.enum(["amount", "goal", "sales"]).catch("amount")`.
- `dashboardSchema`: the JSON of the function. `dashboard` is typed as `Json`, so it is parsed with Zod.

**`service.ts`** — `getDashboard(organizationId, { month, order })`:
1. `requirePermission(organizationId, "view_dashboard")`.
2. Calls the function with `<month>-01` if `isMonth(month)`, or without a month.
3. A 42501, when the permission was removed in the meantime, gives the 404 page. Other errors are thrown.
4. Parses the answer and returns `buildDashboard(data, order)` plus `order`.

**`view.ts`** — pure functions, in whole cents. `toCents`, today repeated in `src/server/goals/summary.ts:5` and `src/server/sales/view.ts:23`, moves to `src/lib/money.ts` and all three use it:
- `percentOf(amount, goal)`: null without a goal; otherwise `Math.trunc(amountCents * 100 / goalCents) + 0`. The `+ 0` turns `-0` into `0`.
- `rankSellers(sellers, order)`: sorts by amount, exact ratio or number of sales, highest first, then by name (`localeCompare`, "en"), keeping the order of the function when the names are equal too. The position is one more than the number of sellers with a higher value, which gives 1, 1, 3. By ratio, sellers without a goal come last with position `null`.
- `listDays(data)`: one item for each day of the month, `{ day, amount, accumulated, pace }`.
  - `lastDay`: for a past month, its last day. For the current one, today or the last day in `days`, whichever is later.
  - Up to `lastDay`, `amount` is the total of the day or 0, and `accumulated` is the sum so far. After it, both are null.
  - `pace`: goal × day of the month ÷ days in the month, rounded to cents, for all days; null without a goal.
- `buildDashboard(data, order)`: `month` and `currentMonth` (`YYYY-MM`); `company` with `amount`, `saleCount`, `goal`, `percent` and `difference` (amount minus goal, or null); `sellers`; and `days`.

### 3.4 Landing page

- `src/lib/paths.ts`: `organizationHome(id)` returns `/org/<id>`. New `landingPage(id, permissions)` returns `/org/<id>/dashboard` with `view_dashboard`, or `/org/<id>/sales`.
- New `src/app/org/[orgId]/page.tsx`: `requireOrganization`, then `redirect(landingPage(...))`.
- The five callers do not change. The permission is checked when the organization opens, so a link kept from before a change still works.

### 3.5 Dashboard page: `src/app/org/[orgId]/dashboard/`

`page.tsx`, a server component, from top to bottom:

1. `MonthNav` with `lastMonth={currentMonth}`. It gets an optional `query` (`Record<string, string>`), added to its three links. The page sends `{ order }` unless it is `amount`. Goals and Sales do not send it.
2. **Company** card: the total in large text; the bar; "75% of R$175,000.00"; "R$43,338.53 left", or "Goal reached" with a check icon and, if above, "R$1,000.00 above the goal"; "159 sales". Without a goal: "No company goal for this month."
3. **Ranking** card:
   - Three links in `<nav aria-label="Order">`: "Amount sold", "% of goal", "Number of sales". The current one has `aria-current="true"`. They keep the month and use `scroll={false}`.
   - An `<ol>` without its own numbers. Each item has two lines, at every width: position, name and amount; then the bar with "68% of R$49,000.00 · 39 sales". Without a goal: "No goal · 39 sales", without a bar. A null position shows "–", with "No position" for screen readers.
   - Without sellers: "No sellers have joined yet."
4. **Sales per day** card and **Accumulated** card, each with its chart and a `<details>` "Show as a table". Both always appear. In a month without sales or returns, the bars and the accumulated total are zero, and the even pace shows if there is a goal.

`progress-bar.tsx`: filled from 0 to 100% of the width, limited at both ends, hidden from screen readers because the text beside it has the number.

`charts.tsx`, a client component, with Recharts:

| | Sales per day | Accumulated |
| --- | --- | --- |
| Marks | bars, up to 24 px wide, 4 px rounded at the end of the value, `--chart-1`; line at zero | 2 px line, `--chart-1`, with a dot on its last day, so that day 1 is visible too; pace: 1.5 px dashed, `--muted-foreground` |
| Horizontal axis | days of the month, fewer labels on small screens | same |
| Vertical axis | short amounts ("R$10K"), from below zero when needed | same |
| Tooltip | day and amount | day, accumulated total and pace |
| Legend | none, only one series | "Accumulated" and "Even pace to the goal", with a sample of each line |
| Table | day, amount | day, accumulated, pace |

- Fixed height, so the page does not move when the charts load. No animation. The keyboard moves the tooltip (accessibility layer of Recharts).
- Days after `lastDay` have no bar and no accumulated line. The daily table leaves them out. The accumulated table lists them when there is a goal, with "–" for the accumulated total, because the even pace covers them.
- `src/lib/money.ts` gets `formatShortMoney`, for the axis.
- `src/app/globals.css`: `--chart-1` becomes blue, `#257de0` in light and `#338ced` in dark. Both passed the contrast check against the card color of each theme. The track of the bar is the same color at 20%. Other pages can use it as `chart-1`.

**Dependencies:** `recharts` 3 and `react-is` 19.3.1, the exact version of `react`.

### 3.6 Navigation

`organization-nav.tsx` gets `showDashboard`, with "Dashboard" as the first link. The row wraps when it does not fit.

### 3.7 Permissions form

`src/lib/permissions.ts`:
- "Dashboard" is the first option of the View group, with the note "Shows the totals and goals of every seller."
- One list says what each page shows: Dashboard shows Goals and Members; Goals shows Members (the names).
- `findConflicts(marked)` returns pairs `{ page, hidden }`: the page is on and what it shows is off.
- `resolveConflicts(marked, conflicts, turnedOn)`: if the change turned something on, adds the hidden ones; otherwise, removes the pages.

`permissions-form.tsx`: each change is applied at once. If it creates pairs that did not exist before, a pop-up opens about those pairs:

| Change | Text | Buttons |
| --- | --- | --- |
| Dashboard on, Goals and Members off | "Dashboard also shows goals and the names of other sellers. This seller will see them there, even with Goals and Members off." | "Turn on Goals and Members too" · "Keep them off" |
| Goals off, Dashboard on | "Dashboard still shows goals. This seller will see them there, even with Goals off." | "Turn off Dashboard too" · "Keep Dashboard on" |
| Members off, Dashboard and Goals on | same, with "Dashboard and Goals still show the names of other sellers" | "Turn off Dashboard and Goals too" · "Keep them on" |

- Other cases use the same two sentences, with the names of their pairs. "Everything in View" never creates a conflict.
- Escape is the same as keeping the choice. When it closes, the focus goes back to the checkbox. Radix only does this by itself when the dialog has a trigger, so the form does it in `onCloseAutoFocus`.
- While there are conflicts, a note above the Save button has one sentence for each page: "Dashboard shows goals and the names of other sellers, although Goals and Members are off."
- Nothing changes on the server: any combination can be saved.

`src/components/ui/alert-dialog.tsx`: the shadcn component, over `radix-ui`, which is already installed.

### 3.8 Seed

`scripts/generate-seed.ts` adds two statements after the inserts. No generated value changes.

```sql
-- Moves sales and returns by whole days, so that the last ones are from today.
update public.sales s
set sold_on = s.sold_on + d.days,
  occurred_at = least(s.occurred_at + make_interval(days => d.days), now()),
  canceled_at = case
    when s.canceled_at is not null
    then least(s.canceled_at + make_interval(days => d.days), now())
  end
from (
  select o.id, private.day_at(o.time_zone, now()) - date '2026-12-24' as days
  from public.organizations o
) d
where d.id = s.organization_id;
-- the same for sale_returns: returned_on and returned_at
```

- The `case` matters: `least(null, now())` is `now()`, which would cancel every sale.
- The date comes from `SALES_UNTIL`. The times are between 15:00 and 21:00 UTC, the same local day in both organizations all year.

### 3.9 Files

| File | Change |
| --- | --- |
| `supabase/migrations/20261229120000_dashboard_permission.sql`, `20261229120100_dashboard.sql` | new |
| `supabase/tests/dashboard.test.sql`, `dashboard_seed.test.sql` | new |
| `supabase/tests/{permissions,sales,tenant_isolation}.test.sql` | new default, new function |
| `scripts/generate-seed.ts`, `supabase/seed.sql` | dates |
| `src/server/dashboard/{schema,service,view}.ts` | new |
| `src/app/org/[orgId]/page.tsx`, `src/app/org/[orgId]/dashboard/{page,charts,progress-bar}.tsx` | new |
| `src/components/ui/alert-dialog.tsx` | new |
| `src/components/month-nav.tsx`, `src/lib/{paths,permissions,money}.ts`, `src/app/globals.css`, `src/server/goals/summary.ts`, `src/server/sales/view.ts` (only `toCents`) | changed |
| `src/app/org/[orgId]/{layout,organization-nav}.tsx`, `.../permissions/permissions-form.tsx` | changed |
| `src/types/database.ts` | generated |
| `package.json`, `package-lock.json` | `recharts`, `react-is` |
| `tests/server/dashboard/{service,view}.test.ts`, `tests/lib/permissions.test.ts` | new |
| `tests/lib/{paths,money}.test.ts`, `tests/server/permissions/schema.test.ts`, `tests/server/actions.test.ts` | changed |
| `README.md`, `docs/PROJECT_BRIEF.md` | features, stack, demo dates, permissions, roles, and when the tests need a reset |

## 4. Acceptance criteria (story numbering)

| AC | FR/NFR | Tests |
| --- | --- | --- |
| AC1 | FR-1, FR-3, NFR-2 | 5.1, 5.2, 5.4, 5.6 |
| AC2 | FR-1 | 5.2 |
| AC3 | FR-4 | 5.4, 5.6 |
| AC4 | FR-5 | 5.4 |
| AC5 | FR-6 | 5.4, 5.6 |
| AC6 | FR-7 | 5.4, 5.6 |
| AC7 | FR-1 | 5.1 |
| AC8 | FR-1 | 5.1, 5.6 |
| AC9 | FR-1, FR-10, NFR-1 | 5.1, 5.3, 5.4, 5.6 |
| AC10 | FR-8 | 5.1, 5.5 |
| AC11 | FR-9, NFR-3 | 5.4, 5.6 |
| AC12 | FR-10 | 5.4, 5.6 |
| AC13 | FR-2 | 5.1, 5.4 |
| AC14 | FR-11 | 5.2, 5.5 |
| AC15 | NFR-3, NFR-4 | 5.6 |
| AC16 | all | 5.5 |

## 5. Test plan

### 5.1 `supabase/tests/dashboard.test.sql`

With its own organization and dates relative to today:

- Total, number of sales, sellers and days of a month with sales, a canceled sale, a partial and a full return, and a canceled return. A return this month of a sale from last month counts this month. *(AC7)*
- `amount` equals the sum of `sellers`, the sum of `days`, and `sales_total` for a manager. *(AC1)*
- A month with only returns is negative. A month with nothing has 0, all sellers and no days. An organization without sellers has empty lists.
- Goals of the company and of sellers, and null where there are none.
- Without a month, with next month, with 1999, and with `infinity` and `-infinity` → the current month, without goals of next month. A day in the middle of a past month → that month. *(AC13)*
- A sale dated tomorrow in the same month is in the total and in `days`; the test creates it only when tomorrow is in the same month.
- A seller with only `view_dashboard` gets everything, and still reads no sales of others, goals or other members from the tables. *(AC8)*
- A seller without the permission, a member of another organization and an unknown id → the same 42501. *(AC9)*
- A new seller, also through `accept_invitation`, has `view_dashboard`. *(AC10)*

### 5.2 `supabase/tests/dashboard_seed.test.sql`

1. Checks that the data is the one of the seed: the numbers of the table below, 25 canceled sales (17 and 8) and no canceled return. If not, one failure says "Run `npx supabase db reset` first".
2. In both organizations, the first sale is 53 days before the last one, no day is after today, and no time is after now. *(AC14)*
3. Moves the dates back so that the last day is 2026-12-24, in the same transaction, and compares, as the owner of each organization: *(AC2)*

| December 2026 | Net total | Sales | Goal |
| --- | --- | --- | --- |
| **Aurora Home Stores** | 131,661.47 | 159 | 175,000 |
| Dorthy Dibbert | 33,451.76 | 39 | 49,000 |
| Hulda Nicolas | 26,621.19 | 31 | 29,500 |
| Maxie Ferry | 24,430.69 | 32 | 28,000 |
| Alena Boehm | 23,665.26 | 26 | 46,500 |
| Ophelia West | 23,492.57 | 31 | 20,000 |
| **Harbor Sports** | 89,192.91 | 107 | 100,000 |
| Evalyn Schultz | 33,540.24 | 36 | 40,500 |
| Gerson Hermiston | 31,843.59 | 43 | 26,000 |
| Opal Klocko | 23,809.08 | 28 | 32,000 |

The whole seed, for step 1:

| | Sales | Sum of sales | Returns | Sum of returns | Goals | Sum of goals |
| --- | --- | --- | --- | --- | --- | --- |
| Aurora | 386 | 345,674.75 | 20 | 14,684.84 | 144 | 9,663,500 |
| Harbor | 248 | 213,807.50 | 15 | 8,816.98 | 96 | 5,876,000 |

More numbers to compare in step 3:

- November 2026: Aurora 185,581.04 with 210 sales, goal 240,000; Harbor 108,128.44 with 133 sales, goal 145,000.
- Days, Aurora: 2026-12-01 368.16, 2026-12-05 10,933.82, 2026-12-24 1,557.85. Harbor: 2026-12-11 134.63, 2026-12-12 9,668.69, 2026-12-24 3,216.81, and a negative day, 2026-11-24, -376.27.

These numbers were calculated from the text of `supabase/seed.sql` by a separate script, without the database.

### 5.3 `supabase/tests/tenant_isolation.test.sql`

- `dashboard` for organization B, by a member of A → 42501. `anon` → permission denied. The existing check of functions open to `anon` still finds only the webhook. *(AC9)*

### 5.4 Vitest

- `tests/server/dashboard/view.test.ts`:
  - `percentOf`: 99.9% → 99, exactly 100, 250, -12.7% → -12, -0.5% → 0 (and not `-0`), without a goal → null. *(AC4)*
  - `rankSellers`: the three orders; ties at 1, 1, 3, by name; equal whole percentages with different ratios do not tie; without a goal, last and without a position; sellers with 0 and below 0. *(AC3)*
  - `listDays`: past month, current month, first day of a month, February of a leap year, days without sales, a negative day, a sale dated tomorrow, a month without sales or returns, and with and without a goal; the last `accumulated` equals the total; `pace` ends at the goal; no cent is lost with 0.1 + 0.2. *(AC5, AC6)*
  - `buildDashboard`: with and without a goal, reached, above and negative. *(AC1)*
- `tests/server/dashboard/service.test.ts`: asks for `view_dashboard`; the month sent for a valid, missing and invalid value; an invalid order → `amount`; 42501 → 404; another error is thrown. *(AC9, AC13)*
- `tests/lib/permissions.test.ts`: `findConflicts` for the 8 combinations of the View group; `resolveConflicts` in both directions always ends without the conflicts of the pop-up. *(AC11)*
- `tests/lib/paths.test.ts`: `organizationHome`, and `landingPage` with and without the permission. *(AC12)*
- `tests/server/actions.test.ts:151` and `:158`: creating an organization and accepting an invitation now go to `/org/<id>`; the names of the tests no longer say "Sales". *(AC12)*
- `tests/lib/money.test.ts`: `formatShortMoney`, also negative.

### 5.5 Commands and checks

- Before the first reset, on the local database as S3b left it: remove "Goals" from one seller and "Members" from another, then `npx supabase migration up`. Only the sellers with both have `view_dashboard`. *(AC10)*
- `npm run db:seed` twice → the same file. The diff of `supabase/seed.sql` has only the new statements. *(AC14)*
- `npx supabase db reset`. The last `sold_on` of each organization is today, and there are still 25 canceled sales. *(AC14)*
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:db`.
- `npm ls react-is`: the version that Recharts uses is 19.3.1.

### 5.6 Manual

At 1280 px and at 375 px, once with the keyboard only:

1. `owner@aurora.example` signs in and lands on the dashboard. The total equals the one on Sales. The six links of the navigation fit without scrolling sideways.
2. They change the order and go to the previous month. The order stays. There is no link past the current month.
3. They check both charts: tooltips, days to come, the dashed line, and the tables.
4. They record a sale and return to the dashboard: total, ranking and today's bar change.
5. In the permissions of `seller2`, they turn Goals off, read the pop-up and keep Dashboard on. The focus returns to the Goals checkbox, and the note appears. They save.
6. `seller2` opens the dashboard and sees the goals there, and has no Goals link.
7. The owner opens the permissions of `seller2` again:
   - Goals on: the note disappears. Goals off, accepting "Turn off Dashboard too": both are off.
   - Members off, Dashboard on, closing the pop-up with Escape: Dashboard stays on, the others off, and the note appears.
   - Dashboard off and on again, accepting the suggestion: all three are on.
   - Dashboard off. They save.
8. `seller2` signs in and lands on Sales, without a Dashboard link. The address of the dashboard is a 404.
9. A new organization opens on a readable, empty dashboard. The switcher then opens each organization on its dashboard.
10. The owner invites a new seller. Accepting the invitation opens the dashboard, and so does the link shown when the same invitation is opened again.

## 6. Risks and points of attention

- **`least` with null** in the seed (§3.8). The check of 25 canceled sales in 5.2 and 5.5 catches it.
- **Recharts and React 19:** with the old `react-is`, charts can be empty without an error. Checked in 5.5 and 5.6.
- **Negative bars:** the rounded end must be at the bottom. Checked by eye in 5.6, with a test return.
- **`test:db` after local changes:** the seed test fails until a reset, by design, with a message. CI always starts from a new database.
- **Between the migration and the new version of the app,** saving permissions with the old form removes `view_dashboard`, because the old form does not know it. Deploy both together.
- **Remote databases:** the user applies the two migrations. They change no sale and no goal.

## 7. Out of scope

Same as story §6.

## 8. Critique resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → both charts always appear; §2.4 has no extension; new case in §5.4. The story did not change.
- C2 → §3.5: the accumulated table lists the days to come.
- C3 → the function no longer returns ids.
- C4 → §5.6, steps 5, 7, 9 and 10.
- C5 → §5.2: wording, the table for step 1, and the negative day.
- C6 → §3.3 and §3.9.

**Round 2 (rev. 2 → rev. 3)**

- C7 → §3.9 and §5.4: `tests/server/actions.test.ts`.
