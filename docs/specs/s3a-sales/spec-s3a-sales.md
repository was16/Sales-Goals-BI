# Spec — Sales, returns and seller permissions (S3a)

> **Story:** [story-s3a-sales.md](story-s3a-sales.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (approved as rev. 3, score 4.8, 2026-12-26). Approved in round 2; rev. 3 applies its two LOW findings
> **Branch:** `feat/s3-sales`
> **Complexity:** COMPLEX. 1 migration (3 tables, 1 column, 7 new API functions, 1 changed function, 2 changed policies), 3 new pages, 4 changed pages, no external integration, no new dependency.

---

## 1. Overview

Members record sales, cancel them on the same day and register returns from the next day on. Owners and managers choose what each seller can do and see. As in S2, the database owns the rules that must never be broken, and each write is one SQL function that also logs it. The server modules validate input and translate errors; pages only present.

### 1.1 Why the database decides what day it is

Every rule here depends on "today" in the organization's time zone. `private.day_at` computes it from a time zone and an instant. The write functions use it with `now()`, and the page gets the same value from `current_day`. The day is stored with the sale (`sold_on`) or return (`returned_on`), so a later time zone change moves nothing (D8). The app does no time zone arithmetic.

### 1.2 Why permissions are rows

`seller_permissions` has one row per permission granted. S4 adds the dashboard permission with one more enum value. A trigger on `memberships` grants the defaults, so invitations, the seed and test fixtures all get them without repeating the list. Owners and managers have no rows, because their role already allows everything (D14).

### 1.3 What is not affected

- **Invitations:** `accept_invitation` stays as it is; the trigger runs inside it. Only its landing page changes.
- **`set_goal` and `remove_goal`:** only owners and managers call them.
- **`src/proxy.ts` and `updateSession`:** they already cover the new pages.
- **`current_month`:** stays, for Goals.

## 2. Requirements

### 2.1 Functional

- **FR-1** Members with permission record a sale from an amount. The database sets the day, the moment and the number. Owners and managers must choose a seller; a seller always records for themselves. *(D7, D9, D14, D16; AC1, AC2)*
- **FR-2** Sale numbers are sequential in each organization, start at 1 and never repeat. They are shown as `#1042`. *(D18, D31; AC3)*
- **FR-3** Amounts follow the S2 rules, in the form and in the database. *(D27; AC4)*
- **FR-4** A sale can be canceled while its day is today, if it has no return that counts. It is never edited or deleted. *(D2, D3; AC5)*
- **FR-5** From the day after the sale, returns can be registered up to the amount left. They count on the day they are registered. *(D4, D5, D7; AC6, AC7)*
- **FR-6** A return can be canceled while its day is today, with the same permission. *(D6; AC8)*
- **FR-7** Days are stored in the organization's time zone and never recalculated. *(D8; AC9)*
- **FR-8** Sellers need `cancel_sales` or `return_sales` to do FR-4, or FR-5 and FR-6, and only for their own sales. *(D11, D14, D16; AC10)*
- **FR-9** Sellers read only their own sales and returns, always. Owners and managers read all of them. *(D10, D17; AC11)*
- **FR-10** Owners and managers change the permissions of a seller on a page with two groups. *(D11-D14; AC12)*
- **FR-11** Current and new sellers get the default permissions. *(D15; AC13)*
- **FR-12** `view_goals` and `view_members` control the pages, their links and the API. *(D21, D22; AC14)*
- **FR-13** Sales is the landing page. *(D23; AC15)*
- **FR-14** Every write adds one audit entry in the same transaction. *(D13, D19; AC16)*
- **FR-15** The first sale locks the currency for good. *(D20; AC17)*
- **FR-16** The Sales page shows one month, up to the current one, with its net total and lists of 50, newest first. *(D24, D25, D30; AC7, AC19)*
- **FR-17** A sale opens by its exact number, in any month. *(D29, D30; AC23)*
- **FR-18** Canceling asks for confirmation. *(D26; AC5, AC8)*
- **FR-19** The seed has sales, canceled sales, returns and one seller per organization who can cancel and return. *(AC20)*

### 2.2 Non-functional

- **NFR-1** Tenant isolation: RLS, composite foreign keys, no direct writes, no access for `anon`. *(AC18)*
- **NFR-2** Requests that arrive at the same time are safe: every write function locks the organization row, after checking the caller's permission. *(D31; AC3, AC6, AC17)*
- **NFR-3** The monthly total is added up by Postgres, never from a list the API may cut at 1,000 rows. *(AC19)*
- **NFR-4** The pages work with the keyboard and at 375 px and 1280 px. *(AC21)*

### 2.3 Constraints

- **CON-1** No service role key and no new dependency.
- **CON-2** Schema changes only in a new migration; types generated with `npm run db:types`.
- **CON-3** Input validated with Zod; rules in `src/server/` or in SQL functions.

### 2.4 Extensions to the story

- The page of a canceled sale does not show the amount returned or the amount left: the first would always be zero, and nothing can be returned. Accepted by the user for now (2026-12-26); the design will be reviewed later. *(story D30)*

During implementation, the wording of AC15 and of step 11 in §5.7 was corrected to match how S1 treats used invitations. No behavior changed.

## 3. Technical approach

### 3.1 Migration `supabase/migrations/20261227120000_sales_and_permissions.sql`

**Tables**

```sql
create type public.seller_permission as enum
  ('record_sales', 'cancel_sales', 'return_sales', 'view_goals', 'view_members');

-- Not readable by clients: organizations has column grants (S2).
alter table public.organizations add column sale_count int not null default 0;

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number int not null check (number > 0),
  seller_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  occurred_at timestamptz not null default now(),
  -- The day in the organization's time zone when the sale was recorded. Never recalculated.
  sold_on date not null,
  canceled_at timestamptz,
  unique (organization_id, number),
  unique (organization_id, id),
  foreign key (organization_id, seller_id) references public.memberships (organization_id, id)
);
create index sales_organization_id_sold_on_idx on public.sales (organization_id, sold_on);

create table public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sale_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  returned_at timestamptz not null default now(),
  returned_on date not null,
  canceled_at timestamptz,
  foreign key (organization_id, sale_id) references public.sales (organization_id, id)
);
create index sale_returns_organization_id_returned_on_idx
  on public.sale_returns (organization_id, returned_on);
create index sale_returns_organization_id_sale_id_idx
  on public.sale_returns (organization_id, sale_id);

create table public.seller_permissions (
  -- No foreign key of its own to organizations: the one below already covers it, and with both the
  -- API would see two ways from memberships to organizations and refuse queries that join them.
  organization_id uuid not null,
  seller_id uuid not null,
  permission public.seller_permission not null,
  primary key (organization_id, seller_id, permission),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id) on delete cascade
);
```

**Private helpers.** All have an empty `search_path`. `execute` is revoked from `public`, `anon` and `authenticated`, then granted to `authenticated` only for `can` and `is_self`, which policies use.

| Function | Behavior |
| --- | --- |
| `day_at(time_zone text, instant timestamptz) → date` | `(instant at time zone time_zone)::date` |
| `can(org_id uuid, needed seller_permission) → boolean` | `security definer`. True if the caller is an owner or manager of the organization, or a seller of it with that permission |
| `is_self(member_id uuid) → boolean` | `security definer`. True if the membership belongs to `auth.uid()` |
| `lock_organization_for(org_id uuid, needed seller_permission) → organizations` | `security definer`. Raises `42501` ("You do not have permission to do this") unless `can`, then returns the row `for no key update`, as `lock_organization` does |
| `check_amount(amount numeric)` | Raises `SG005` for null, NaN, zero, negative, above 9999999999.99 or more than two decimals. `set_goal` keeps its own check, so that S2 code does not change |
| `writable_sale(org_id uuid, sale_id uuid) → sales` | `security definer`. The sale of that organization, if the caller is an owner or manager or it is their own; otherwise `SG008`. An unknown sale and someone else's give the same error |
| `grant_default_permissions()` | `security definer` trigger function: inserts `record_sales`, `view_goals` and `view_members` |

```sql
create trigger grant_default_permissions
  after insert on public.memberships
  for each row when (new.role = 'seller')
  execute function private.grant_default_permissions();
```

The migration also inserts the three defaults for the sellers that already exist.

**API functions.** All are `security definer` with an empty `search_path`, except `sales_total`. `execute` is revoked from `public` and `anon` and granted to `authenticated`.

| Function | Steps after locking the organization |
| --- | --- |
| `record_sale(organization_id uuid, amount numeric, seller_id uuid default null) → int` | Needs `record_sales`. For a seller: the credited member is the caller, and another `seller_id` raises `42501`. For the others: `seller_id` must be a seller of the organization, or `SG004` (also when null). `check_amount`. Adds 1 to `sale_count` and uses the result as `number`. Inserts with `sold_on = day_at(time_zone, now())`. Logs `sale.recorded`. Returns the number |
| `cancel_sale(organization_id uuid, sale_id uuid) → void` | Needs `cancel_sales`. `writable_sale`. Already canceled: `SG009`. `sold_on < today`: `SG010`. Has a return that is not canceled: `SG011`. Sets `canceled_at`. Logs `sale.canceled` |
| `return_sale(organization_id uuid, sale_id uuid, amount numeric) → void` | Needs `return_sales`. `writable_sale`. Canceled: `SG009`. `sold_on >= today`: `SG012`. `check_amount`. Amount above the sale minus its returns that are not canceled: `SG013`. The sum of the returns uses `coalesce(…, 0)`, because the sum of no rows is null and would skip the check. Inserts with `returned_on = today`. Logs `return.recorded` |
| `cancel_return(organization_id uuid, return_id uuid) → void` | Needs `return_sales`. Finds the return in the organization, then `writable_sale` for its sale; either missing raises `SG008`. Already canceled: `SG009`. `returned_on < today`: `SG010`. Sets `canceled_at`. Logs `return.canceled` |
| `set_seller_permissions(organization_id uuid, seller_id uuid, permissions seller_permission[]) → void` | Uses the existing `lock_organization` (owner or manager). Not a seller of the organization: `SG004`. A null array or a null element raises `22004`. Ignores repeated values. Same set as before: returns without logging. Replaces the rows. Logs `permissions.changed` |
| `current_day(organization_id uuid) → date` | Like `current_month`: null for non-members. No lock |
| `sales_total(organization_id uuid, month date) → numeric` | `security invoker`, so RLS limits a seller to their own rows. Sales with `sold_on` in the month minus returns with `returned_on` in the month, both without canceled ones. Each sum uses `coalesce(…, 0)`, so a month without sales or without returns still has a total. No lock |

| Code | Meaning |
| --- | --- |
| SG008 | The sale or return was not found, or belongs to someone the caller cannot act for |
| SG009 | Already canceled |
| SG010 | The day is over, so it can no longer be canceled |
| SG011 | The sale has a return, so it cannot be canceled |
| SG012 | Returns start on the day after the sale |
| SG013 | The return is above the amount left |

**Audit payloads** (`actor_id` comes from `write_audit`)

| Action | Entity and id | Payload |
| --- | --- | --- |
| `sale.recorded`, `sale.canceled` | `sale`, sale id | `number`, `seller_id`, `day` (`sold_on`), `currency`, `amount` |
| `return.recorded`, `return.canceled` | `sale_return`, return id | `sale_number`, `seller_id`, `day` (`returned_on`), `currency`, `amount` |
| `permissions.changed` | `membership`, seller id | `old`, `new` (arrays in enum order) |

**Currency lock.** `create or replace function public.set_currency` with the S2 body, plus `or exists (select 1 from public.sales s where s.organization_id = org.id)` in the SG006 check. It keeps its grants.

**Policies and grants.** The new tables start with `revoke all from public, anon, authenticated`, then `grant select to authenticated`, with RLS enabled.

```sql
create policy "Owners and managers read all sales, sellers their own"
  on public.sales for select to authenticated
  using (private.has_role(organization_id, 'manager') or private.is_self(seller_id));

-- The subquery goes through the policy above.
create policy "Members read returns of the sales they can read"
  on public.sale_returns for select to authenticated
  using (exists (
    select 1 from public.sales s
    where s.organization_id = sale_returns.organization_id and s.id = sale_returns.sale_id
  ));

create policy "Owners and managers read all permissions, sellers their own"
  on public.seller_permissions for select to authenticated
  using (private.has_role(organization_id, 'manager') or private.is_self(seller_id));

drop policy "Members read goals of their organization" on public.goals;
create policy "Members with permission read goals"
  on public.goals for select to authenticated
  using (private.can(organization_id, 'view_goals'));

drop policy "Members read memberships of their organization" on public.memberships;
create policy "Members read memberships they have permission to see"
  on public.memberships for select to authenticated
  using (
    -- Always their own, which tells the app the organizations and roles of the user.
    user_id = (select auth.uid())
    or private.can(organization_id, 'view_members')
    -- The Goals page shows the names of the sellers.
    or (role = 'seller' and private.can(organization_id, 'view_goals'))
  );
```

### 3.2 Data access

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `sales` | owner, manager: all; seller: own | `record_sale` | `cancel_sale` | never |
| `sale_returns` | same as its sale | `return_sale` | `cancel_return` | never |
| `seller_permissions` | owner, manager: all; seller: own | `set_seller_permissions`, trigger | never | `set_seller_permissions` |
| `goals` | `view_goals` | unchanged | unchanged | unchanged |
| `memberships` | own row; all with `view_members`; sellers with `view_goals` | unchanged | unchanged | unchanged |
| `organizations.sale_count` | never | default 0 | `record_sale` | — |

**Rollback SQL** (kept here only; loses all sales, returns and permissions):

```sql
drop policy "Members with permission read goals" on public.goals;
create policy "Members read goals of their organization"
  on public.goals for select to authenticated using (private.is_member(organization_id));
drop policy "Members read memberships they have permission to see" on public.memberships;
create policy "Members read memberships of their organization"
  on public.memberships for select to authenticated using (private.is_member(organization_id));

drop trigger grant_default_permissions on public.memberships;
drop function public.record_sale(uuid, numeric, uuid), public.cancel_sale(uuid, uuid),
  public.return_sale(uuid, uuid, numeric), public.cancel_return(uuid, uuid),
  public.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  public.current_day(uuid), public.sales_total(uuid, date),
  private.writable_sale(uuid, uuid);
drop table public.sale_returns, public.sales, public.seller_permissions;
drop function private.grant_default_permissions(), private.check_amount(numeric),
  private.lock_organization_for(uuid, public.seller_permission),
  private.can(uuid, public.seller_permission), private.is_self(uuid),
  private.day_at(text, timestamptz);
drop type public.seller_permission;
alter table public.organizations drop column sale_count;
-- Then run the "create function public.set_currency" statement of
-- 20261226120000_goals_and_settings.sql again, as "create or replace".
```

### 3.3 Shared code

- **`src/lib/permissions.ts`**: `PERMISSION_GROUPS`, the only list of permissions in the app, with labels: Sales ("Record own sales", "Cancel own sales on the same day", "Return own sales") and View ("Goals", "Members"). Also the `Permission` type and `ALL_PERMISSIONS`. *(FR-10)*
- **`src/lib/day.ts`**: `formatDay("2026-12-26")` → `Dec 26, 2026`, in UTC like `formatMonth`. *(FR-16)*
- **`src/lib/paths.ts`**: `organizationHome(id)` → `/org/<id>/sales`, used in the five landing places. *(FR-13)*
- **`src/server/amount.ts`**: `amountSchema` and `AMOUNT_MESSAGE`, moved from `src/server/goals/schema.ts` without changes. *(FR-3)*
- **`src/components/form.tsx`**: `SelectField` options can be a string or `{ value, label }`. *(FR-1)*
- **`src/components/month-nav.tsx`**: the month title and links of the Goals page, moved to a component with an optional last month. Goals looks the same as before. *(FR-16)*

### 3.4 `src/server/organizations/service.ts`

- `listMyOrganizations` also selects `seller_permissions(permission)` and returns `permissions`: `ALL_PERMISSIONS` for owners and managers, and the granted ones for sellers. No page needs an extra query.
- `requirePermission(organizationId, permission)`: like `requireOrganization`, but 404 without the permission. *(FR-12)*
- `listMembers` uses `requirePermission(…, "view_members")`. New `listSellers(organizationId)` returns the `id` and `display_name` of the sellers that RLS allows, ordered by name. *(FR-1, FR-12)*
- `getSettings`: `currencyLocked` is also true when a sale exists. The SG006 message becomes "The currency cannot change once there are goals or sales." *(FR-15)*

`src/server/goals/service.ts`: `getGoals` uses `requirePermission(…, "view_goals")` and `listSellers`. *(FR-12)*

### 3.5 `src/server/sales/`

- **`schema.ts`**
  - `recordSaleSchema`: `organizationId`, `amount`, and `sellerId` as an optional uuid. An empty one gives "Choose a seller."
  - `cancelSaleSchema` (`organizationId`, `saleId`), `returnSaleSchema` (the same, plus `amount`) and `cancelReturnSchema` (`organizationId`, `returnId`).
  - `findSaleSchema`: `organizationId`, and `number` that accepts `1042` and `#1042`, up to 9 digits. Otherwise: "Enter a sale number like 1042."
  - `pageSchema`: a whole number from 1 to 99999. Anything else becomes 1.
- **`view.ts`** (pure functions)
  - `toSale(row, today, permissions)` → number, day, seller name, amount, `returned`, `left`, `canceled`, `canCancel`, `canReturn`. Adds returns in whole cents, like `summary.ts`.
  - `toReturn(row, today, permissions)` → the same idea, with `canCancel`.
  - These flags only decide which buttons appear; the database enforces the rules.
- **`service.ts`**
  - `getSales(organizationId, { month, page, returnsPage })`: calls `current_day`, and uses the requested month if it is valid and not in the future, or the current one. Then, in parallel: the sales of the month (`number` descending) with their returns and seller name; the returns of the month (`returned_at` descending, then `id`) with the sale number and seller name; `sales_total`; and `listSellers` for owners and managers. Each list asks for 51 rows and shows 50, so it knows whether there is a next page without counting.
  - `getSale(organizationId, number)`: one sale with all its returns, or null.
  - `recordSale`, `cancelSale`, `returnSale` and `cancelReturn` call their functions and return `{ error? }`. `recordSale` also returns the number.
  - Every service function, including the reads, calls `requireOrganization` first, so a signed-out visitor goes to the sign-in page and a non-member gets the 404 page.
  - `salesError(error)` translates the codes:

| Code | Message |
| --- | --- |
| 42501 | You no longer have permission to do this. |
| SG004 | This person is not a seller in this organization. |
| SG005 | `AMOUNT_MESSAGE` |
| SG008 | This sale was not found. |
| SG009 | This was already canceled. |
| SG010 | The day is over, so this can no longer be canceled. |
| SG011 | This sale has a return, so it cannot be canceled. |
| SG012 | Returns start on the day after the sale. Until then, cancel the sale instead. |
| SG013 | The return is higher than the amount left. |

- **`actions.ts`**: `recordSaleAction`, `cancelSaleAction`, `returnSaleAction` and `cancelReturnAction` follow `goalFormAction` and revalidate `/org/[orgId]/sales` as a layout, which includes the page of each sale. After recording, the form shows "Sale #1042 recorded." in an element with `role="status"`, because the sale is not in the list when another month or page is open. `FormState` gets an optional `success` text for this. `findSaleAction` redirects to the sale, or returns "This sale was not found."

### 3.6 `src/server/permissions/`

- **`schema.ts`**: `permissionsFormSchema` takes `organizationId`, `sellerId` and one optional checkbox per permission, and returns `permissions: Permission[]`.
- **`service.ts`**: `getSellerPermissions(organizationId, sellerId)` uses `requireManager`, and gives a 404 if the id is not a uuid or not a seller of the organization. `setSellerPermissions(…)` also uses `requireManager`, calls the function and translates SG004.
- **`actions.ts`**: `savePermissionsAction` saves, revalidates the organization layout and redirects to Members.

### 3.7 Pages

- **`/org/[orgId]/sales`** *(FR-1, FR-16, FR-17)*, from top to bottom:
  1. Month navigation, up to the current month (`?month=`), and "Net total".
  2. "Record a sale" form, only with permission: the amount, and for owners and managers the seller (empty "Choose a seller" option). Without sellers, it shows "No sellers have joined yet." The form shows in every month, because it always records today; its text says so.
  3. "Find a sale" form.
  4. Sales table: number (link), day, seller, amount and, if any, amount returned. Canceled sales have a "Canceled" badge and a struck-through amount.
  5. Returns table: sale number (link), day, seller, amount, and the badge.
  6. "Newer" and "Older" links for each list (`?page=`, `?returnsPage=`), which keep the month and the other list's page.
  7. The seller column does not appear for sellers. Empty lists show "No sales in this month." and "No returns in this month."
- **`/org/[orgId]/sales/[number]`** *(FR-4 to FR-6, FR-18)*: the sale, the amount left and its returns. "Cancel sale", the return form (its amount starts as what is left) and "Cancel return" appear only when `canCancel` or `canReturn` allows. An invalid or unknown number is a 404. The canceling buttons ask with the browser's own `confirm`, which already works with the keyboard and screen readers.
- **`/org/[orgId]/members`**: for owners and managers, each seller row has a "Permissions" link with the seller's name in its accessible name. *(FR-10)*
- **`/org/[orgId]/members/[sellerId]/permissions`** *(FR-10)*: one `fieldset` per group. The first checkbox marks or clears the whole group and is `indeterminate` when only some are marked; it is not submitted. The form calls the action in a transition from `onSubmit`, because React resets a form after a form action, which would undo controlled checkboxes when an error comes back.
- **`organization-nav.tsx`**: Sales, then Goals and Members with their permissions, then Settings. `layout.tsx` passes the flags. *(FR-12)*
- **`settings/page.tsx`**: "Goals and sales use this currency…" and "The currency cannot change once there are goals or sales." *(FR-15)*
- **Landing page:** `src/app/page.tsx`, `organization-switcher.tsx`, `src/server/organizations/actions.ts`, `src/server/invitations/actions.ts` and `src/app/invite/[token]/page.tsx` use `organizationHome`. *(FR-13)*

### 3.8 Seed

`scripts/generate-seed.ts` creates sales after the goals, so existing ids and names stay the same. *(FR-19)*

- From 2026-11-01 to 2026-12-24, each seller has zero to three sales a day. Times are between 15:00 and 21:00 UTC, which is the same day in both time zones.
- About 4% of the sales are canceled on the same day. About 5% of the others have one return, whole or partial, one to ten days later and never after 2026-12-24.
- Numbers follow the time of the sales. An `update` at the end sets `sale_count` to the number of sales of each organization.
- `seller1` of each organization also gets `cancel_sales` and `return_sales`. The trigger creates the defaults.

### 3.9 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20261227120000_sales_and_permissions.sql` | new | FR-1 to FR-12, FR-14, FR-15 |
| `src/lib/permissions.ts`, `src/lib/day.ts`, `src/lib/paths.ts` | new | FR-10, FR-13, FR-16 |
| `src/server/amount.ts`; `src/server/goals/schema.ts` | new; changed | FR-3 |
| `src/components/month-nav.tsx`; `src/components/form.tsx`, `src/lib/form-state.ts` | new; changed | FR-1, FR-16 |
| `src/server/sales/{schema,view,service,actions}.ts` | new | FR-1 to FR-6, FR-16, FR-17 |
| `src/server/permissions/{schema,service,actions}.ts` | new | FR-10 |
| `src/server/organizations/{service,actions}.ts`, `src/server/goals/service.ts`, `src/server/invitations/actions.ts` | changed | FR-12, FR-13, FR-15 |
| `src/app/org/[orgId]/sales/page.tsx`, `src/app/org/[orgId]/sales/[number]/page.tsx`, and their form components | new | FR-1, FR-4 to FR-6, FR-16 to FR-18 |
| `src/app/org/[orgId]/members/[sellerId]/permissions/page.tsx` and its form; `src/app/org/[orgId]/members/page.tsx` | new; changed | FR-10 |
| `src/app/org/[orgId]/{layout,organization-nav,organization-switcher}.tsx`, `src/app/org/[orgId]/goals/page.tsx`, `src/app/org/[orgId]/settings/page.tsx`, `src/app/page.tsx`, `src/app/invite/[token]/page.tsx` | changed | FR-12, FR-13, FR-15, FR-16 |
| `scripts/generate-seed.ts`, `supabase/seed.sql`, `src/types/database.ts` | changed | FR-19, CON-2 |
| `supabase/tests/{sales,permissions}.test.sql` | new | §5 |
| `supabase/tests/{tenant_isolation,settings}.test.sql` | changed | §5 |
| `tests/` (files in §5.5) | new and changed | §5 |
| `README.md`, `docs/PROJECT_BRIEF.md` | changed | story §5 |

`docs/PROJECT_BRIEF.md` changes: `sales` (number, `sold_on`, `canceled_at`; `source` comes with S3b), `sale_returns` and `seller_permissions` in the data model; cancel, return and permissions in the roles table; S3 split into S3a and S3b; the currency rule of S2.

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1, FR-2 | 5.1, 5.5, 5.7 |
| AC2 | FR-1 | 5.1, 5.5, 5.7 |
| AC3 | FR-2, NFR-2 | 5.1, 5.6 |
| AC4 | FR-3 | 5.1, 5.5 |
| AC5 | FR-4, FR-18 | 5.1, 5.5, 5.7 |
| AC6 | FR-5, NFR-2 | 5.1, 5.5, 5.6, 5.7 |
| AC7 | FR-5, FR-16 | 5.1 |
| AC8 | FR-6, FR-18 | 5.1, 5.5, 5.7 |
| AC9 | FR-7 | 5.1 |
| AC10 | FR-8 | 5.1, 5.5, 5.7 |
| AC11 | FR-9 | 5.1, 5.7 |
| AC12 | FR-10 | 5.2, 5.5, 5.7 |
| AC13 | FR-11 | 5.2, 5.6 |
| AC14 | FR-12 | 5.2, 5.5, 5.7 |
| AC15 | FR-13 | 5.5, 5.7 |
| AC16 | FR-14 | 5.1, 5.2 |
| AC17 | FR-15, NFR-2 | 5.4, 5.6, 5.7 |
| AC18 | NFR-1 | 5.3 |
| AC19 | FR-16, NFR-3 | 5.1, 5.5, 5.7 |
| AC20 | FR-19 | 5.6 |
| AC21 | NFR-4 | 5.7 |
| AC22 | all | 5.6 |
| AC23 | FR-17 | 5.1, 5.5, 5.7 |

## 5. Test plan

`now()` does not move inside a pgTAP transaction, so tests that need an earlier day insert the row directly, as the database owner, with a day relative to today.

### 5.1 `supabase/tests/sales.test.sql`

- `day_at` one second before local midnight in São Paulo and exactly at it → two different days, and two different months at a month boundary. *(FR-7)*
- A seller records → own name, today's local day, number 1; the next sale gets 2; another organization starts at 1. *(FR-1, FR-2)*
- A manager records for a seller. For an owner, a manager, null or a seller of B → SG004. A seller for a colleague → 42501. *(FR-1)*
- Null, NaN, 0, negative, three decimals and above the maximum → SG005, for sales and returns, and `sale_count` does not change. *(FR-3)*
- Cancel today → stays, `canceled_at` set, total goes down. Again → SG009. Sale of yesterday → SG010. With an active return → SG011; if that return is canceled → allowed. *(FR-4)*
- Return a sale of today → SG012; of a canceled sale → SG009; a first return above the whole sale → SG013; partial, then the rest → allowed; one cent more → SG013. *(FR-5)*
- Return a sale of last month → that month's total does not change, and the current one goes down. *(FR-5, FR-16)*
- Cancel a return today → the amount can be returned again. Again → SG009. Return of yesterday → SG010. *(FR-6)*
- Change the time zone → `sold_on`, `returned_on` and past totals do not change. *(FR-7)*
- A seller without each permission → 42501; with it, own sales → allowed, and a colleague's sale or return → SG008, the same as an unknown id. *(FR-8)*
- A seller reads only their own sales, returns and total; a manager reads all. A seller reads their own permissions, but not a colleague's. *(FR-9, FR-10, FR-17)*
- `sales_total` with only sales, with only returns (negative), with neither (0), and with 1,001 sales in a month → exact sum. *(NFR-3)*
- Each write adds one entry with the author and payload of §3.1. With an `audit_log` insert that fails, nothing changes. *(FR-14)*

### 5.2 `supabase/tests/permissions.test.sql`

- A seller created by `accept_invitation` has the three defaults; an owner and a manager have no rows. *(FR-11)*
- Owner and manager save a set → exact rows, one entry with old and new in enum order. Same set, or repeated values → no extra entry. An empty set removes everything. *(FR-10, FR-14)*
- A seller → 42501, also for themselves. For an owner, a manager or a seller of B → SG004. Null array or element → 22004. *(FR-10)*
- Without `view_goals` → no goals. Without `view_members` and with `view_goals` → own row and sellers only. Without both → own row only. *(FR-12)*

### 5.3 `supabase/tests/tenant_isolation.test.sql`

- The three tables: a member of A sees only A; an outsider sees nothing; `anon` is refused; direct insert, update and delete are refused. *(NFR-1)*
- Each write function refuses organization B and an unknown id with the same error. `anon` cannot call any of the seven. `current_day` of B is null, and `sales_total` of B is 0. *(NFR-1)*
- No client reads `sale_count`. *(FR-2)*

### 5.4 `supabase/tests/settings.test.sql`

- Without goals, one sale → SG006; canceled → still SG006. *(FR-15)*

### 5.5 Vitest

- `tests/server/sales/schema.test.ts`: amounts, empty seller, `1042`, `#1042` and invalid numbers, and page values. *(FR-1, FR-3, FR-16, FR-17)*
- `tests/server/sales/view.test.ts`: returned and left in exact cents, ignoring canceled returns; each flag by day, status and permission. *(FR-4 to FR-6, FR-8)*
- `tests/server/sales/service.test.ts`: invalid or future month → current; past month → kept; 51 rows → 50 and a next page; sellers listed only for owners and managers; a recorded sale returns its number; a non-member gets a 404 in every function; every error code → its message, and an unknown one is thrown. *(FR-16)*
- `tests/server/permissions/schema.test.ts`: checkboxes → permissions, none → empty list, unknown fields ignored. *(FR-10)*
- `tests/lib/{day,paths}.test.ts`. *(FR-13, FR-16)*
- `tests/server/amount.test.ts`: the `amountSchema` tests, moved from `tests/server/goals/schema.test.ts`, which stops importing it. *(FR-3)*
- `tests/server/organizations/service.test.ts` and `tests/server/goals/service.test.ts`: permissions by role; 404 without a permission; `currencyLocked` with a sale. *(FR-12, FR-15)*
- `tests/server/actions.test.ts`: landing pages, and found and not found sales. *(FR-13, FR-17)*

### 5.6 Commands

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase db reset`, `npm run test:db`.
- Before the first reset, `npx supabase migration up` on the local database that already has the S2 seed. Every existing seller must get exactly the three defaults, and owners and managers none. A reset cannot show this, because it applies the migrations before the seed. *(FR-11)*
- `npm run db:seed` twice → no difference. After the reset, a query confirms that no seeded return is above its sale or before the day after it, and that `sale_count` matches the highest number.
- `listMyOrganizations`, `getSales` and `getSale` against the real local API, signed in as an owner and as a seller, because pgTAP and the mocked tests cannot see how the API joins tables. Opening any organization page covers the first one. The delivery report includes the result. *(FR-9, FR-12, FR-16)*
- Concurrency, which pgTAP cannot test in one session: with two `psql` sessions on the local database, the second one waits for the first and then: two sales → different numbers; two full returns of one sale → SG013; a first sale and a currency change → SG006 or a sale in the new currency. The delivery report includes the output, and the database is reset afterwards.

### 5.7 Manual

At 1280 px and at 375 px, once with the keyboard only:

1. `seller1@aurora.example` lands on Sales, sees only their own sales, and records one. It appears with today's date and the next number, and the form says which number it was. Recording from an earlier month also shows that message.
2. They open it, cancel it and confirm. It stays, marked as canceled, and the total goes back.
3. They open a sale of an earlier day, return part of it, and see the total of this month go down. They cancel that return.
4. `seller2@aurora.example` can record, but sees no cancel or return buttons. Typing the number of a `seller1` sale in "Find a sale" gives "This sale was not found."
5. `manager@aurora.example` opens Members, then the permissions of `seller2`, marks the whole Sales group and clears View. After reloading, `seller2` has only Sales in the header, and gets a 404 at `/goals` and `/members`.
6. The manager marks Goals again. `seller2` sees Goals with every seller's name, and Members is still a 404.
7. The manager records a sale for a seller and moves through the months. There is no link past the current one. In November 2026, "Older" and "Newer" move through the sales and keep the month; `?returnsPage=2` in the address does the same for the returns.
8. Settings shows the currency as locked.
9. `seller2` cannot open the permissions page, even for themselves.
10. A new user creates two organizations. Each one opens on Sales, which says that no sellers have joined yet. Switching between them also opens Sales.
11. The first owner invites someone, who accepts. They land on Sales. Opening the used link again shows "Invitation not available", as in S1. When a member opens a pending invitation to their own organization, "Open the organization" leads to Sales.

## 6. Risks and points of attention

- **Existing data access changes (story R5):** the 203 existing pgTAP tests must pass. Those that check what sellers read rely on the trigger, because their fixtures insert memberships directly.
- **Reads run `has_role` or `can` for each row**, as in S2. This is fine for the size of the demo. If S4 reads long periods, it should measure this first.
- **One lock per organization** makes its sales wait for each other. Each write takes a few milliseconds; S3b should keep that in mind for the webhook.
- **`now()` is the start of the transaction.** A sale sent just before midnight that waits for the lock counts on the day it was sent.
- **Time zone changes** can bring back the previous day, or month, for a few hours, and with it the cancellations of that day (story R3).
- **Remote databases:** the user applies the migration. It gives defaults to existing sellers and changes no other data.

- **Header links after a permission change:** Next.js keeps the shared layout while the user moves between pages, so an old link can stay until a reload. The page behind it is already a 404 and the API already refuses.

## 7. Out of scope

Same as story §6.

## 8. Critique resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → §3.1: `seller_permissions` has no direct foreign key to `organizations`; §5.6 checks the queries through the real API.
- C2 → §3.5: every service function calls `requireOrganization` first; tested in §5.5.
- C3 → §3.5: the form shows the number of the recorded sale; §5.5 and §5.7 cover it.
- C4 → §3.1 uses `coalesce`; §5.1 tests a first return above the sale and months with only sales or only returns.
- C5 → §5.7, steps 10 and 11.
- C6 → §5.5 lists both test files.
- C7 → §5.7 step 5 and §6.

**Round 2 (rev. 2 → rev. 3)**

- C8 → §5.6 checks the defaults of sellers that already exist.
- C9 → §5.7, step 7.
