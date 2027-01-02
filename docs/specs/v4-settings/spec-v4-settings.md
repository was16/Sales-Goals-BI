# Spec — Settings, goals, members, integrations and audit (V4)

> **Story:** [story-v4-settings.md](story-v4-settings.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (2026-12-31; approved as rev. 4, score 4.55, 2026-12-31). Approved in round 3; rev. 4 only settles its LOW findings
> **Branch:** `feat/v4-settings`
> **Complexity:** COMPLEX. 1 migration, no new table, 5 new columns, 3 new functions of the API and 2 that end, 2 permissions that end, 5 tabs with 8 addresses, the audit by period. No new dependency.

---

## 1. Overview

Settings gets a layout with five tabs, each one a page with its own address and its own data. The pages Goals, Members, Integrations and Permissions move into it and their old addresses redirect. The database gets the details of the company, saves the goals of a month in one call that enforces the new rule, stops giving goals and members to sellers, and filters the audit by two days.

**Why one call for the goals of a month.** The rule compares the sum with the company, so it only makes sense for the result of all the changes. With one call for each goal, raising the company and then the sellers would be refused halfway. `public.set_goals` applies the changes under the lock of the organization, checks the total of the month and undoes everything when it is below.

**Why the dashboard and the TV do not lose anything with the end of the two permissions.** They read `public.dashboard` and `private.tv_numbers`, which are `security definer` and check `view_own_progress`, `view_company_progress`, `view_ranking`, `view_charts` and `view_top_products`. No function reads `view_goals` or `view_members`: only two policies do (`20261227120000_sales_and_permissions.sql:558-573`). Outside the pages that move, the app reads `memberships` for a seller only to know their own membership (`src/server/organizations/service.ts:22-41`) and, on Sales, the name of the seller of their own sales; both rows are their own.

**Why the message to the TV stays one.** `private.announce` sends one for each transaction and organization, however many goals change (`20261231120000_tv_mode.sql:385-402`).

## 2. Requirements

### 2.1 Functional
- **FR-1** The menu has Dashboard, Sales, Audit and Settings, and old addresses redirect. *(D1, D1b, AC1, AC2)*
- **FR-2** Settings has five tabs, and Company three parts, each with its address and only its data. *(D1a, D4, D8, D14, AC2, AC12a)*
- **FR-3** Sellers reach nothing of Settings, and the permissions "Goals" and "Members" end. *(D2, D3 to D3b, AC1, AC3, AC13, AC14)*
- **FR-4** The details of the company can be changed, are recorded, and the name reaches the menu and the TV. *(D4a to D4c, AC4)*
- **FR-5** Region and working calendar in their parts, with the date in a dialog. *(D4d, AC5)*
- **FR-6** The goals of a month as a list, with editing of the whole month. *(D5 to D5d, AC6, AC7)*
- **FR-7** The rule of the total, on the page and in the database, saving only what changed. *(D6 to D6g, AC8 to AC11a)*
- **FR-8** The goals of the demo follow the rule. *(D7, AC12)*
- **FR-9** Members, with permissions and invitations in dialogs. *(D9, D9a, AC13, AC15)*
- **FR-10** Integrations as cards with dialogs. *(D10, D10a, AC16)*
- **FR-11** The audit by period, grouped by day. *(D12 to D12f, AC17 to AC19a)*
- **FR-12** The three details of the notice. *(D13, AC20)*
- **FR-13** README and brief. *(AC23)*

### 2.2 Non-functional
- **NFR-1** Each tab reads only what it shows. The dialogs of Members and Integrations open without another request. *(D1a)*
- **NFR-2** Access is checked by the service of each page and by the database. The layout only presents, because Next.js does not run it again between tabs. *(D2, AC3)*
- **NFR-3** Dialogs keep and return the focus, and do not lose what was typed with a click outside. *(D11, AC21)*
- **NFR-4** 360, 1024 and 1440 px, both themes, contrast of 4.5:1, nothing by color alone. *(AC22)*

### 2.3 Constraints
- **CON-1** No new runtime dependency: `radix-ui` already has the popover. *(D15)*
- **CON-2** Rules in `src/server/` and in the database. What the page needs while typing is in `src/lib/`, without React, and the server uses the same functions.
- **CON-3** Colors only in pairs that `tests/colors.test.ts` covers.
- **CON-4** `supabase/seed.sql` is generated; only `scripts/generate-seed.ts` is edited.

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 Migration `20270104120000_settings.sql`

One file: no value is added to an enum.

**a) The two permissions end.**

```sql
delete from public.seller_permissions where permission in ('view_goals', 'view_members');
alter table public.seller_permissions add constraint seller_permissions_not_ended
  check (permission not in ('view_goals', 'view_members'));
```

- `private.grant_default_permissions` is replaced with its text of `20270103120100_top_products.sql` without the two.
- `set_seller_permissions` does not change: giving one of them fails with `23514`, and the transaction changes nothing.

```sql
drop policy "Members with permission read goals" on public.goals;
create policy "Owners and managers read goals" on public.goals for select to authenticated
  using (private.has_role(organization_id, 'manager'));
drop policy "Members read memberships they have permission to see" on public.memberships;
create policy "Owners and managers read memberships, everyone their own"
  on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(organization_id, 'manager'));
```

**b) Details of the company.** Five nullable columns in `public.organizations`, each with a check:

| Column | Check, besides `btrim(x) = x` |
| --- | --- |
| `legal_name` | 1 to 120 characters |
| `tax_id` | 1 to 40 characters |
| `email` | up to 254, `~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'` |
| `phone` | up to 30, `~ '^[0-9+(). -]*$'` and `~ '[0-9]'` |
| `website` | up to 200, `~* '^https?://[^[:space:]]+$'` |

No grant is added: members can only select `id`, `name`, `created_at` and `currency` (`20261226120000_goals_and_settings.sql:342-343`), so a direct read of the new columns fails with `42501`.

- `public.get_company_details(organization_id uuid) returns table (name text, legal_name text, tax_id text, email text, phone text, website text)`: `stable security definer`, raises `42501` below manager with the message of `get_time_zone`.
- `public.set_company_details(organization_id uuid, name text, legal_name text, tax_id text, email text, phone text, website text) returns void`: starts with `private.lock_organization`; trims the texts and turns empty ones into null (the name stays text, so an empty one breaks its check); updates; on `check_violation` or `not_null_violation` raises `SG043`. Then it compares before and after as `jsonb` and, if something changed, writes one entry `organization.details_changed` of the entity `organization`, with `{"old": {...}, "new": {...}}` and only the fields that changed. A field that was or became empty is null.

The trigger `announce_time_zone` of `organizations` is replaced:

```sql
drop trigger announce_time_zone on public.organizations;
-- Not every update, because each sale changes sale_count in this table.
create trigger announce_organization
  after update of time_zone, name on public.organizations
  for each row when (old.time_zone is distinct from new.time_zone or old.name is distinct from new.name)
  execute function private.announce_time_zone();
```

The function keeps its name; its comment says that it also serves the name.

**c) Goals.**

```sql
-- changes: [{"seller_id": null, "amount": 100000.00}, {"seller_id": "…", "amount": null}]
-- A null seller is the company. A null amount removes the goal.
create function public.set_goals(organization_id uuid, period date, changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  change record;
  goal_id uuid; old_amount numeric; action text; missing numeric;
begin
  if set_goals.period < private.month_at(org.time_zone, now()) then … 'SG003';
  -- 22023: jsonb_typeof(changes) is distinct from 'array', an item that is not an object or lacks
  -- one of the two keys, or the same target twice, compared as uuid.
  …
  for change in
    select c.seller_id, c.amount from jsonb_to_recordset(changes) as c (seller_id uuid, amount numeric)
  loop
    -- SG004 for someone who is not a seller; SG005 for an amount that is not null and is NaN, zero,
    -- negative, above 9999999999.99 or with a third decimal. The checks of today's set_goal.
    -- Then: no goal and null, or the same amount → next one. Null → delete, 'goal.removed'.
    -- No goal → insert, 'goal.created'. Otherwise → update, 'goal.updated'.
    -- One entry for each, with the payload of today (period, seller_id, currency, old_amount, new_amount).
  end loop;

  select company.target_amount - coalesce((
      select sum(g.target_amount) from public.goals g
      where g.organization_id = org.id and g.period = set_goals.period and g.seller_id is not null), 0)
    into missing
  from public.goals company
  where company.organization_id = org.id and company.period = set_goals.period
    and company.seller_id is null;
  if missing > 0 and exists (
    select 1 from public.memberships m where m.organization_id = org.id and m.role = 'seller') then
    raise exception 'The goals of the sellers are below the goal of the company'
      using errcode = 'SG042', detail = missing::text;
  end if;
end; $$;
```

- The key test matters: without it, `{}` would mean "remove the goal of the company".
- A null or infinite `period` (`isfinite`), or one that is not the first day of a month, is refused with `22023` before everything else, because removing would not reach the check of the table.
- A `seller_id` that is not a uuid, or an `amount` that is not a number, fails in the conversion with `22P02`. The app never sends them, and nothing changes.
- `public.set_goal` and `public.remove_goal` are dropped. The triggers of `goals` (`record_goal_version`, `announce_change`) do not change.
- Seed and tests insert goals directly as the owner of the database, so the rule is of the API, as the other rules of goals.

**d) Audit.** `drop function public.audit_entries(uuid, int, text[], date, text, uuid)`, and create it with the text of `20270101120000_audit.sql:108-177`, where `month date` gives its place to `from_day date default null, to_day date default null`:

```sql
-- The first two use the index. The last two are exact, also where midnight happens twice in a year.
and (from_day is null or l.created_at >= (from_day - 1)::timestamp at time zone zone)
and (to_day is null or l.created_at < (to_day + 2)::timestamp at time zone zone)
and (from_day is null or private.day_at(zone, l.created_at) >= from_day)
and (to_day is null or private.day_at(zone, l.created_at) <= to_day)
```

Each limit works alone, with both days included. The variable `month_start` leaves. The index `(organization_id, created_at)` that the function uses today keeps serving.

**Grants.** `revoke execute … from public, anon, authenticated` and `grant execute … to authenticated` for the four functions that are created: `set_goals`, `get_company_details`, `set_company_details` and `audit_entries`.

**Data access**

| Table | Select | Insert, update, delete |
| --- | --- | --- |
| `goals` | owner and manager (before: also sellers with `view_goals`) | only functions |
| `memberships` | own row; every row for owner and manager (before: also `view_members`, `view_goals`) | only functions |
| `organizations` | same four columns as today; the five new ones only through `get_company_details` | only functions |
| `seller_permissions` | as today | only `set_seller_permissions`, now without the two |

**Rollback SQL** (after the app of before is back):

```sql
begin;
drop function public.set_goals(uuid, date, jsonb);
drop function public.audit_entries(uuid, int, text[], date, date, text, uuid);
drop function public.get_company_details(uuid);
drop function public.set_company_details(uuid, text, text, text, text, text, text);
drop trigger announce_organization on public.organizations;
alter table public.organizations
  drop column legal_name, drop column tax_id, drop column email, drop column phone, drop column website;
alter table public.seller_permissions drop constraint seller_permissions_not_ended;
drop policy "Owners and managers read goals" on public.goals;
drop policy "Owners and managers read memberships, everyone their own" on public.memberships;
-- Then run again, from the migrations that created them, with their grants:
--   set_goal and remove_goal            20261226120000_goals_and_settings.sql
--   the two policies                    20261227120000_sales_and_permissions.sql
--   the trigger announce_time_zone      20261231120000_tv_mode.sql
--   audit_entries                       20270101120000_audit.sql
--   private.grant_default_permissions   20270103120100_top_products.sql ("create or replace")
commit;
```

It loses the five new details. The two permissions come back turned off for the sellers who already exist (story R1a). Entries `organization.details_changed` stay, and the app of before shows the technical name of their action.

### 3.2 Permissions, menu and old addresses *(FR-1, FR-3)*

- `src/lib/permissions.ts`: the group "View" leaves. `shows` loses the two values: own and company progress show nothing else; ranking shows `view_own_progress`; charts and best-selling products show `view_company_progress`. New `ENDED_PERMISSIONS = [{ value: "view_goals", label: "Goals" }, { value: "view_members", label: "Members" }]`, only for the audit: its schema accepts them and its view names them, after the current ones.
- `getSellerPermissions` leaves with its page. `listMyOrganizations` and `getMembers` (§3.6) keep only values of `ALL_PERMISSIONS`, because the generated type still has the two.
- `listMembers` and `getGoals` use `requireManager`. `requirePermission` stays, for the products (`src/server/products/service.ts:64`). `listSellers` stays for Sales and goals.
- `src/server/organizations/menu.ts`: four sections. The link of Settings goes straight to `/settings/company`, without the redirect, and `MenuLink` gets `base`, the address that marks the section: `/settings` there, and the same as `href` in the others. `menu.tsx` loses three icons.
- `next.config.ts`, `redirects`, all with `permanent: false`:

| Source, after `/org/:orgId` | Destination, after `/org/:orgId/settings` |
| --- | --- |
| `/goals` | `/goals` (the query stays) |
| `/members`, `/members/:sellerId/permissions` | `/members` |
| `/integrations` | `/integrations` |

They run before the proxy, so someone signed out goes to the new address and from there to sign-in. If Next.js adds `sellerId` to the query, Members ignores it.

### 3.3 Settings and its tabs *(FR-2)*

```
settings/layout.tsx            title, tabs, data-medium
settings/tabs.tsx              client: marks the open tab
settings/page.tsx              redirects to company
settings/company/layout.tsx    menu of the three parts
settings/company/page.tsx      details      company/details-form.tsx
settings/company/region/page.tsx            settings-forms.tsx moves here
settings/company/calendar/page.tsx          calendar-forms.tsx moves here
settings/goals/page.tsx        §3.5
settings/products/page.tsx     loses "Back to Settings"
settings/members/page.tsx      §3.6
settings/integrations/page.tsx §3.7
```

- The layout calls `requireManager` and shows "Settings" as the `h1`. Every page calls a service that checks again (NFR-2).
- Tabs are a `nav` named "Settings" with links and `aria-current="page"`, not `role="tablist"`, because each one is a page. They wrap on narrow screens. Company is current in its three parts (`isInSection`). The menu of the parts compares the exact address.
- `data-medium` works like `data-wide`: `has-data-medium:max-w-[64rem]` in the layout of the organization. Audit uses it too.
- Titles inside the tabs are `h2`. `MonthNav` gets `level?: 1 | 2`, 1 by default, and loses `showAllMonths` and the month without value, which only the audit used.
- `revalidatePath` of the actions of calendar, products, TV, tokens, invitations, goals and permissions follows the new addresses. The one of the TV link also covers Integrations and Audit.
- The product list moves "New product" to the header of its card, and its dialog follows §3.8. Nothing else changes in it.
- Links to change: `audit/page.tsx` (TV link) to Integrations; the seller codes of the webhook to Members. The links to `/settings/products` stay valid.

### 3.4 Company *(FR-4, FR-5)*

- `organizations/schema.ts`: `companyDetailsSchema`, with the limits of §3.1: `nameSchema` for the name; the other fields are trimmed, and empty becomes null. The email uses `z.email()`, the website `z.url({ protocol: /^https?$/ })` and no spaces, each with a short message such as "Start with http:// or https://."
- `getCompanyDetails` and `setCompanyDetails` in `organizations/service.ts`, with `requireManager`. `SG043` becomes "Check the details and try again."; it only happens if the database refuses what Zod accepted.
- The generated types do not accept null in the arguments, so the service sends an empty text, which the function turns into null.
- `setCompanyDetailsAction` revalidates `/org/[orgId]` as a layout, so that the menu changes, and answers "Company details saved."
- The website is shown only in its field, never as a link.
- Audit: `organization.details_changed` in the subject Settings. Its payload is an `old` and a `new` with the six optional nullable texts. Text "Changed the company details.", with one change for each field and "None" for empty.
- Region keeps its two forms, or the currency as text when it is locked. Calendar keeps the days of the week and the list, and `AddDateForm` goes into a dialog opened by "Add date", which closes after adding and leaves the message on the page.

### 3.5 Goals *(FR-6 to FR-8)*

**`src/lib/goal-shares.ts`** (no React), used by the page and by the server:
- `parseGoal(text)`: `{ cents: number | null }` for a valid text, with null for empty or zero, or `{ error }` with the messages of `src/server/amount.ts`, which move to `src/lib/amount.ts` and are exported again from there.
- `parsePercent(text)`: the same for up to two decimals, "Enter a percentage like 25.00, without commas."
- `amountFromPercent(percent, companyCents)` and `percentFromAmount(cents, companyCents)`, rounded to cents and to two decimals.
- `compareGoals(companyCents, sellerCents[])`: `{ totalCents, missingCents, aboveCents }`. Missing is zero without a company goal or without sellers in the list.

**Reading.** `getGoals` keeps its shape and uses `requireManager`. `summarizeGoals` uses `compareGoals` and returns `missing` and `above` instead of `difference`, and the `share` of each seller. `editable` is `month >= currentMonth`.

**Page.** `settings/goals/page.tsx?month=` shows `MonthNav level={2}` and a card, `GoalsCard` (client):
- *Seeing:* the goal of the company, or "No company goal"; the total of the sellers; "Missing R$ 2,000.00" or "R$ 500.00 above the company goal" or "The seller goals match the company goal"; the bar of the total, up to 100%; and the list with name, share with a small bar, and amount or "No goal". Missing has an icon and text, not only a color. "This month is closed." replaces the button in closed months.
- *Editing:* "Edit goals" copies the sellers and their saved values once. That copy is `before` in every line, and what "without changes" compares with, until "Cancel" or a save. New props while editing never touch it: after `SG042` they have what the other person changed, and taking `before` from them would make that goal look edited here and undo it. The month navigation leaves the screen, so the card owns it as `children` of its header. Each seller has two fields, "Share of <name>, in percent" and "Goal of <name>". Typing in one fills the other; the one being typed never changes under the cursor. Changing the company recalculates the percentages from the amounts. With an invalid company goal the percentages are off.
- The total, what is missing and the button follow each key. The text of the total is in a `role="status"` that is updated 500 ms after the last key, so that a screen reader does not read each one.
- "Save goals" is off with an invalid field, with something missing, while saving, and without changes.
- `key={orgId + month}` keeps the values of one month out of another. After saving, the card goes back to seeing, with "Goals saved."

**Leaving.** `src/lib/use-leave-warning.ts`, `useLeaveWarning(isActive)`: `beforeunload`, and a listener of clicks on `document` in the capture phase that asks with `window.confirm` when a click without modifier keys on an `a[href]` of the same tab would leave, and stops it if the person stays. It covers tabs, menu and list of organizations. The back button does not ask (story D5d).

**Saving.** The form sends one field, `goals`, with JSON: `{ sellerId: string | null, before: string, after: string }[]` for every line.
- `saveGoalsFormSchema`: organization, month, and the list, parsed from the JSON with Zod, up to 1,000 lines, each target once, texts through `parseGoal`.
- `saveGoals` in the service: `requireManager`; the changes are the lines where `before` and `after` are different amounts; without any, it returns without a call; otherwise `rpc("set_goals")` with `amount` as a number.
- Errors: `SG003`, `SG004` and `SG005` as today. `SG042`: "The seller goals are R$ 2,000.00 below the company goal. Someone may have changed other goals of this month: Cancel shows the current ones.", with the amount from `error.details`. The page keeps everything typed.
- The action revalidates `/org/[orgId]/settings/goals` in success and after `SG004` and `SG042`, so that "Cancel", which leaves the editing and drops the copy, shows the current values. Not after `SG003`: without a month in the address, the page would open the next month and lose the message and what was typed.
- An invalid line has no field of its own in the answer, because the page already checks each one: it becomes the message of the form.

**Demo.** `scripts/generate-seed.ts`: `Math.floor` instead of `Math.ceil` in the goal of the company, and its comment. The number of random values does not change, so ids, sellers, sales and products stay. The company goal falls by 5,000 in the 43 months that were below: Aurora goes from 9,663,500 to 9,558,500 in the sum of all goals (21 months), Harbor from 5,876,000 to 5,766,000 (22 months). `npm run db:seed` writes `seed.sql`; its diff must only have amounts of company goals.

### 3.6 Members *(FR-9)*

- `getMembers` in `permissions/service.ts`: `requireManager`, one query of `memberships` with `seller_permissions(permission)`, in the order of today. It also gives the text of access of each person (story D9), so the page only shows it. It replaces `listMembers` on the page; the audit keeps `listMembers`.
- A table with initials, name, role, access (story D9) and "Permissions" for sellers. Below 640 px the access goes under the name.
- `PermissionsDialog` has `PermissionsForm`, with `onSaved`. Two columns from 640 px. `savePermissionsAction` answers with `success` instead of redirecting, and the page says "Permissions of <name> saved."
- The warning about what is shown stays an `AlertDialog`, over the dialog. Closing it returns the focus to the checkbox, as today.
- `InviteDialog` only for the owner, with `InviteForm`; after creating, it shows the link and "Done". `InvitationList` goes into its own card, "Pending invitations".
- The folder `members/` outside Settings leaves.

### 3.7 Integrations *(FR-10)*

- `getIntegrationCards(organizationId)` in `integrations/service.ts`: `requireManager`; `getTvSettings` for both, and `getIntegrations` only for the owner. The manager gets `webhook: null`, and no request about tokens is made.
- `IntegrationCard`: icon (`Webhook`, `Tv` of `lucide-react`) in a tile, a badge "Active" with a check or "Not connected", name, one sentence, a short fact ("2 active tokens", "Link created on Dec 18, 2026 (UTC)"), and "Configure" named "Configure <integration>". One column on narrow screens, two from 640 px.
- `WebhookDialog` (up to 42 rem, scrolls inside): address, tokens, seller codes, example. `TvDialog`: what the TV shows, and the link. Both use the forms of today, which move to this folder.
- A token or a link that was just created stays until the dialog closes.

### 3.8 Shared dialog behavior *(NFR-3)*

`src/components/ui/dialog.tsx` gets `FormDialogContent`: `DialogContent` with `onInteractOutside` prevented and an `isBusy` that also stops Escape and hides the closing button. `isBusy` comes from the form inside: `CreateTokenForm`, `RevokeTokenForm`, `TvSettingsForm`, `TvLinkForms`, `EndTvLinkForm`, `InviteForm`, `AddDateForm`, `PermissionsForm` and `ProductForm` get an optional `onPendingChange`, called from an effect with the `pending` of `useActionState`: `true` when it starts, and `false` in the cleanup. An idle form calls nothing, unlike `RecordSaleForm`, whose `false` when it opens would take one from the count below. Without it, Escape while a token is being created would close the dialog and the token would never be seen. The dialogs of the webhook and of the TV have several forms, so `useBusyCount()` beside it counts the ones that are saving, and the dialog is busy while the count is above zero; a form that leaves the page while saving gives its place back in that cleanup. The callback of `useBusyCount()` is the same in every render. `FormDialogContent` serves the new dialogs and the one of a product, and `new-sale-dialog.tsx` may use it if its behavior does not change.

### 3.9 Audit *(FR-11)*

**`src/lib/period.ts`** (no React). Options: `today`, `yesterday`, `last-7-days`, `last-30-days`, `this-month`, `last-month`, `this-year`, `all`.
- `periodDays(option, today)`: `{ from, to }`, both included, or nulls for `all`. "Last 7 days" is today and the 6 before.
- `readPeriod(query, today)`, in this order: `from` and `to`; `period`; the old `month`; "last 30 days".
  - Days go from 2000-01-01 to 2099-12-31. Only one of the two is that day alone. In the wrong order they are swapped. An end after today becomes today. A start after today, or an invalid day, ignores both.
  - `month=all` is `all`; the current month is `this-month`; an earlier one is its first and last day; a later one is ignored.
- `periodText(period)`: the name of the option, "Dec 1, 2026" or "Dec 1, 2026 to Dec 5, 2026".

**Service.** `getAudit` asks for `current_day` instead of `current_month`, and calls `audit_entries` with `from_day` and `to_day`. It returns `period`, `today` and `days: { title, entries }[]`. `Entry` gets `subject` (null for an unknown action) and `isBlocked` (`tv.amounts_refused`). Links to other pages of the list keep the period as it was asked, so a relative one stays relative.

**Page.** `h1` "Audit"; a card with the form (`next/form`): subject, person, period, "Search". Then one section for each day with an `h2`, and the entries: icon of the subject in a tile, text, changes, author and time. A blocked attempt has the tile in `destructive` over `destructive-muted`, a pair that the test of colors has. `TvLinkCard` stays for the subject TV.

**`period-field.tsx`** (client): a button with the text of the period opens a popover (new `src/components/ui/popover.tsx`, from `radix-ui`).
- The options are buttons with `aria-pressed`; choosing one closes the panel. Two `type="date"` fields, "From" and "To", with `min` and `max`; and one month with its days as buttons, weeks starting on Monday, with previous and next month.
- Days: the first click starts, the second ends, and a third starts again. Each has its whole date as its name, `aria-pressed` for those in the period, and days after today are off. Only one day is in the tab order; the arrows move by day and by week, and pass to the next month at its edges.
- "Apply" takes one or two days, and Enter in a field does the same. It uses the rules of `readPeriod`: one day alone, swapped days and an end after today are accepted as there. Whenever `readPeriod` would ignore the days (none, a start after today, or a year outside 2000 to 2099, as when typing "26"), or a field is incomplete (`validity.badInput`), the panel stays open and says "Choose days from 2000 up to today.", and the period of before stays. "Cancel", Escape and a click outside keep the previous period.
- The choice goes to hidden fields of the form, `period`, or `from` and `to`, so nothing is searched before "Search" (D12a). The field starts again when the address changes, by its `key`.
- The day text in the button and the days off come from `today` of the server, not from the clock of the browser.

**Old links.** The notice opens `?subject=tv&period=all`.

### 3.10 Notice *(FR-12)*

- `openLive` returns `{ ask, close }`; its two users change. After a dismissal is saved, the notice asks again, and the number comes from the database, which counts only after `dismissed_until`.
- "See the audit" keeps `window.location.href` from the click, and only navigates after the dismissal if it is still the same.
- When the focus was inside a notice that leaves, it goes to the "Dismiss" of the next one, or else to `main`. The `main` of the organization gets `tabIndex={-1}`, without an outline when focused that way. On pages without it (the signed-in TV has its own `main`), the component looks for `document.querySelector("main")` and adds the attribute if it is missing.

### 3.11 Files

| File | New/changed | FR |
| --- | --- | --- |
| `supabase/migrations/20270104120000_settings.sql` | new | 3, 4, 7, 11 |
| `src/types/database.ts`, `supabase/seed.sql` | generated | 3, 4, 7, 8, 11 |
| `scripts/generate-seed.ts` | changed | 8 |
| `next.config.ts` | changed | 1 |
| `src/lib/{goal-shares,amount,period,use-leave-warning}.ts` | new | 6, 7, 11 |
| `src/lib/{permissions,live}.ts` | changed | 3, 12 |
| `src/components/ui/popover.tsx` | new | 11 |
| `src/components/ui/dialog.tsx`, `src/components/month-nav.tsx`, `src/components/attempt-notices-client.tsx`, `src/app/tv/use-tv-data.ts` | changed | 2, 9, 12 |
| `src/server/amount.ts`, `src/server/goals/{actions,schema,service,summary}.ts` | changed | 6, 7 |
| `src/server/organizations/{actions,menu,schema,service}.ts` | changed | 1, 3, 4 |
| `src/server/permissions/{actions,service}.ts` | changed | 3, 9 |
| `src/server/audit/{schema,service,view}.ts` | changed | 3, 4, 11 |
| `src/server/webhooks/schema.ts` | changed | 1 |
| `src/server/integrations/{actions,service}.ts`, `src/server/{calendar,tv,invitations}/actions.ts` | changed | 2, 10 |
| `src/app/org/[orgId]/settings/**` (§3.3 to §3.7) | new, changed, moved | 2 to 10 |
| `src/app/org/[orgId]/{goals,members,integrations}/` | leave | 1 |
| `src/app/org/[orgId]/{layout,menu}.tsx` | changed | 1, 2, 12 |
| `src/app/org/[orgId]/audit/{page,period-field}.tsx` | changed, new | 11 |
| Tests (§5), `README.md`, `docs/PROJECT_BRIEF.md` | changed, new | 13 |

**Webhook:** the message of `src/server/webhooks/schema.ts:13` says "Integrations page"; it becomes "the Integrations tab of Settings", and its test follows.

**README:** features (lines 24, 26 and 32: the audit by period, the permissions, settings in tabs no longer planned), the default permissions of the demo (62), TV mode (95), Audit (106), and the places that say "Integrations page" (112, 135). **Brief:** the columns of `organizations`, the list of `seller_permissions`, the table of roles (goals and members no longer for sellers; company details for owner and manager), and V4 without a future tense.

## 4. Acceptance criteria (story numbering)

| AC | Covered by | Verified by |
| --- | --- | --- |
| AC1, AC2 | FR-1, FR-2 | §5.5, §5.8 |
| AC3 | FR-3, NFR-2 | §5.1, §5.2, §5.3, §5.5, §5.8 |
| AC4, AC5 | FR-4, FR-5 | §5.3, §5.5, §5.8 |
| AC6, AC7 | FR-6 | §5.4, §5.8 |
| AC8 to AC11a | FR-7 | §5.1, §5.4, §5.5, §5.8 |
| AC12 | FR-8 | §5.0, §5.1 |
| AC12a | FR-2 | §5.8 |
| AC13, AC14 | FR-3, FR-9 | §5.2, §5.4, §5.6 |
| AC15, AC16 | FR-9, FR-10 | §5.5, §5.8 |
| AC17 | FR-11 | §5.3, §5.4, §5.6 |
| AC18, AC19, AC19a | FR-11 | §5.6, §5.8 |
| AC20 | FR-12 | §5.7, §5.8 |
| AC21, AC22 | NFR-3, NFR-4 | §5.8 |
| AC23 | FR-13 | §5.9 |

## 5. Test plan

### 5.0 Existing tests that change

| File | Why |
| --- | --- |
| `supabase/tests/goals.test.sql` | every use of the two functions; rewritten for `set_goals` (§5.1). The seller no longer reads goals |
| `supabase/tests/calendar.test.sql`, `settings.test.sql`, `tv.test.sql` | their goals of the company alone would be refused, because their organizations have sellers. What they check are triggers and the lock of the currency, so a helper in `pg_temp`, `security definer`, writes the goal; at least one change in each goes through `set_goals` with a valid month |
| `supabase/tests/tenant_isolation.test.sql` | the two functions leave, and `set_goals`, `get_company_details` and `set_company_details` enter, for another organization, an unknown one and without a session; default permissions from 8 to 6 |
| `supabase/tests/permissions.test.sql`, `dashboard.test.sql`, `sales.test.sql`, `webhook.test.sql` | lists with the two permissions |
| `supabase/tests/audit.test.sql` | `month` by the two days (§5.3) |
| `supabase/tests/dashboard_seed.test.sql` | the sums 9,558,500.00 and 5,766,000.00, and any goal of the company of a tested month, worked out from the text of the seed |
| `tests/lib/{permissions,paths}.test.ts`, `tests/server/permissions/schema.test.ts`, `tests/server/organizations/{menu,service}.test.ts`, `tests/server/integrations/service.test.ts`, `tests/server/audit/{service,view}.test.ts`, `tests/server/goals/{schema,service,summary}.test.ts`, `tests/server/actions.test.ts`, `tests/server/tv/actions.test.ts`, and the ones of `tests/server/webhooks/` if they have the text of §3.11 | permissions, menu, addresses, goals and period |

### 5.1 pgTAP, `goals.test.sql`
- A valid month by the owner and by the manager; each change has one entry with the payload of today; the same amount writes nothing.
- 100,000.00 with 99,999.99 → `SG042` with detail `0.01`, nothing changed and no entry. With 100,000.00 and with 100,000.01 → accepted.
- Company alone with sellers → `SG042`. In an organization without sellers → accepted. Sellers without a company goal → accepted. Removing the company goal with sellers below it → accepted.
- Lowering one seller and raising another in the same call → accepted when the result is enough, whatever the order of the list.
- An open month that was already below (inserted directly): the migration does not touch it, a change that still leaves it below → `SG042`, and one that fixes it → accepted.
- Two changes in sequence of different sellers, each one with only its line → both stay (AC10).
- `SG003`, `SG004` (owner, manager, seller of another organization), `SG005` (zero, negative, third decimal, above the limit, `NaN`).
- `22023`: null, object, `[{}]`, item without `amount`, repeated seller, company twice, the same uuid in capital letters, day 2, null and infinite period. `22P02`: a seller or an amount that is only text. `[{}]` does not remove the company goal.
- If the audit fails, nothing changes. A seller, an outsider and someone signed out → `42501`.
- The versions of a past day stay, and the TV is told once for a call with five changes.
- In the demo, no month has the sellers below the company.

### 5.2 pgTAP, permissions
- A new seller gets the six default ones. A seller with every current permission reads no goal, and only their own membership; still reads their own sales with their name, and records a sale.
- Giving `view_goals` or `view_members` → `23514`, and the old ones stay.
- The delete and the constraint of the migration are checked on a database seeded at the version before, by the implementer, and the result goes into the delivery report (AC14).

### 5.3 pgTAP, company and audit
- `settings.test.sql`: each field with its limits, accepted and refused (`SG043`), trimmed, cleared with an empty text; one entry with only what changed; no entry without a change; the manager can and the seller cannot, neither read nor write; a direct `select legal_name` → `42501`.
- `tv.test.sql`: a new name tells the TV; a sale number does not add a second message.
- `audit.test.sql`: one day; two days; only the start; only the end; the seconds around midnight of São Paulo of the current test, on both limits; the repeated hour of midnight of `America/Havana` on both limits; together with actions, author and pages.

### 5.4 Vitest, `src/lib`
- `goal-shares`: 25 of 100000.00 → 25000.00; 30000 → 30.00; 33.33 → 33330.00; empty and zero → null; comma, third decimal, negative and letters → error; share above 100%; missing 0.01; no company; no sellers; the largest amount without losing cents.
- `period`: each option at the ends of a month, of a year and of February in a leap year; each rule of `readPeriod`, with arrays and invented texts.
- `permissions`: the lists, the conflicts that remain, and the ended ones outside `ALL_PERMISSIONS`.

### 5.5 Vitest, `src/server` and configuration
- Menu by role and with each permission. Redirects of `next.config.ts`, by source and destination.
- `saveGoals`: only the lines that changed; none without changes; each error with its text; the action keeps the values.
- Company: schema and service. Integrations: the manager causes no request for tokens. Members: text of access for each role.

### 5.6 Vitest, audit
- The service sends the two days for each kind of address, and ignores what is invalid. Entries grouped with "Today" and "Yesterday" by the day of the organization; an unknown action has no subject and stays in the list; `details_changed`; an old entry with "Goals" and "Members".

### 5.7 Vitest, notice
- What decides where the focus goes and whether to navigate, if it can be separated without React; otherwise §5.8 covers it.

### 5.8 Browser (production build, port 3123)
1. Owner, manager and seller: the menu; every tab and part by click, reload and back; old addresses, with a month and signed out; the seller gets 404 in every address of Settings and in the old ones.
2. Company: save, error, clear; the name in the menu and on an open TV. Region and calendar as before.
3. Goals: see, edit, percentage and amount, missing 0.01, cancel, save; leaving by tab, menu, list of organizations, reload and back; an organization without sellers; a closed month and a future one; two windows of AC10, also saving again after the refusal: the goal of the other person stays.
4. Members: permissions with a warning, save, invite, copy, revoke. Products: create, edit, archive, restore.
5. Integrations: owner and manager; token and link appear once; a click outside does not close; revoke; turn off.
5a. In each dialog that saves, the one of a product included, Escape and the closing button while the answer is held back: it stays open, and the token, the link or the invitation appears. In the webhook, also with two forms saving at once.
6. Audit: each option, two days, with only the keyboard; "Older" keeps the filters; from the notice to the card of the link.
7. Notice: slow dismissal with a new attempt, leaving while it waits, and the focus.
8. Direct calls to the API as a seller: goals, members, details, `set_goals`, `set_company_details`.
9. 360, 1024 and 1440 px, both themes.

### 5.9 Commands
Lint, typecheck, build, `npm test`, `npm run test:db`, `npm run test:parity`, after `npx supabase db reset`.

### 5.10 Manual (user)
Sign in as the owner: change the name of the company; edit the goals of the month until something is missing and then enough; change the permissions of a seller and sign in as them; open the two integrations; search the audit of yesterday and of two chosen days; repeat on a phone.

## 6. Risks and points of attention

- **Order on a hosted database:** migration first, deploy right after (story R1). In between, the app of before cannot save goals, open Audit, or save permissions with one of the two turned on.
- **Not proven while planning**, because the local database was down in the last rounds: that the migration and the rollback run, the plan of `audit_entries`, `SG042` with its detail through the API, and the repeated midnight. The tests cover them, except two that the implementer runs once and reports: the rollback, followed by the migration again, and the plan of the search by period. `audit_entries` is `plpgsql`, so its inner query is explained with the values in place of the parameters, with the demo data and then with 10,000 more entries, in a transaction that ends in `rollback`.
- **Many tests change at once** → §5.0 says why for each file. A test may change what it calls, not what it proves.
- **`jsonb` numbers:** amounts have up to 12 digits, which JavaScript and `numeric` keep exactly.
- **`window.confirm` on a click** depends on a listener outside React → step 3 of §5.8 covers each way of leaving.
- **Moved files** hide changes in the diff → they keep their names where they can, so that Git follows them.

## 7. Out of scope

As in the story §6.

## 8. Critique resolution

**Round 1 (NEEDS_REVISION, 4.2, CONFORMANT)**
- C1 → fixed in §3.5: `before` is a copy made by "Edit goals". Test in §5.8, step 3.
- C2 → fixed in §3.8 and §5.8, step 5a.
- C3 → fixed in §3.2 and §3.3.
- C4 → fixed in §3.1 and §3.4; the digit of the phone is now in story D4b.
- C5 → fixed in §3.1 d and §5.3.
- C6 → fixed in §3.9.
- C7 → fixed in §3.1 c, §3.5 and §5.1.
- C8 → fixed in §3.11.
- C9 → fixed in §3.6.
- C10 → fixed in §3.2.

**Round 2 (NEEDS_REVISION, 4.3, CONFORMANT)**
- C11 → fixed in §3.3, §3.8 and §5.8, step 5a.
- C12 → fixed in §3.8 and §5.8, step 5a.
- C13 → fixed in §3.5.
- C14 → fixed in §3.9.

**Round 3 (APPROVED, 4.55, CONFORMANT)**
- C15 → fixed in §3.8.
- C16 → fixed in §6.
