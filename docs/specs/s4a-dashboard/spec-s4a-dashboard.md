# Spec — Dashboard (S4a)

> **Story:** [story-s4a-dashboard.md](story-s4a-dashboard.md) (rev. 5)
> **Status:** IMPLEMENTED (approved as rev. 5, score 4.6, 2026-12-27). Rev. 4 applied the user's review and was approved in round 3; rev. 5 applies its LOW findings
> **Branch:** `feat/s4-sales`
> **Complexity:** COMPLEX. 2 migrations (4 enum values, 1 API function, 1 changed trigger function), 2 new pages (one only redirects), 1 changed form, a seed that follows the calendar, 2 new dependencies (`recharts`, `react-is`), both approved.

---

## 1. Overview

One SQL function checks the four new permissions and returns the month in totals, only for the parts that the caller can see. `src/server/dashboard/` turns them into net amounts, positions, percentages and days. The page shows own progress, company progress, the ranking and two charts. The permissions form warns about parts that show what another permission hides.

### 1.1 Why a function, and not wider policies

Sellers need the totals of their colleagues, not their sales. A wider policy on `sales` would give them every row through the API. The function runs with its own rights, checks each permission first, and returns only totals, goals and names.

### 1.2 What is not affected

- **Policies and tables:** no change. A seller still reads only their own sales, and goals or members only with those permissions.
- **`sales_total` and the Sales page:** no change.
- **Webhook:** its sales count like any other.

## 2. Requirements

### 2.1 Functional

- **FR-1** `public.dashboard` returns the totals of one month, only for the parts the caller can see. *(D2, D3, D13, D18; AC1, AC7, AC8, AC9)*
- **FR-2** Any month that is missing, invalid or after the current one becomes the current one, in the function and on the page. *(D17; AC13)*
- **FR-3** Own progress and Company progress show sold, returned, net, goal, percentage, difference, and the number of sales and returns. *(D1, D2, D3, D9; AC1, AC8)*
- **FR-4** The ranking lists all sellers, in three orders and two directions, with shared positions. *(D3 to D7; AC3, AC13)*
- **FR-5** Percentages have two decimals and never reach 100% early. *(D8; AC4)*
- **FR-6** The daily chart has one bar for each day of the month. *(D10; AC5)*
- **FR-7** The accumulated chart compares the net total with an even pace to the goal. *(D11; AC6)*
- **FR-8** Four permissions exist, are defaults, and reach existing sellers only if they already have Goals and, for the ranking, also Members. *(D12, D15; AC10)*
- **FR-9** The permissions form warns about conflicts, without blocking. *(D14; AC11)*
- **FR-10** An organization opens on the dashboard, or on Sales without any of the four permissions. *(D16; AC9, AC12)*
- **FR-11** Loading the seed moves its sales and returns so that they end today. *(D19; AC14)*

### 2.2 Non-functional

- **NFR-1 (isolation)** The function refuses everyone without any of the four permissions with one error (42501), and `anon` cannot run it. *(D18; AC9)*
- **NFR-2 (consistency)** One call reads everything from one snapshot. Sums in TypeScript use whole cents. *(D18; AC1)*
- **NFR-3 (accessibility)** Each chart has a table with its numbers. No information depends on color alone. Everything works with the keyboard. *(D22; AC11, AC15)*
- **NFR-4 (layout)** No sideways scrolling at 375 px, also with six links in the navigation. *(AC15)*
- **NFR-5 (weight)** Only the dashboard loads Recharts. *(D21)*

### 2.3 Constraints

- **CON-1** New enum values cannot be used in the transaction that adds them, so there are two migration files. *(story §2)*
- **CON-2** Schema changes only through migrations, applied by the agent only to the local database.
- **CON-3** `supabase/seed.sql` must be identical on every run of the generator. *(D19)*

### 2.4 Extensions

Technical details settled during the implementation. None changes a decision of the story:

- The seed test skips its other checks when the data is not the one of the seed, so that only one failure appears (§5.2, step 1).
- `formatShortMoney` uses up to two decimals, because with one the axis showed R$1,050 as "R$1.1K".
- The pop-up says "will see it there" when the only information is the company total.
- In the pop-up and in the note, "Charts" takes the plural ("Charts show goals") and the other pages the singular.
- The README asks for a reset before `test:db` in general, because tests of earlier stories also need it after the app was used.
- The links of the order always have the month in the address.

## 3. Technical approach

### 3.1 Migrations

`supabase/migrations/20261229120000_dashboard_permissions.sql`:

```sql
-- S4a: one permission for each part of the dashboard.
-- In its own file, because a new enum value cannot be used in the transaction that adds it.
alter type public.seller_permission add value 'view_own_progress';
alter type public.seller_permission add value 'view_company_progress';
alter type public.seller_permission add value 'view_ranking';
alter type public.seller_permission add value 'view_charts';
```

`supabase/migrations/20261229120100_dashboard.sql`:

```sql
create or replace function private.grant_default_permissions()
-- same as today, plus the four new permissions

-- Existing sellers do not get a part that shows what a manager hid from them.
insert into public.seller_permissions (organization_id, seller_id, permission)
select g.organization_id, g.seller_id, d.permission
from public.seller_permissions g
cross join unnest(
  array['view_own_progress', 'view_company_progress', 'view_ranking', 'view_charts']
    ::public.seller_permission[]
) as d (permission)
where g.permission = 'view_goals'
  and (d.permission <> 'view_ranking' or exists (
    select 1
    from public.seller_permissions m
    where m.organization_id = g.organization_id
      and m.seller_id = g.seller_id
      and m.permission = 'view_members'
  ));

-- The totals of a month, given by any of its days. Without a month, or with one after the current
-- one, returns the current month, so that nobody reads future goals here.
-- A part that the caller cannot see is null. "own" is also null for owners and managers.
-- Security definer: sellers cannot read the sales of others. Returns only totals, goals and names.
create function public.dashboard(organization_id uuid, month date default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  sees_own boolean := private.can(organization_id, 'view_own_progress');
  sees_company boolean := private.can(organization_id, 'view_company_progress');
  sees_ranking boolean := private.can(organization_id, 'view_ranking');
  sees_charts boolean := private.can(organization_id, 'view_charts');
  today date;
  first_day date;
  next_month date;
begin
  if not (sees_own or sees_company or sees_ranking or sees_charts) then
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
    with month_sales as (
      select s.seller_id, s.sold_on as day, s.amount
      from public.sales s
      where s.organization_id = dashboard.organization_id
        and s.sold_on >= first_day and s.sold_on < next_month
        and s.canceled_at is null
    ),
    month_returns as (
      select s.seller_id, r.sale_id, r.returned_on as day, r.amount
      from public.sale_returns r
      join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
      where r.organization_id = dashboard.organization_id
        and r.returned_on >= first_day and r.returned_on < next_month
        and r.canceled_at is null
    ),
    -- Sales whose last missing part was returned in this month.
    full_returns as (
      select s.seller_id
      from public.sales s
      join public.sale_returns r
        on r.organization_id = s.organization_id and r.sale_id = s.id and r.canceled_at is null
      where s.organization_id = dashboard.organization_id
        and s.id in (select v.sale_id from month_returns v)
      group by s.id
      having sum(r.amount) = s.amount and max(r.returned_on) < next_month
    ),
    month_goals as (
      select g.seller_id, g.target_amount
      from public.goals g
      where g.organization_id = dashboard.organization_id and g.period = first_day
    ),
    seller_totals as (
      select m.id, m.user_id, m.display_name,
        coalesce(a.sold, 0) as sold, coalesce(a.sale_count, 0) as sale_count,
        coalesce(b.returned, 0) as returned, coalesce(b.return_count, 0) as return_count,
        coalesce(c.full_return_count, 0) as full_return_count,
        g.target_amount as goal
      from public.memberships m
      left join (
        select v.seller_id, sum(v.amount) as sold, count(*) as sale_count
        from month_sales v group by v.seller_id
      ) a on a.seller_id = m.id
      left join (
        select v.seller_id, sum(v.amount) as returned, count(*) as return_count
        from month_returns v group by v.seller_id
      ) b on b.seller_id = m.id
      left join (
        select v.seller_id, count(*) as full_return_count
        from full_returns v group by v.seller_id
      ) c on c.seller_id = m.id
      left join month_goals g on g.seller_id = m.id
      where m.organization_id = dashboard.organization_id and m.role = 'seller'
    )
    select jsonb_build_object(
      'today', today,
      'month', first_day,
      'own', case when sees_own then (
        select jsonb_build_object(
          'sold', t.sold, 'returned', t.returned,
          'sale_count', t.sale_count, 'return_count', t.return_count, 'goal', t.goal
        )
        from seller_totals t
        where t.user_id = auth.uid()
      ) end,
      'company', case when sees_company then jsonb_build_object(
        'sold', (select coalesce(sum(v.amount), 0) from month_sales v),
        'returned', (select coalesce(sum(v.amount), 0) from month_returns v),
        'sale_count', (select count(*) from month_sales),
        'return_count', (select count(*) from month_returns),
        'goal', (select g.target_amount from month_goals g where g.seller_id is null)
      ) end,
      'ranking', case when sees_ranking then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', t.display_name, 'sold', t.sold, 'returned', t.returned,
          'sale_count', t.sale_count, 'return_count', t.return_count,
          'full_return_count', t.full_return_count, 'goal', t.goal
        ) order by t.display_name, t.id), '[]')
        from seller_totals t
      ) end,
      'charts', case when sees_charts then jsonb_build_object(
        'goal', (select g.target_amount from month_goals g where g.seller_id is null),
        -- Net amounts, only for days with sales or returns.
        'days', (
          select coalesce(
            jsonb_agg(jsonb_build_object('day', d.day, 'net', d.net) order by d.day), '[]'
          )
          from (
            select v.day, sum(v.amount) as net
            from (
              select a.day, a.amount from month_sales a
              union all
              select b.day, -b.amount from month_returns b
            ) v
            group by v.day
          ) d
        )
      ) end
    )
  );
end;
$$;

revoke execute on function public.dashboard(uuid, date) from public, anon, authenticated;
grant execute on function public.dashboard(uuid, date) to authenticated;
```

The existing indexes on `(organization_id, sold_on)`, `(organization_id, returned_on)` and `(organization_id, sale_id)` serve it.

**Rollback** (only here, not a file). The enum values stay, unused, because Postgres cannot remove them (story R8):

```sql
drop function public.dashboard(uuid, date);
create or replace function private.grant_default_permissions() -- the S3a version
delete from public.seller_permissions
where permission in ('view_own_progress', 'view_company_progress', 'view_ranking', 'view_charts');
```

### 3.2 Access

| Data | Owner, manager | Seller with some of the four | Seller with none | Other organization | Signed out |
| --- | --- | --- | --- | --- | --- |
| `public.dashboard` | company, ranking, charts | only those parts; the others are null | 42501 | 42501 | permission denied |
| Dashboard page and link | yes | yes, with those parts | 404, no link | 404 | sign-in page |
| `sales`, `sale_returns` of others | yes | no | no | no | no |

### 3.3 Server: `src/server/dashboard/`

**`schema.ts`**
- `orderSchema`: `z.enum(["net", "goal", "sales"]).catch("net")`. `directionSchema`: `z.enum(["desc", "asc"]).catch("desc")`.
- `dashboardSchema`: the JSON of the function. `dashboard` is typed as `Json`, so it is parsed with Zod.

**`service.ts`** — `getDashboard(organizationId, { month, order, direction })`:
1. `requireAnyPermission(organizationId, DASHBOARD_PERMISSIONS)`, new in `src/server/organizations/service.ts`, next to `requirePermission`.
2. Calls the function with `<month>-01` if `isMonth(month)`, or without a month.
3. A 42501, when the permissions were removed in the meantime, gives the 404 page. Other errors are thrown.
4. Parses the answer and returns `buildDashboard(data, order, direction)`, plus the valid `order` and `direction`.

**`view.ts`** — pure functions, in whole cents. `toCents`, today repeated in `src/server/goals/summary.ts:5` and `src/server/sales/view.ts:23`, moves to `src/lib/money.ts` and all three use it:
- `percentOf(netCents, goalCents)`: null without a goal; otherwise `Number(BigInt(netCents) * BigInt(10_000) / BigInt(goalCents)) / 100`. BigInt division drops the rest, for negative numbers too, is exact for any amount, and has no `-0`.
- `summarize(totals)`: `sold`, `returned`, `net`, `saleCount`, `returnCount`, `goal`, `percent` and `difference` (net minus goal, or null).
- `rankSellers(sellers, order, direction)`: the value is the net, the exact ratio of net to goal, or `sale_count - full_return_count`. The position is one more than the number of sellers with a higher value, which gives 1, 1, 3, and is the same in both directions. The list is sorted by value in the chosen direction, and equal values by name (`localeCompare`, "en"), keeping the order of the function when the names are equal too. By ratio, sellers without a goal come last in both directions, with position `null`.
- `listDays(charts, month, today)`: one item for each day of the month, `{ day, net, accumulated, pace }`.
  - `lastDay`: for a past month, its last day. For the current one, today or the last day in `days`, whichever is later.
  - Up to `lastDay`, `net` is the net of the day or 0, and `accumulated` is the sum so far. After it, both are null.
  - `pace`: goal × day of the month ÷ days in the month, rounded to cents, for all days; null without a goal.
- `buildDashboard(data, order, direction)`: `month` and `currentMonth` (`YYYY-MM`), `own`, `company`, `ranking` and `days`. A part that came as null stays null.

### 3.4 Landing page

- `src/lib/paths.ts`: `organizationHome(id)` returns `/org/<id>`. New `landingPage(id, permissions)` returns `/org/<id>/dashboard` with any of `DASHBOARD_PERMISSIONS`, or `/org/<id>/sales`.
- New `src/app/org/[orgId]/page.tsx`: `requireOrganization`, then `redirect(landingPage(...))`.
- The five callers do not change. The permission is checked when the organization opens, so a link kept from before a change still works.

### 3.5 Dashboard page: `src/app/org/[orgId]/dashboard/`

`page.tsx`, a server component, from top to bottom. Parts that are null do not appear.

1. `MonthNav` with `lastMonth={currentMonth}`. It gets an optional `query` (`Record<string, string>`), added to its three links. The page sends `order` and `direction` when they are not the default. Goals and Sales do not send it.
2. **Own progress** card, titled "Your month", and **Company progress** card, titled "Company". Both use `progress-card.tsx`:
   - Three numbers side by side, one above the other on small screens, in a `<dl>`: "Sold" with "159 sales" below, "Returned" with "11 returns" below, and "Net" ("sold − returned" below), larger than the other two.
   - The bar, "75.23% of R$175,000.00", and "R$43,338.53 left", or "Goal reached" with a check icon and, if above, "R$1,000.00 above the goal". Without a goal: "No goal for this month."
3. **Ranking** card:
   - `<nav aria-label="Order">` with three links: "Net amount", "% of goal", "Number of sales". The current one has `aria-current="true"`. After them, one link turns the direction around: it shows an arrow and the current direction ("Highest first" or "Lowest first"), and its accessible name says what it does ("Highest first. Change to lowest first"). All keep the month and use `scroll={false}`.
   - With the order by number of sales: "Sales returned in full do not count in this order."
   - An `<ol>` without its own numbers. Each item has, at every width: position, name and net amount; the bar with "68.26% of R$49,000.00"; and "Sold R$35,441.96 (39 sales) · Returned R$1,990.20 (4 returns)". Without a goal: "No goal", without a bar. A null position shows "–", with "No position" for screen readers.
   - Without sellers: "No sellers have joined yet."
4. **Sales per day** card, with "Net amount: sold − returned", and **Accumulated** card, each with its chart and a `<details>` "Show as a table". Both always appear with the Charts part. In a month without sales or returns, the bars and the accumulated total are zero, and the even pace shows if there is a goal.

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
- `src/lib/money.ts` gets `formatShortMoney`, for the axis, and `formatPercent`, always with two decimals.
- `src/app/globals.css`: `--chart-1` becomes blue, `#257de0` in light and `#338ced` in dark. Both passed the contrast check against the card color of each theme. The track of the bar is the same color at 20%. Other pages can use it as `chart-1`.

**Dependencies:** `recharts` 3 and `react-is` 19.3.1, the exact version of `react`.

### 3.6 Navigation

`organization-nav.tsx` gets `showDashboard`, with "Dashboard" as the first link. The row wraps when it does not fit.

### 3.7 Permissions form

`src/lib/permissions.ts`:
- New group "Dashboard", between Sales and View. Its values are exported as `DASHBOARD_PERMISSIONS`.

| Value | Label | Note | Also shows |
| --- | --- | --- | --- |
| `view_own_progress` | Own progress | "Their own sales, returns and goal." | Goals |
| `view_company_progress` | Company progress | "The company total and goal." | Goals |
| `view_ranking` | Ranking | "The totals and goals of every seller." | Goals, Members, Own progress |
| `view_charts` | Charts | "Company sales per day, and the total against the goal." | Goals, Company progress |
| `view_goals` | Goals (as today) | | Members |

- `findConflicts(marked)` returns pairs `{ page, hidden }`: the page is on and something it shows is off.
- `resolveConflicts(marked, conflicts, turnedOn)`: if the change turned something on, adds the hidden ones of these conflicts; otherwise, removes their pages. It does not go further: a conflict that this creates opens no second pop-up and appears in the note.

`permissions-form.tsx`: each change of a checkbox, also of "Everything in …", is applied at once. If it creates pairs that did not exist before, a pop-up opens about those pairs:

- **Title:** "This seller will still see hidden information".
- **Text:** one sentence for each page, then what is off. Goals is "goals", Members is "the names of other sellers", Own progress is "their own numbers", and Company progress is "the company total". For example: "Ranking shows goals and the names of other sellers. This seller will see them there, even with Goals and Members off."
- **Buttons:** after turning something on, "Turn on Goals and Members too"; after turning something off, "Turn off Ranking too", with the names of the pairs. The other button is always "Keep as it is", and Escape does the same.
- When it closes, the focus goes back to the checkbox. Radix only does this by itself when the dialog has a trigger, so the form does it in `onCloseAutoFocus`.
- While there are conflicts, a note above the Save button has one sentence for each page: "Ranking shows goals and the names of other sellers, although Goals and Members are off."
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
| `supabase/migrations/20261229120000_dashboard_permissions.sql`, `20261229120100_dashboard.sql` | new |
| `supabase/tests/dashboard.test.sql`, `dashboard_seed.test.sql` | new |
| `supabase/tests/{permissions,sales,tenant_isolation}.test.sql` | new defaults, new function |
| `scripts/generate-seed.ts`, `supabase/seed.sql` | dates |
| `src/server/dashboard/{schema,service,view}.ts` | new |
| `src/app/org/[orgId]/page.tsx`, `src/app/org/[orgId]/dashboard/{page,charts,progress-bar,progress-card}.tsx` | new |
| `src/components/ui/alert-dialog.tsx` | new |
| `src/components/month-nav.tsx`, `src/lib/{paths,permissions,money}.ts`, `src/app/globals.css`, `src/server/goals/summary.ts`, `src/server/sales/view.ts` (only `toCents`), `src/server/organizations/service.ts` | changed |
| `src/app/org/[orgId]/{layout,organization-nav}.tsx`, `.../permissions/permissions-form.tsx` | changed |
| `src/types/database.ts` | generated |
| `package.json`, `package-lock.json` | `recharts`, `react-is` |
| `tests/server/dashboard/{service,view}.test.ts`, `tests/lib/permissions.test.ts` | new |
| `tests/lib/{paths,money}.test.ts`, `tests/server/permissions/schema.test.ts`, `tests/server/actions.test.ts`, `tests/server/organizations/service.test.ts` | changed |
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

- Sold, returned, both counts, sellers and days of a month with sales, a canceled sale, a partial and a full return, and a canceled return. A return this month of a sale from last month counts this month. *(AC7)*
- `full_return_count`: 0 for a partial return; 1 when a second return completes the sale, in the month of that second return and not in the month of the first; 0 again when that return is canceled. *(AC3)*
- For the company, sold minus returned equals the same sum over `ranking`, the sum of the days, and `sales_total` for a manager. *(AC1)*
- A month with only returns has a negative net. A month with nothing has 0, all sellers and no days. An organization without sellers has empty lists.
- Goals of the company and of sellers, and null where there are none.
- Without a month, with next month, with 1999, and with `infinity` and `-infinity` → the current month, without goals of next month. A day in the middle of a past month → that month. *(AC13)*
- A sale dated tomorrow in the same month is in the totals and in `days`; the test creates it only when tomorrow is in the same month.
- Each of the four permissions alone, without Goals and Members → only that part is not null. The own part has only the numbers of the caller. That seller still reads no sales of others, goals or other members from the tables. *(AC8)*
- An owner and a manager get everything except `own`. *(AC8)*
- A seller with none of the four, a member of another organization and an unknown id → the same 42501. *(AC9)*
- A new seller, also through `accept_invitation`, has the four permissions. *(AC10)*

### 5.2 `supabase/tests/dashboard_seed.test.sql`

1. Checks that the data is the one of the seed: the numbers of the table below, 25 canceled sales (17 and 8) and no canceled return. If not, one failure says "Run `npx supabase db reset` first".
2. In both organizations, the first sale is 53 days before the last one, no day is after today, and no time is after now. *(AC14)*
3. Moves the dates back so that the last day is 2026-12-24, in the same transaction, and compares, as the owner of each organization: *(AC2)*

| December 2026 | Sold | Returned | Net | Sales | Returns | In full | Goal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Aurora Home Stores** | 138,273.00 | 6,611.53 | 131,661.47 | 159 | 11 | 5 | 175,000 |
| Dorthy Dibbert | 35,441.96 | 1,990.20 | 33,451.76 | 39 | 4 | 2 | 49,000 |
| Hulda Nicolas | 26,674.14 | 52.95 | 26,621.19 | 31 | 1 | 0 | 29,500 |
| Maxie Ferry | 26,927.88 | 2,497.19 | 24,430.69 | 32 | 3 | 1 | 28,000 |
| Alena Boehm | 23,785.33 | 120.07 | 23,665.26 | 26 | 1 | 0 | 46,500 |
| Ophelia West | 25,443.69 | 1,951.12 | 23,492.57 | 31 | 2 | 2 | 20,000 |
| **Harbor Sports** | 91,810.18 | 2,617.27 | 89,192.91 | 107 | 4 | 2 | 100,000 |
| Evalyn Schultz | 34,397.34 | 857.10 | 33,540.24 | 36 | 1 | 0 | 40,500 |
| Gerson Hermiston | 32,979.15 | 1,135.56 | 31,843.59 | 43 | 1 | 1 | 26,000 |
| Opal Klocko | 24,433.69 | 624.61 | 23,809.08 | 28 | 2 | 1 | 32,000 |

The function returns "In full" only for each seller; the company row is their sum. The net is calculated by the test from sold and returned.

The whole seed, for step 1:

| | Sales | Sum of sales | Returns | Sum of returns | Goals | Sum of goals |
| --- | --- | --- | --- | --- | --- | --- |
| Aurora | 386 | 345,674.75 | 20 | 14,684.84 | 144 | 9,663,500 |
| Harbor | 248 | 213,807.50 | 15 | 8,816.98 | 96 | 5,876,000 |

More numbers to compare in step 3:

- November 2026: Aurora sold 193,654.35 and returned 8,073.31, with 210 sales, 9 returns and goal 240,000; Harbor sold 114,328.15 and returned 6,199.71, with 133 sales, 11 returns and goal 145,000.
- Days, Aurora: 2026-12-01 368.16, 2026-12-05 10,933.82, 2026-12-24 1,557.85. Harbor: 2026-12-11 134.63, 2026-12-12 9,668.69, 2026-12-24 3,216.81, and a negative day, 2026-11-24, -376.27.

These numbers were calculated from the text of `supabase/seed.sql` by a separate script, without the database.

### 5.3 `supabase/tests/tenant_isolation.test.sql`

- `dashboard` for organization B, by a member of A → 42501. `anon` → permission denied. The existing check of functions open to `anon` still finds only the webhook. *(AC9)*

### 5.4 Vitest

- `tests/server/dashboard/view.test.ts`:
  - `percentOf`: 99.999% → 99.99, exactly 100, 250, -0.567% → -0.56, -0.001% → 0 (and not `-0`), the largest amounts allowed, without a goal → null. *(AC4)*
  - `rankSellers`: the three orders in both directions; positions do not change with the direction; ties at 1, 1, 3, by name; equal shown percentages with different ratios do not tie; without a goal, last in both directions and without a position; sellers with 0 and below 0; sales returned in full do not count, partial ones do. *(AC3)*
  - `listDays`: past month, current month, first day of a month, February of a leap year, days without sales, a negative day, a sale dated tomorrow, a month without sales or returns, and with and without a goal; the last `accumulated` equals the net of the company; `pace` ends at the goal; no cent is lost with 0.1 + 0.2. *(AC5, AC6)*
  - `summarize`: without a goal, with a goal not reached, reached, above and negative. *(AC1)*
  - `buildDashboard`: each part null on its own. *(AC8)*
- `tests/server/dashboard/service.test.ts`: asks for any of the four permissions; the month sent for a valid, missing and invalid value; an invalid order and direction → the defaults; 42501 → 404; another error is thrown. *(AC9, AC13)*
- `tests/server/organizations/service.test.ts`: `requireAnyPermission` with one, none, and as a manager. *(AC9)*
- `tests/lib/permissions.test.ts`: `findConflicts` finds each pair of the table in §3.7 and nothing else; for the 64 combinations of the Dashboard and View groups and every single change, accepting the suggestion ends the conflicts of the pop-up. With everything on, turning Members off and accepting also turns Goals and Ranking off, and leaves Own progress, Company progress and Charts in conflict with Goals. *(AC11)*

- `tests/lib/paths.test.ts`: `organizationHome`, and `landingPage` with each of the four permissions and with none. *(AC12)*
- `tests/server/actions.test.ts:151` and `:158`: creating an organization and accepting an invitation now go to `/org/<id>`; the names of the tests no longer say "Sales". *(AC12)*
- `tests/lib/money.test.ts`: `formatShortMoney`, also negative, and `formatPercent` with 0, 75.2 and above 1,000.

### 5.5 Commands and checks

- Before the first reset, on the local database as S3b left it: remove "Goals" from one seller and "Members" from another, then `npx supabase migration up`. The first gets none of the four, the second gets all but the ranking, and the others get the four. *(AC10)*
- `npm run db:seed` twice → the same file. The diff of `supabase/seed.sql` has only the new statements. *(AC14)*
- `npx supabase db reset`. The last `sold_on` of each organization is today, and there are still 25 canceled sales. *(AC14)*
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:db`.
- `npm ls react-is`: the version that Recharts uses is 19.3.1.

### 5.6 Manual

At 1280 px and at 375 px, once with the keyboard only:

1. `owner@aurora.example` signs in and lands on the dashboard, without "Your month". The net equals the one on Sales. The six links of the navigation fit without scrolling sideways.
2. They try the three orders in both directions and go to the previous month. The order stays. There is no link past the current month.
3. They check both charts: tooltips, days to come, the dashed line, and the tables.
4. They record a sale, and a return of an older sale, and go back to the dashboard: sold, returned, net, ranking and today's bar change.
5. In the permissions of `seller2`, they turn Charts, Ranking and Company progress off, in this order, and save. `seller2` sees only "Your month": sold, returned, net, goal and what is left.
6. The owner opens the permissions of `seller2` again:
   - Goals off, "Keep as it is": Own progress stays on, the focus returns to the Goals checkbox, and the note appears. Goals on: the note disappears.
   - Goals off, "Turn off Own progress too": both are off.
   - Members off, Ranking on, Escape: Ranking stays on, the others off, and the note appears.
   - Ranking off and on again, accepting the suggestion: Goals, Members and Own progress are on.
   - Everything in Dashboard on. Members off, "Turn off Ranking and Goals too": no second pop-up opens, and the note lists the three other parts.
   - Everything in Dashboard on, then off. They save.
7. `seller2` signs in and lands on Sales, without a Dashboard link. The address of the dashboard is a 404.
8. A new organization opens on a readable, empty dashboard. The switcher then opens each organization on its dashboard.
9. The owner invites a new seller. Accepting the invitation opens the dashboard, and so does the link shown when that seller opens another invitation to the same organization. (The same invitation, already used, still shows "Invitation not available", as in S1.)

## 6. Risks and points of attention

- **`least` with null** in the seed (§3.8). The check of 25 canceled sales in 5.2 and 5.5 catches it.
- **Recharts and React 19:** with the old `react-is`, charts can be empty without an error. Checked in 5.5 and 5.6.
- **Negative bars:** the rounded end must be at the bottom. Checked by eye in 5.6, with a test return.
- **`test:db` after local changes:** the seed test fails until a reset, by design, with a message. CI always starts from a new database.
- **Between the migration and the new version of the app,** saving permissions with the old form removes the four new permissions, because the old form does not know them. Deploy both together.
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

**User's review of rev. 3 (rev. 3 → rev. 4, 2026-12-27)**

- Four permissions → §3.1, §3.2, §3.7. Sold and returned apart, and sales returned in full → §3.1, §3.3, §3.5, §5.2. Two directions → §3.3, §3.5. Two decimals → §3.3. The same list as in story §7.

**Round 3 (rev. 4 → rev. 5)**

- C8 → no change: the user asked to show only the totals sold and returned. Pointed out at delivery.
- C9 → FR-8 and the comment in §3.1.
- C10 → §3.7, §5.4 and §5.6.
- C11 → §5.6, steps 5 and 6.
