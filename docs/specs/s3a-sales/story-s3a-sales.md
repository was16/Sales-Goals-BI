# Story — Sales, returns and seller permissions (S3a)

> **Status:** Implemented (2026-12-26), pending the user's manual test. Rev. 3. [Spec](spec-s3a-sales.md) approved in round 2, score 4.8. Story analysis: GO in round 2, 10/10; rev. 3 applies its five LOW findings
> **Branch:** `feat/s3-sales` (already created by the user)
> **Original request:** "fiz o merge, pode iniciar-demanda S3 na branch nova". Brief, `docs/PROJECT_BRIEF.md` §6: "**S3 — Sales** - Record a sale manually (form) or through `POST /api/webhooks/sales` authenticated by an organization token. - Acceptance: invalid payloads return 422 with a readable error; tokens are stored hashed and can be revoked; duplicate webhook deliveries (same external id) are ignored."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — three new tables, changes to two existing RLS policies, and permissions that affect pages that already exist.

---

## 1. Objective

Goals exist since S2, but there is nothing to measure against them. This story lets sellers, managers and owners record sales by hand, cancel them on the same day and register returns afterwards. Owners and managers choose what each seller can do and see.

The result of a closed month never changes, so the dashboard (S4) can rely on it.

The user split S3 in two. **S3a** (this story) covers the manual part of the brief and the rules the user added. **S3b** covers the webhook, its tokens and the external code of each seller, on its own branch. The three acceptance criteria of the brief are all about the webhook, so they belong to S3b.

## 2. Findings

**Database**
- `goals` and `audit_log` show the pattern to follow: clients only read, and every write is a `security definer` function that also logs (`supabase/migrations/20261226120000_goals_and_settings.sql:1-2`, `:96-116`).
- `private.lock_organization` refuses sellers (`:81-84`), so functions that sellers call need another check.
- `set_currency` only looks for goals (`:234`). Sales are money too, and amounts are never converted.
- `memberships` has the unique key `(organization_id, id)` for composite foreign keys (`supabase/migrations/20261224120000_accounts_and_organizations.sql:28-29`).
- Every member reads all memberships (`:223-225`) and all goals (`20261226120000_goals_and_settings.sql:376-378`). Both policies must change to respect the new permissions.
- `accept_invitation` creates seller memberships (`20261224120000_accounts_and_organizations.sql:167-173`); the seed and the tests insert them directly.
- Members cannot read the time zone (`20261226120000_goals_and_settings.sql:341-343`), so the database must tell the page which day it is, as `current_month` does for months (`:313-321`).
- The API returns at most 1,000 rows per request (`supabase/config.jsonc:20`), so a page cannot add up a month of sales by itself.

**Server**
- `amountSchema` already has the rules for typed amounts (`src/server/goals/schema.ts:8-21`), and `goalError` the messages (`src/server/goals/service.ts:21-32`).
- `getGoals` gets the seller names from `listMembers` (`src/server/goals/service.ts:46`), so hiding members would also break Goals.
- `requireOrganization` answers 404 to non-members, and `requireManager` to sellers (`src/server/organizations/service.ts:35-50`).
- `getSettings` works out `currencyLocked` from goals only (`src/server/organizations/service.ts:83-92`), and the SG006 message mentions only goals (`:56`).

**Pages**
- Members is the landing page in five places: `src/app/page.tsx:6`, `src/app/org/[orgId]/organization-switcher.tsx:19`, `src/server/organizations/actions.ts:16`, `src/server/invitations/actions.ts:37` and `src/app/invite/[token]/page.tsx:24`. A seller who cannot see Members would land on a 404 page.
- The navigation shows Goals and Members to everyone (`src/app/org/[orgId]/organization-nav.tsx:14-18`).
- Settings says "Goals use this currency" and "The currency cannot change while there are goals" (`src/app/org/[orgId]/settings/page.tsx:22`, `:30`).
- `SelectField` only accepts options whose text is also their value (`src/components/form.tsx:74-78`), which does not fit a list of sellers.

**Map of functions** (requested by the user, as the basis for the permissions page)

| Group | Function | Owner and manager | Seller |
| --- | --- | --- | --- |
| Sales | See own sales and returns | all sales | always |
| Sales | Record own sales | for any seller | **permission**, on by default |
| Sales | Cancel own sales on the same day | any sale | **permission**, off by default |
| Sales | Register returns of own sales, and cancel them on the same day | any sale | **permission**, off by default |
| View | Goals of the company and of every seller | always | **permission**, on by default |
| View | Members | always | **permission**, on by default |
| View | Dashboard and leaderboard | S4 | S4 adds its permission |
| Management | Set goals; change currency and time zone; change seller permissions | always | never |
| Management | Invite members; manage tokens (S3b) | owner only | never |

**Roles affected:** all three. A non-member gets the same 404 page as for an organization that does not exist.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | S3 is delivered in two parts: S3a (this story) and S3b (webhook, tokens, external seller codes). | Two smaller pull requests are easier to test and review. | user, 2026-12-26 |
| D2 | A sale is never edited or deleted. It can be canceled: it stays visible, marked as canceled, and stops counting. | Keeps the full history. | user, 2026-12-26 |
| D3 | A sale can be canceled only on the day it was recorded, and only while it has no return that counts. After that day closes, it can only be returned. | The day's result is final once the day is over. The second condition only matters after a time zone change (R3). | user, 2026-12-26 (second condition: technical proposal) |
| D4 | Returns start on the day after the sale. A return can be for the whole sale or for part of it. A sale can have several returns, which never add up to more than its amount; canceled returns do not count. To return part of a sale on the same day, cancel it and record a new one. | On the day itself the user wants cancellation; after it, returns. A customer can return a single item. | user, 2026-12-26 |
| D5 | A return counts in the month in which it is registered, against the seller of the sale. | The result of a closed month never changes. | user, 2026-12-26 |
| D6 | A return can be canceled only on the day it was registered. It stays visible, marked as canceled, and stops counting. | Fixes a typing mistake with the same rule as sales. | user, 2026-12-26 |
| D7 | The date of a sale is always the moment it is recorded. Nobody can choose it. Returns work the same way. | The user's choice. It also rules out future dates and closed months. | user, 2026-12-26 (returns: technical proposal) |
| D8 | A sale or return keeps the local day it was recorded on. A later change of time zone never moves it to another day or month. | Settles the question that S2 left open (its R2). | user, 2026-12-26 |
| D9 | Only members with the `seller` role are credited with sales. Owners and managers choose the seller; sellers always record in their own name. | Same rule as goals. | user, 2026-12-26 |
| D10 | A seller only sees their own sales and returns, on the page and through the API. Owners and managers see all of them. | The user's choice. The S4 leaderboard will need a function that returns only totals. | user, 2026-12-26 |
| D11 | Each seller has permissions, shown in two groups: Sales (record, cancel, return) and View (goals, members). Marking a group marks all of its permissions; each can also be changed alone. | The user asked for a full permissions page, with cancel and return grouped but separable. | user, 2026-12-26 |
| D12 | Sellers can never get management functions. Settings stays closed to them. | Whoever needs those becomes a manager. Keeps the user's decision in S2 (D22). | user, 2026-12-26 |
| D13 | Owners and managers change the permissions of sellers. Each change is recorded in `audit_log`. | They already cancel and return any sale. | user, 2026-12-26 |
| D14 | Owners and managers can always do everything in the Sales and View groups. | The permissions are for sellers only. | user, 2026-12-26 |
| D15 | Defaults for current and new sellers: record sales, goals and members on; cancel and return off. | Nobody loses what they have today, and the brief lets sellers record their own sales. Cancel and return need an explicit permission (user). | technical proposal |
| D16 | "Own sales" means sales credited to the seller, even if a manager recorded them. | The sale counts for the seller either way. | technical proposal |
| D17 | Sellers always see their own sales, even without permission to record. | Someone whose result is measured must be able to check it. | technical proposal |
| D18 | Each sale gets an automatic reference: a number that grows by one in each organization, shown as `#1042`. | The user wants a reference, preferably generated. A short number is easy to say and to look for. | user, 2026-12-26 (format: technical proposal) |
| D19 | Recording and canceling a sale, registering and canceling a return, and changing permissions all write to `audit_log`, in the same transaction. | Shows who did it, including a manager acting for a seller. | technical proposal; user for cancellations and permissions |
| D20 | The currency cannot change while there are goals or sales. As sales are never deleted, the first sale locks the currency for good, even if it is canceled. | Extends S2 D8 to sales. Unlike goals (S2 D12), an old amount never appears in a new currency. | user, 2026-12-26 |
| D21 | Without the Members permission, the page is a 404, its link disappears and the API only returns the seller's own membership. While the seller can see goals, the API also returns the names of the other sellers. | The Goals page shows those names anyway. | technical proposal |
| D22 | Without the Goals permission, the page is a 404, its link disappears and the API returns no goals. Replaces S2 D3, in which every member always saw the goals. | A permission that only hides a link protects nothing. | user, 2026-12-26 (Goals as a permission); technical proposal (how it is enforced) |
| D23 | Sales becomes the landing page instead of Members. | It is the only page every member can always open, and the most used one. Replaces S2 D24. | technical proposal |
| D24 | The Sales page shows one month at a time, up to the current one: the sales of the month, the returns registered in it, and the net total (sales minus returns, without canceled ones). A seller sees their own total. An invalid or future month in the address opens the current one. | Shows the effect of D2 and D5. Progress against goals and rankings stay in S4. | technical proposal |
| D25 | The sales and returns lists show the newest first, 50 per page. | A busy month can go past the 1,000 rows the API returns. | technical proposal |
| D26 | Canceling a sale or return asks for confirmation. | It cannot be undone. | technical proposal |
| D27 | Amounts of sales and returns follow the rules of S2 (D17 and D23). | One way of typing money in the whole app. | technical proposal |
| D28 | The `source` column of the brief is added by S3b. | Until then, every sale is manual. | technical proposal |
| D29 | A sale can be opened by its exact reference, in any month. A seller only finds their own; any other number gives the same "not found" answer as one that does not exist. | Returns happen on later days, often in another month. This is what the reference is for. | technical proposal |
| D30 | A sale shows its reference, day, seller, amount, amount already returned and whether it was canceled. The page of a canceled sale leaves out the amounts returned and left (accepted by the user for now, 2026-12-26). A return shows the reference of the sale, day, seller, amount and whether it was canceled. No times are shown. | The amount left is needed to register a return. Sellers cannot read the time zone, and the reference already tells sales apart. | technical proposal |
| D31 | Every function that changes sales, returns or permissions checks the caller's permission, then locks the organization before it checks anything else, as in S2 D14. | Two requests at the same time cannot return more than the sale, repeat a number, or mix a first sale with a currency change. | technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** Given a seller with permission to record, when they submit an amount, then the sale appears in the list in their name, with today's date in the organization's time zone and the next reference number. The form has no date and no seller field. Without that permission, the form does not appear and the API refuses.
- [ ] **AC2** Owners and managers record a sale for a seller chosen from a list. The database refuses a sale for an owner, a manager or someone from another organization, and refuses a seller who tries to record for someone else. While there are no sellers, the page says so instead of showing the form.
- [ ] **AC3** Two sales of the same organization never get the same number, even when recorded at the same time. Each organization has its own sequence, starting at 1.
- [ ] **AC4** Invalid amounts (zero, negative, not a number, too large, with a comma or more than two decimals) show a readable error and record nothing, for sales and returns. The database refuses them too, without rounding.
- [ ] **AC5** A sale can be canceled on the day it was recorded. It stays in the list marked as canceled and leaves the total. Canceling it again, on a later day, or while it has a return that counts is refused, on the page and through the API.
- [ ] **AC6** From the day after the sale, a return can be registered for all or part of the amount that is left, which the page shows. A return on the day of the sale, of a canceled sale, or above what is left is refused with a readable error. Two returns sent at the same time cannot exceed the amount of the sale together.
- [ ] **AC7** A return lowers the total of the month in which it is registered. The total of the month of the sale does not change.
- [ ] **AC8** A return can be canceled on the day it was registered. It stays visible, stops counting, and its amount can be returned again. On a later day, it is refused.
- [ ] **AC9** The day rules have tests on both sides of local midnight, in a time zone other than UTC. Changing the time zone does not change the day or month of existing sales and returns.
- [ ] **AC10** A seller cancels and returns only their own sales, and only with the matching permission. Without it, the buttons do not appear and the API refuses. Owners and managers can always do both for any sale.
- [ ] **AC11** A seller cannot read sales, returns or totals of other sellers, on the page or through the API.
- [ ] **AC12** Owners and managers open the permissions of a seller from Members, see the two groups, and can mark a whole group or each permission. Saving takes effect on the seller's next request. Sellers get the 404 page and cannot change permissions through the API, not even their own. They can read their own, but not those of colleagues.
- [ ] **AC13** Existing sellers and those who accept an invitation have the defaults of D15. Owners and managers have no permissions to change.
- [ ] **AC14** Without the Goals or the Members permission, a seller has no link to that page, gets a 404 there, and cannot read the data through the API, except for the names in D21. With Goals and without Members, the Goals page still works.
- [ ] **AC15** Signing in, switching organizations, creating one, accepting an invitation and following "Open the organization" on an invitation to an organization the user already belongs to all lead to Sales.
- [ ] **AC16** Each action in D19 adds one `audit_log` entry with its author and the values that matter. If the entry cannot be written, the action does not happen. Saving permissions without a change adds none.
- [ ] **AC17** The currency cannot change once the organization has a sale, even a canceled one, and Settings explains it. A first sale and a currency change sent at the same time cannot both succeed.
- [ ] **AC18** A member of organization A cannot read or change sales, returns or permissions of organization B. Signed-out visitors cannot either. No client can write to the new tables directly. The isolation test covers all of them.
- [ ] **AC19** The Sales page opens on the current month, moves to earlier months and never past the current one. An invalid or future month in the address opens the current one. The total is right with more than 1,000 sales in a month, and the lists have pages.
- [ ] **AC20** The seed has sales, canceled sales and returns for both demo organizations, and a seller who can cancel and return. Running the generator twice gives the same file.
- [ ] **AC21** The new pages work with the keyboard, on mobile and on desktop.
- [ ] **AC22** Lint, typecheck, Vitest, pgTAP and build are green, with new tests covering AC1 to AC14, AC16 to AC19 and AC23.
- [ ] **AC23** Typing a reference opens that sale, from any month, with the actions the user can take. A seller who types the number of another seller's sale sees the same message as for a number that does not exist.

## 5. Tasks

- [x] New migration — sales, returns and seller permissions, with constraints, RLS and grants; functions for each action, the current day and the monthly total; default permissions for current and new sellers; new policies for `goals` and `memberships`; currency lock. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1-AC14, AC16-AC19)
- [x] `src/server/sales/` — schema, service and actions (AC1, AC2, AC4-AC8, AC10, AC11, AC19, AC23)
- [x] `src/server/permissions/` — schema, service and actions (AC12-AC14)
- [x] `src/server/goals/` and `src/server/organizations/` — permission checks, seller names, shared amount rules, currency lock (AC4, AC14, AC17)
- [x] `src/app/org/[orgId]/sales/` — list, total, form, finding a sale by reference, cancellation and return (AC1, AC2, AC5-AC8, AC10, AC19, AC21, AC23)
- [x] `src/app/org/[orgId]/members/` — link to each seller's permissions, and the permissions page (AC12, AC21)
- [x] Navigation, the five landing links and the Settings texts (AC14, AC15, AC17)
- [x] `scripts/generate-seed.ts`, `supabase/seed.sql` and `src/types/database.ts` (AC20)
- [x] pgTAP: sales, returns and permissions; new tables in the isolation test; currency lock in the settings test (AC2-AC14, AC16-AC19, AC23)
- [x] Vitest: schemas, services and error messages (AC1, AC2, AC4-AC8, AC10, AC12, AC14, AC19, AC23)
- [x] Documentation — README (features, the section "Business rules on the server", and which demo seller can cancel and return) and `docs/PROJECT_BRIEF.md` (data model, roles, S3 split into S3a and S3b, currency rule)
- [ ] Manual test (spec §5)

**File List:**

- New: `supabase/migrations/20261227120000_sales_and_permissions.sql`, `supabase/tests/sales.test.sql`, `supabase/tests/permissions.test.sql`
- New: `src/lib/permissions.ts`, `src/lib/day.ts`, `src/lib/paths.ts`, `src/components/month-nav.tsx`
- New: `src/server/amount.ts`, `src/server/sales/{schema,view,service,actions}.ts`, `src/server/permissions/{schema,service,actions}.ts`
- New: `src/app/org/[orgId]/sales/{page,sales-forms}.tsx`, `src/app/org/[orgId]/sales/[number]/{page,sale-forms}.tsx`, `src/app/org/[orgId]/members/[sellerId]/permissions/{page,permissions-form}.tsx`
- New: `tests/lib/{day,paths}.test.ts`, `tests/server/amount.test.ts`, `tests/server/permissions/schema.test.ts`, `tests/server/sales/{schema,view,service}.test.ts`
- Changed: `src/components/form.tsx`, `src/lib/form-state.ts`, `src/server/goals/{schema,service}.ts`, `src/server/invitations/actions.ts`, `src/server/organizations/{actions,service}.ts`
- Changed: `src/app/page.tsx`, `src/app/invite/[token]/page.tsx`, `src/app/org/[orgId]/{layout,organization-nav,organization-switcher}.tsx`, `src/app/org/[orgId]/{goals,members,settings}/page.tsx`
- Changed: `tests/server/actions.test.ts`, `tests/server/goals/{schema,service}.test.ts`, `tests/server/organizations/service.test.ts`, `supabase/tests/{settings,tenant_isolation}.test.sql`
- Changed: `scripts/generate-seed.ts`; generated: `supabase/seed.sql`, `src/types/database.ts`
- Changed: `README.md`, `docs/PROJECT_BRIEF.md`, and this story

## 6. Out of scope

- S3b: webhook, tokens, external seller codes, the `source` column and duplicate deliveries. The user also decided that the webhook will not cancel sales.
- S4: progress against goals, rankings, charts and the dashboard permission.
- Editing or deleting sales, choosing a date, and recording past sales.
- Customer data, products and items of a sale. A return only has an amount.
- Permissions for owners and managers, custom roles, changing roles and removing members.
- A page for `audit_log`, exporting sales, and any search other than by exact reference.

## 6.1 Dependencies and risks

- Depends on S1 and S2, both merged. S3b and S4 depend on this story.
- **R1** A sale forgotten until the next day counts on the day it is recorded, and one forgotten until the next month counts in the wrong month. → Consequence of D7, chosen by the user.
- **R2** Returns can make the total of a month negative. → The page shows it as it is; S4 must handle it.
- **R3** Changing the time zone can make "today" go back one day. Existing sales and returns keep their dates, but on the first day of a month the previous month reopens until local midnight, and new sales and returns count in it. Sales and returns of the day that comes back can be canceled again until it ends. → Accepted, as in S2 R2: only owners and managers can do it, it lasts less than a day, and it is recorded.
- **R4** The reference number reveals roughly how many sales the organization has, to sellers who only see their own. It never reveals amounts or sellers. → Accepted as the price of a short sequential reference.
- **R5** The new policies change what sellers read in pages that already exist. → The defaults keep today's behavior, and the existing tests must keep passing.
- **R6** Pressing the button twice could record a sale twice. → The button is disabled while saving, and the sale can be canceled on the same day by whoever has permission.
- **R7** The demo sales have fixed dates, so the current month becomes empty as time passes. → Also true for S4, which decides how the demo stays current.

## 7. Analysis resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → D29 and AC23 added; §6 now excludes only other kinds of search.
- C2 → asked again; the user chose to lock the currency for good at the first sale, even if canceled (2026-12-26). D20 has the right source.
- C3 → R3 states the reopened month; the rule about returns moved to D3 and AC5.
- C4 → D31 added; AC6 and AC17 cover simultaneous requests.
- C5 → R4 rewritten with the real reason.
- C6 → D30 added (fields, no times); D24 and AC19 cover invalid and future months.
- C7 → D4 has the same-day rule and its effect; D22 names S2 D3.
- C8 → documentation task extended.

**Round 2 (rev. 2 → rev. 3)**

- C9 → AC1 covers a seller without permission to record.
- C10 → AC12 separates reading from changing.
- C11 → D31 states the order used in S2.
- C12 → R3 mentions the cancellations that become possible again.
- C13 → AC2 covers an organization without sellers.

**Implementation, round 1**

- AC15 said "from a used invitation". S1 refuses used invitations for everyone, so that link only appears on a pending invitation opened by someone who is already a member. The wording was corrected; no behavior changed.

**Outside this story:** at the user's request, CI now runs only on pushes and pull requests to `main` (`.github/workflows/ci.yml`).
