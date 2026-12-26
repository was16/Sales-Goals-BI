# Spec — Monthly goals (S2)

> **Story:** [story-s2-goals.md](story-s2-goals.md) (approved by the user, rev. 5)
> **Status:** IMPLEMENTED (approved as rev. 4, score 4.8, 2026-12-26). Approved in round 2; rev. 3 applies its two LOW findings and rev. 4 the user's decision on sellers and Settings (story D22)
> **Branch:** `feat/s2-goals`
> **Complexity:** COMPLEX. 1 migration (2 tables, 2 columns, 7 API functions), 2 new pages, 1 changed page, 1 changed layout, no external integration, no new dependency.

---

## 1. Overview

Owners and managers set monthly goals for the company and for each seller. Everyone in the organization can read them. The database owns the rules that must never be broken: who can write, which months are open, one goal per target, and an audit entry for every change. The server modules validate input and turn database errors into messages; the pages only present.

### 1.1 Why the database decides the current month

The month depends on the organization's time zone. If Node.js and Postgres each worked it out, they could disagree, because each has its own time zone list (story R3). One SQL function computes it, and both the write functions and the page use that function. The app never does time zone arithmetic. For the same reason, only the database decides whether a time zone is valid; the list in Node.js just fills the form.

### 1.2 What is not affected

- **Invitations:** `src/server/invitations/service.ts` reads only `role` from `requireOrganization`.
- **`updateSession` in `src/server/supabase/session.ts`:** it covers every path except static files, so the new pages need no change there.
- **`private.is_member` and `private.has_role`:** used as they are.

## 2. Requirements

### 2.1 Functional

- **FR-1** Owners and managers can set a goal for the company or for one seller, for one month. Setting it again replaces the amount. *(D18; AC1, AC2)*
- **FR-2** Owners and managers can remove a goal. Removing one that no longer exists does nothing. *(D9; AC3)*
- **FR-3** There is at most one goal per organization, month and seller, and at most one company goal per month. *(AC2)*
- **FR-4** Goals change only in the organization's current month or later. *(D2, D6; AC5)*
- **FR-5** An individual goal belongs to a member of the same organization with the `seller` role. *(D4; AC6)*
- **FR-6** Amounts follow D17 and D23 in the form and D17 in the database, which refuses extra decimals instead of rounding. *(D17, D23; AC9)*
- **FR-7** Every change to a goal or setting writes one `audit_log` entry in the same transaction. A save that changes nothing writes none. *(D14, D15; AC3, AC4, AC11)*
- **FR-8** `audit_log` cannot be written by clients. Owners and managers can read the entries of their organization. *(D10, D16; AC13)*
- **FR-9** Every member can read all goals of the organization. *(D3; AC8)*
- **FR-10** The goals page shows the seller total and its difference from the company goal. *(D1; AC7)*
- **FR-11** The goals page opens on the current month and links to the previous and next months. *(D20; AC17)*
- **FR-12** Creating an organization requires a currency and a time zone, with the initial state of D25. *(D5, D6, D11, D21, D25; AC10)*
- **FR-13** Owners and managers can change the time zone at any time, and the currency while no goal exists. Each setting is saved on its own. Sellers cannot open Settings, read the time zone or change either setting. *(D7, D8, D12, D13, D22; AC11)*
- **FR-14** Amounts are shown in the US English format, in the organization's currency. *(D5, D23; AC1)*
- **FR-15** The header links to Goals and Members for every role, and to Settings only for owners and managers. *(D22; AC14)*
- **FR-16** The seed has settings and goals for both demo organizations and is identical on every run. *(AC15)*
- **FR-17** Organizations that already exist receive USD and UTC, and the new columns keep no default. *(D19)*

### 2.2 Non-functional

- **NFR-1** No client can reach another organization's goals, settings or audit entries. A refused write gives the same error whether the organization exists or not. *(AC12)*
- **NFR-2** Writes to goals and settings of one organization run one at a time, so a first goal and a currency change cannot both succeed on old data. *(D14; AC11)*
- **NFR-3** The new pages work at 360 px and 1280 px, with labels on every field. *(AC14)*
- **NFR-4** Lint, typecheck, Vitest and pgTAP are green. *(AC16)*

### 2.3 Constraints

- **CON-1** Rules live in `src/server/`, except the writes that must be atomic with the audit entry (`CLAUDE.md`, story D14).
- **CON-2** New migration only; the S1 migration does not change.
- **CON-3** No service role key and no new runtime dependency.
- **CON-4** Every server input goes through Zod.

### 2.4 Extensions to the story

None.

## 3. Technical approach

### 3.1 Migration: `supabase/migrations/20261226120000_goals_and_settings.sql`

**Settings** *(FR-12, FR-13, FR-17)*

```sql
create type public.currency_code as enum ('USD', 'BRL', 'EUR');

-- The defaults only fill existing rows; new rows must state both values.
alter table public.organizations
  add column currency public.currency_code not null default 'USD',
  add column time_zone text not null default 'UTC';
alter table public.organizations
  alter column currency drop default,
  alter column time_zone drop default;
```

Until now, clients could select every column of `organizations`. The migration replaces that with a grant on the columns every member may read, which leaves out the time zone *(FR-13, D22)*:

```sql
revoke select on public.organizations from authenticated;
grant select (id, name, created_at, currency) on public.organizations to authenticated;
```

Clients still cannot write to `organizations`, so the functions below are the only way to write the time zone, and they validate it. A check constraint is not possible because the time zone list is a view.

**Tables** *(FR-3, FR-5, FR-6, FR-8)*

```sql
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period date not null check (isfinite(period) and extract(day from period) = 1),
  -- Null for the company goal.
  seller_id uuid,
  -- Postgres treats NaN as greater than any number, so it needs its own check.
  target_amount numeric(12, 2) not null check (target_amount > 0 and target_amount <> 'NaN'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- "Nulls not distinct" also limits the company goal to one per month.
  unique nulls not distinct (organization_id, period, seller_id),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid not null references auth.users (id),
  action text not null,
  entity text not null,
  entity_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index audit_log_organization_id_created_at_idx
  on public.audit_log (organization_id, created_at desc);
```

`unique nulls not distinct` needs Postgres 15 or later; the project uses 17 (`supabase/config.jsonc`, `major_version`).

**Private helpers.** All have an empty `search_path`, like those of S1.

| Function | Behavior |
| --- | --- |
| `private.is_time_zone(name text)` | `stable`. True if `pg_catalog.pg_timezone_names` has exactly this name. |
| `private.month_at(time_zone text, instant timestamptz)` | `stable`. `date_trunc('month', instant at time zone time_zone)::date`. The instant is a parameter so that tests can fix it (AC5). |
| `private.lock_organization(org_id uuid)` | `security definer`. Raises `42501` unless `private.has_role(org_id, 'manager')`, with the same message for a seller, a non-member and an unknown id. Then returns the row, locked with `for no key update`. |
| `private.write_audit(org_id, action, entity, entity_id, payload)` | `security definer`. Inserts one entry with `actor_id = auth.uid()`. |

`for no key update` makes the write functions wait for each other (NFR-2) without blocking inserts that only reference the organization, such as invitations.

**API functions.** All have an empty `search_path`.

| Function | Security |
| --- | --- |
| `public.set_goal(organization_id uuid, period date, amount numeric, seller_id uuid default null) returns void` | definer |
| `public.remove_goal(organization_id uuid, period date, seller_id uuid default null) returns void` | definer |
| `public.set_currency(organization_id uuid, currency public.currency_code) returns void` | definer |
| `public.set_time_zone(organization_id uuid, time_zone text) returns void` | definer |
| `public.create_organization(name text, display_name text, currency public.currency_code, time_zone text) returns uuid` | definer |
| `public.current_month(organization_id uuid) returns date` | definer, because members cannot read the time zone; null unless `private.is_member` |
| `public.get_time_zone(organization_id uuid) returns text` | definer; `42501` unless `private.has_role(…, 'manager')`, with the same message as `private.lock_organization` |

`set_goal`, step by step *(FR-1, FR-4 to FR-7)*:

1. `org := private.lock_organization(organization_id)`.
2. `SG003` if `period < private.month_at(org.time_zone, now())`.
3. `SG004` if `seller_id` is not null and no membership has that id, this organization and the `seller` role.
4. `SG005` if the amount is invalid:
   ```sql
   if amount is null or amount = 'NaN' or amount <= 0
     or amount > 9999999999.99 or amount <> round(amount, 2) then
   ```
5. Find the current goal, comparing the seller with `is not distinct from`.
6. No goal: insert it and log `goal.created`. Same amount: return. Otherwise: update `target_amount` and `updated_at`, and log `goal.updated`.

It does not use `on conflict`: its column list would clash with the parameter names, and the lock in step 1 already prevents two inserts at once. The unique constraint stays as the final guarantee.

`remove_goal` *(FR-2, FR-4, FR-7)*: lock; `SG003` for a past month; delete the goal; if a row was deleted, log `goal.removed`.

`set_currency` *(FR-13)*: lock; return if unchanged; `SG006` if the organization has any goal; update; log `organization.currency_changed`.

`set_time_zone` *(FR-13)*: lock; return if unchanged; `SG007` if not `private.is_time_zone`; update; log `organization.time_zone_changed`.

`create_organization` *(FR-12)*: `drop function public.create_organization(text, text)` first, so that the old version cannot be called. The new one raises `SG007` for an invalid time zone and otherwise keeps the S1 body, with the two new columns. A null time zone also gives `SG007`; a null currency fails on its `not null` column (`23502`).

As in S1, a parameter that shares its name with a column is always written with the function name (`set_goal.period`) and columns with a table alias.

**Audit payloads**

| Action | `entity` | `payload` |
| --- | --- | --- |
| `goal.created`, `goal.updated`, `goal.removed` | `goal` | `period`, `seller_id`, `currency`, `old_amount`, `new_amount` (null where there is none) |
| `organization.currency_changed`, `organization.time_zone_changed` | `organization` | `old`, `new` |

**Error codes** (SG001 and SG002 belong to S1)

| Code | Meaning | Message in the app |
| --- | --- | --- |
| `SG003` | The month is closed | "This month is closed, so its goals cannot change." |
| `SG004` | Not a seller of this organization | "This person is not a seller in this organization." |
| `SG005` | Invalid amount | "Enter an amount like 50000.00, without commas." |
| `SG006` | Currency locked | "The currency cannot change while there are goals." |
| `SG007` | Unknown time zone | "Choose a time zone from the list." |

**Privileges and policies** *(FR-8, FR-9, NFR-1)*

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `goals` | members (`private.is_member`) | only `set_goal` | only `set_goal` | only `remove_goal` |
| `audit_log` | owner and manager (`private.has_role(…, 'manager')`) | only the SQL functions | none | none |
| `organizations` | members (S1 policy), without `time_zone` | only `create_organization` | only `set_currency` and `set_time_zone` | none |

- `revoke all` on both new tables from `public`, `anon` and `authenticated`, then `grant select` to `authenticated`. RLS enabled on both, with one select policy each.
- New functions are executable by everyone by default, so the migration revokes `execute` from `public`, `anon` and `authenticated` on every new function, then grants it to `authenticated` on the seven API functions only.

**Rollback SQL** (kept here only)

```sql
drop function public.set_goal(uuid, date, numeric, uuid);
drop function public.remove_goal(uuid, date, uuid);
drop function public.set_currency(uuid, public.currency_code);
drop function public.set_time_zone(uuid, text);
drop function public.current_month(uuid);
drop function public.get_time_zone(uuid);
drop function public.create_organization(text, text, public.currency_code, text);
drop table public.goals;
drop table public.audit_log;
drop function private.write_audit(uuid, text, text, uuid, jsonb);
drop function private.lock_organization(uuid);
drop function private.month_at(text, timestamptz);
drop function private.is_time_zone(text);
alter table public.organizations drop column currency, drop column time_zone;
grant select on public.organizations to authenticated;
drop type public.currency_code;
-- Then run again, from 20261224120000_accounts_and_organizations.sql, the
-- "create function public.create_organization(name text, display_name text)" statement and:
revoke execute on function public.create_organization(text, text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;
```

This deletes all goals, settings and audit entries.

### 3.2 Shared helpers: `src/lib/`

Pure functions, used by server and client.

- **`money.ts`** *(FR-14)*: `CURRENCIES = ["USD", "BRL", "EUR"] as const`, the `Currency` type, and `formatMoney(amount, currency)` with `Intl.NumberFormat("en-US", { style: "currency", currency })`.
- **`month.ts`** *(FR-11)*: a month is a `"YYYY-MM"` string. `isMonth` accepts 2000-01 to 2099-12; `shiftMonth(month, by)` returns null outside that range; `formatMonth` gives "December 2026", using UTC so that the day never shifts.

### 3.3 `src/server/organizations/`

- **`schema.ts`** *(FR-12, FR-13)*: `currencySchema = z.enum(CURRENCIES, "Choose a currency.")`; `timeZoneSchema`, a string of 1 to 64 characters with the message of `SG007`. It does not compare with `TIME_ZONES`, because Node.js lacks some zones that Postgres knows, and a stored one must be accepted when saved again. `createOrganizationSchema` gains `currency` and `timeZone`. New `setCurrencySchema` and `setTimeZoneSchema`, each with `organizationId`.
- **`time-zones.ts`** *(FR-12, D21)*: `TIME_ZONES = ["UTC", ...Intl.supportedValuesOf("timeZone")]` without duplicates. It only fills the select fields.
- **`service.ts`**:
  - `listMyOrganizations` also selects `currency` (line 15), so `requireOrganization` and the layout receive it with no other change.
  - `canManage(role)`: true for owner and manager. Pages use the result to choose between forms and read-only text.
  - `requireManager(organizationId)`: `requireOrganization`, then `notFound()` if not `canManage`, so a seller gets the same 404 page as a non-member.
  - `getSettings(organizationId)`: `requireManager`, then the currency, the time zone (`get_time_zone`) and whether the currency is locked.
  - `createOrganization` sends the two new arguments. `setCurrency` and `setTimeZone` call `requireManager`, then the SQL function.
  - The locked state only drives the display; `set_currency` is the rule.
  - `settingsError(error)`: message for `SG006` and `SG007`; rethrows anything else.
- **`actions.ts`**: `createOrganizationAction` and `setTimeZoneAction` return the `SG007` message as a `timeZone` field error. New `setCurrencyAction` and `setTimeZoneAction`, which revalidate `/org/[orgId]` as a layout, because the currency appears on more than one page.

### 3.4 `src/server/goals/` (new)

- **`schema.ts`** *(FR-6, CON-4)*
  ```ts
  const AMOUNT_MESSAGE = "Enter an amount like 50000.00, without commas.";
  const MAX_MESSAGE = "Enter an amount up to 9999999999.99.";

  export const amountSchema = z
    .string()
    .trim()
    // The format comes first, so that an amount with commas gets the format message.
    .regex(/^\d+(\.\d{1,2})?$/, AMOUNT_MESSAGE)
    // Longer text cannot be a valid amount, and could overflow to Infinity.
    .max(13, MAX_MESSAGE)
    .transform(Number)
    .pipe(
      z
        .number()
        .positive("Enter an amount greater than zero.")
        .max(9_999_999_999.99, MAX_MESSAGE),
    );

  const goalTargetSchema = z.object({
    organizationId: organizationIdSchema,
    month: z.string().refine(isMonth, "Choose a valid month."),
    // The form sends an empty value for the company goal.
    sellerId: z.literal("").transform(() => null).or(z.uuid()),
  });

  // Each button of the form sends its own intent.
  export const goalFormSchema = z.discriminatedUnion("intent", [
    goalTargetSchema.extend({ intent: z.literal("save"), amount: amountSchema }),
    goalTargetSchema.extend({ intent: z.literal("remove") }),
  ]);
  ```
  Numbers up to this limit with two decimals survive the trip through a JavaScript number and JSON unchanged.
- **`summary.ts`** *(FR-10)*: `summarizeGoals(sellers, goals)` returns the company amount or null, each seller with an amount or null, the seller total, and the difference from the company goal, or null without one. It adds in cents to avoid floating point errors.
- **`service.ts`**
  - `getGoals(organizationId, requestedMonth)` *(FR-9 to FR-11)*: calls `requireOrganization`, then the `current_month` function, whose date (`2026-12-01`) it cuts to `YYYY-MM` so that months compare correctly. Uses the requested month if `isMonth`, otherwise the current one. Reads the goals of that month and the members with the `seller` role (`listMembers`). Returns the summary, `month`, `currentMonth` and `editable`, which is `canManage(role) && month >= currentMonth`.
  - `setGoal` and `removeGoal` *(FR-1, FR-2)*: `requireManager`, then the SQL function with `period = month + "-01"`. The company goal omits `seller_id`.
  - `goalError(error)`: message for `SG003`, `SG004` and `SG005`; rethrows anything else.
- **`actions.ts`**: `goalFormAction(state, formData) => FormState` calls `setGoal` or `removeGoal` according to `intent`. On success it revalidates `/org/[orgId]/goals` and returns an empty state, which also clears an earlier error.

### 3.5 Pages

- **`src/app/org/[orgId]/goals/page.tsx`** *(FR-9 to FR-11, FR-14)*: reads `month` from `searchParams`. Shows the month title, links to the previous and next months, and a "Current month" link when on another one. Then two cards: the company goal, and the seller goals with the total and the difference ("$2,000.00 below the company goal", "above", or "The seller goals match the company goal"). When not editable, it shows amounts or "No goal" and, for a past month, "This month is closed." Without sellers, it says that none have joined yet.
- **`goal-form.tsx`** *(FR-1, FR-2, FR-6)*: client component, one form per goal. It shows the saved amount with `formatMoney`, or "No goal", and has the amount field, Save, and Remove when a goal exists. Save comes first in the markup, because Enter presses the first submit button. The field starts with the saved amount as `toFixed(2)`. One `useActionState` hook serves both buttons, which send `intent`; Remove uses `formNoValidate`, and its schema ignores the amount, so an invalid amount never blocks it. The page gives each form a `key` made of organization, month and seller: Next.js keeps component state when only the search parameters change, and without the key an amount typed for one month could be saved in another. The field uses `type="text"` with `inputMode="decimal"`, because a number field hides commas and invalid text from the server. Each field and button names its seller for screen readers.
- **`src/app/org/[orgId]/settings/page.tsx`** *(FR-13)*: calls `getSettings`, so a seller gets the 404 page. One card with two forms, Currency and Time zone, each with its own Save. With goals, the currency is shown as text with the reason it is locked. The time zone options are `TIME_ZONES` plus the stored value if it is missing.
- **`src/app/onboarding/`** *(FR-12)*: the page passes `TIME_ZONES` to the form. The form gains two required selects. Currency starts on an empty "Choose a currency" option. The time zone starts with the browser's, read with `useSyncExternalStore` and an empty server value, which avoids a hydration mismatch. If the browser's is not in the list, it stays on an empty "Choose a time zone" option. The empty options are not disabled, because React would then select the next one.
- **`src/components/form.tsx`**: new `SelectField`, the select version of `TextField`, with label and error. React resets a form after its action, so the select takes its initial value as both `key` and `defaultValue` to keep the submitted choice.
- **`src/app/org/[orgId]/organization-nav.tsx`** *(FR-15)*: client component with the links and `aria-current="page"`, shown in the layout below the current header row. The layout passes whether to include Settings, from `canManage`.

### 3.6 Seed: `scripts/generate-seed.ts` *(FR-16)*

- Aurora Home Stores uses BRL and `America/Sao_Paulo`; Harbor Sports uses USD and `America/New_York`.
- Company and seller goals for every month from January 2026 to December 2027, so that a demo has a current month until the end of 2027 (story R4).
- Seller goals are multiples of 500. The company goal is the seller total rounded up to the next 5,000, so the demo shows a difference.
- Goals are generated after the existing loop, so current ids and names do not change. The seed inserts directly and creates no audit entries.

### 3.7 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20261226120000_goals_and_settings.sql` | new | FR-1 to FR-9, FR-12, FR-13, FR-17 |
| `src/types/database.ts` | generated | types of the new tables and functions |
| `src/lib/money.ts`, `src/lib/month.ts` | new | FR-11, FR-14 |
| `src/server/organizations/{schema,service,actions}.ts` | changed | FR-12, FR-13 |
| `src/server/organizations/time-zones.ts` | new | FR-12, FR-13 |
| `src/server/goals/{schema,summary,service,actions}.ts` | new | FR-1, FR-2, FR-6, FR-9 to FR-11 |
| `src/app/org/[orgId]/goals/{page,goal-form}.tsx` | new | FR-1, FR-2, FR-9 to FR-11, FR-14 |
| `src/app/org/[orgId]/settings/{page,settings-forms}.tsx` | new | FR-13 |
| `src/app/org/[orgId]/organization-nav.tsx` | new | FR-15 |
| `src/app/org/[orgId]/layout.tsx` | changed | FR-15 |
| `src/app/onboarding/{page,create-organization-form}.tsx` | changed | FR-12 |
| `src/components/form.tsx` | changed | FR-12, FR-13 (`SelectField`) |
| `scripts/generate-seed.ts`, `supabase/seed.sql` | changed, generated | FR-16 |
| `supabase/tests/{goals,settings}.test.sql` | new | tests |
| `supabase/tests/{organizations,invitations,tenant_isolation}.test.sql` | changed | tests; new required columns and arguments |
| `tests/lib/{money,month}.test.ts`, `tests/server/goals/{schema,summary,service}.test.ts` | new | tests |
| `tests/server/organizations/schema.test.ts`, `tests/server/actions.test.ts` | changed | tests |
| `tests/server/organizations/service.test.ts` | new | tests (`settingsError`) |
| `README.md` | changed | features; SQL functions decision (line 68) |
| `docs/PROJECT_BRIEF.md` | changed | §5 `organizations` and `goals`, S2 settings, one currency per organization |

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1, FR-14 | 5.1, 5.4, 5.6 |
| AC2 | FR-1, FR-3 | 5.1 |
| AC3 | FR-2, FR-7 | 5.1 |
| AC4 | FR-7 | 5.1 |
| AC5 | FR-4 | 5.1, 5.6 |
| AC6 | FR-5 | 5.1 |
| AC7 | FR-10 | 5.4, 5.6 |
| AC8 | FR-9 | 5.1, 5.6 |
| AC9 | FR-6 | 5.1, 5.4, 5.5, 5.6 |
| AC10 | FR-12 | 5.2, 5.4, 5.5, 5.6 |
| AC11 | FR-7, FR-13, NFR-2 | 5.2, 5.5, 5.6 |
| AC12 | NFR-1 | 5.3 |
| AC13 | FR-8 | 5.1, 5.3 |
| AC14 | FR-15, NFR-3 | 5.6 |
| AC15 | FR-16 | 5.6 |
| AC16 | NFR-4 | all, and CI |
| AC17 | FR-11 | 5.1 (month calculation), 5.4, 5.6 |

## 5. Test plan

Tests that need an open month use `private.month_at(time_zone, now())`, so they pass on any date.

### 5.1 `supabase/tests/goals.test.sql` (pgTAP)

- `month_at` in `America/Sao_Paulo`: `2027-01-01 02:59:59+00` → December 2026; `2027-01-01 03:00:00+00` → January 2027 *(FR-4)*
- Owner and manager set a company goal and a seller goal, for the current and a future month → rows exist *(FR-1)*
- Setting again → one row with the new amount *(FR-1)*
- Direct insert of a duplicate as `postgres`, for a seller and for the company → `23505` *(FR-3)*
- Create, change and remove → one entry each, with author, month, seller, currency, old and new amounts. Same amount, or removing a missing goal → no entry *(FR-2, FR-7)*
- With a trigger that makes inserts into `audit_log` fail, set, change and remove → error, and goals unchanged *(FR-7)*
- Set and remove for the previous month → `SG003` *(FR-4)*
- Goal for an owner, a manager and a seller of another organization → `SG004` *(FR-5)*
- Amounts 0, -1, 10.005, 10000000000, `NaN` and null → `SG005`; 0.01 and 9999999999.99 → accepted *(FR-6)*
- A period that is not the first day, and `infinity` → `23514` *(FR-3)*
- Seller reads all goals; seller calls set and remove → `42501` *(FR-9)*
- Direct insert, update and delete on `goals` and `audit_log` as owner → `42501` *(FR-7, FR-8)*
- Owner and manager read `audit_log`; seller gets no rows *(FR-8)*

### 5.2 `supabase/tests/settings.test.sql` and `organizations.test.sql` (pgTAP)

- `create_organization` saves both settings and accepts UTC; an unknown or null time zone → `SG007`; a null currency → `23502`; an unknown currency (`GBP`) → `22P02`; no organization is left behind *(FR-12)*
- The two-argument `create_organization` no longer exists (`hasnt_function`) *(FR-12)*
- The new columns have no default (`col_hasnt_default`) *(FR-17)*
- Owner and manager change each setting; the other setting does not change; one entry each; an unchanged value → no entry *(FR-7, FR-13)*
- Currency with a goal → `SG006`; after removing the goal → accepted; time zone with a goal → accepted *(FR-13)*
- Unknown time zone → `SG007`; seller calls `set_currency` or `set_time_zone` → `42501` *(FR-13)*
- `get_time_zone`: owner and manager get the value; seller → `42501` *(FR-13)*
- `select time_zone from organizations` → `42501` for every role; `currency` is readable by a seller *(FR-13)*
- `current_month` works for a seller *(FR-11)*

### 5.3 `supabase/tests/tenant_isolation.test.sql` (pgTAP)

- Owner of A sees only A's goals, audit entries and settings *(NFR-1)*
- Owner of A calls the four write functions with B's id and with an unknown id → `42501` with the same message *(NFR-1)*
- Owner of A calls `current_month` with B's id → null; `get_time_zone` with B's id and an unknown id → `42501` with the same message *(NFR-1)*
- Outsider sees no rows in either table; `anon` cannot read them or call any of the seven functions → `42501` *(NFR-1)*

### 5.4 `tests/lib/` and `tests/server/goals/` (Vitest)

- `formatMoney`: `$50,000.00`, `R$50,000.00`, `€50,000.00` *(FR-14)*
- `isMonth`, `shiftMonth` across a year and at both limits, `formatMonth` *(FR-11)*
- `amountSchema`: accepts `50000`, `50000.5`, ` 50000.00 `; rejects empty, `0`, `-1`, `50,000`, `50.000,00`, `10.005`, `1e5`, `NaN`, `10000000000` and 400 digits, each with one of our messages; `100,000,000.00` shows the format message first *(FR-6)*
- `goalFormSchema`: an empty seller becomes null; an invalid seller, month or intent is rejected; `remove` ignores an invalid amount *(FR-1, FR-2)*
- `summarizeGoals`: below, above, equal, no company goal, no goals, and 0.1 + 0.2 *(FR-10)*
- `goalError`: messages for SG003 to SG005; rethrows others *(FR-4 to FR-6)*
- `getGoals` with mocked data access: the current month is editable; opens the current month when the month is missing or invalid; `editable` is false for a past month and for a seller *(FR-4, FR-9, FR-11)*

### 5.5 `tests/server/organizations/` and `tests/server/actions.test.ts` (Vitest)

- Currency empty or outside the list, and an empty time zone → rejected; UTC and `Asia/Kolkata` → accepted *(FR-12, FR-13)*
- `settingsError`: messages for SG006 and SG007; rethrows others *(FR-12, FR-13)*
- `goalFormAction` with each intent, `setCurrencyAction` and `setTimeZoneAction` stop invalid input before the service *(CON-4)*

### 5.6 Manual

Run step 1 before anything else, on the S1 database. The password is `demo-password`.

1. **Existing organizations (FR-17):** run `npx supabase migration up`. In Studio, the existing organizations have USD and UTC. Then run `npx supabase db reset` and `npm run dev`.
2. Sign in as `manager@aurora.example` and open Goals. It opens on the current month with amounts like `R$50,000.00`.
3. Change a seller goal. The amount, total and difference update. Try `50,000` and `0`: an error appears and the saved goal stays. Press Enter in the field: it saves and never removes.
4. Remove a goal, then set it again. Save an invalid amount, then use Remove: it works, and the error disappears.
5. Go to the previous month: read-only, with the closed message. Go to a month without goals and set one.
6. Type an amount without saving and go to the next month: the field shows that month's goal, not the typed text.
7. Open Settings. The currency is locked with the reason. Change the time zone and reload: the choice stays.
8. Sign in as `seller1@aurora.example`. All goals are visible, with nothing to edit. The header has no Settings link, and opening `/org/<id>/settings` directly gives the 404 page.
9. Create an organization. The currency starts empty and the time zone is the browser's. Submit with a one-letter name: both choices stay after the error. Then change the currency in Settings, set a goal, and see it lock.
10. Check Goals, Settings and onboarding at 360 px and 1280 px, and move through the forms with the keyboard.
11. **Lock (NFR-2):** in one `psql` session, as an owner of an organization without goals, `begin` and call `set_goal`. In another, call `set_currency`: it waits. Commit the first: the second fails with `SG006`.
12. **Seed (FR-16):** run `npm run db:seed` twice. `git diff supabase/seed.sql` shows no change after the second run.

## 6. Risks and points of attention

- **Deploy order (story R1):** database and app ship together. Nothing is deployed yet.
- **Local data:** `supabase db reset` applies the migration and new seed, and deletes local test accounts.
- **Closed months and the time zone (story R2):** changing the time zone near a month boundary can open or close a month. It is recorded, and S3 must decide the rule for sales.
- **Last save wins (story D18):** two people editing the same goal do not get a warning; both changes are in `audit_log`.
- **Seed range:** the demo has no current goals after December 2027 unless the range is extended.

## 7. Out of scope

Same as story §6: sales and progress, a history page, currency conversion, copying or importing goals, goals per store, organization name and roles, and the landing page.

## 8. Critique resolution

**Round 1** (rev. 1 → rev. 2)

- **C1** → fixed in §3.5: every goal form shows the saved amount with `formatMoney`; the field uses `toFixed(2)`.
- **C2** → fixed in §3.5 (form `key`) and §5.6 step 6.
- **C3** → fixed in story D14 (rev. 4). The order in §3.1 stays.
- **C4** → fixed in §3.1 and §5.2, with the exact codes.
- **C5** → fixed in §3.4 and §3.5: one action and one state for both buttons; §5.6 step 4.
- **C6** → fixed: only the database validates time zones (§1.1, §3.3); empty options (§3.5); length limit on amounts (§3.4); `current_month` cut to `YYYY-MM` (§3.4), with tests in §5.4 and §5.5.
- **C7** → fixed: §5.6 step 1 (existing organizations), §5.2 (`GBP`) and §5.5 (`settingsError`).
- **C8** → fixed: §3.1 (`search_path` of the helpers) and §3.3 (`hasGoals`).

**Round 2** (APPROVED, rev. 2 → rev. 3)

- **C9** → fixed in §3.4 (format before length) and §5.4.
- **C10** → fixed in §3.5 (Save first) and §5.6 step 3.

**User review** (rev. 3 → rev. 4)

- Sellers have no access to Settings, on the page or through the API (story D22). Changed: FR-13, FR-15, column grants, `get_time_zone`, `current_month`, `getSettings`, the navigation and their tests.
