# Story — Monthly goals (S2)

> **Status:** Implemented (2026-12-26), pending the user's manual test. Rev. 5. Approved by the user with one change: sellers have no access to Settings (D22). [Spec](spec-s2-goals.md) approved in round 2, score 4.8, then updated with D22. Story analysis: GO in round 2; rev. 3 applies its two LOW findings and rev. 4 aligns the wording of D14 with the spec
> **Branch:** `feat/s2-goals` (created during planning, at the user's request)
> **Original request:** "S2 — Goals. Owner/manager sets a monthly company goal and per-seller goals. Acceptance: one goal per seller per month (unique constraint); editing a goal writes to `audit_log`." (`docs/PROJECT_BRIEF.md` §6)
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — two new tables, organization settings that later stories depend on, a changed SQL function and two new pages.

---

## 1. Objective

Retail teams need to know, each month, how much the company and each seller should sell. Today the app only has accounts and members. After this story, an owner or manager sets those targets for the current month and for future months, every member can see them, and every change leaves a record of who made it.

Goals are money for a calendar month, so each organization also gets a currency and a time zone. Sales (S3) and the dashboard (S4) will use the same two settings.

## 2. Findings

**Database** (`supabase/migrations/20261224120000_accounts_and_organizations.sql`)

- `organizations` has only `id`, `name` and `created_at` (lines 12-17). There is no currency or time zone.
- `memberships` has `unique (organization_id, id)` (lines 28-29), added in S1 so that a goal's seller can never belong to another organization.
- `private.has_role(org_id, minimum_role)` is true for the given role or above (lines 66-79), so `'manager'` covers owners and managers.
- `create_organization(name, display_name)` (line 125) creates the organization and its owner in one transaction. It must also receive the currency and time zone.
- Members can only read `organizations`. No client can update it.
- `goals` and `audit_log` do not exist. S1 left `audit_log` for this story (S1 spec §1).

**Server** (`src/server/organizations/`)

- `requireOrganization` returns `id`, `name` and `role`, and renders the 404 page for non-members (`service.ts:26-30`). It reads the fields selected in `listMyOrganizations` (`service.ts:15`), so the currency can come from the same query (the time zone cannot, see D22).
- `createOrganizationSchema` validates only the two names (`schema.ts:12-15`).
- `parseForm` turns a Zod failure into field errors for the form (`src/server/form.ts:8-22`).

**Pages**

- `src/app/org/[orgId]/layout.tsx:12-31` has a header but no navigation between pages. The only page is `members`.
- `src/app/onboarding/create-organization-form.tsx:10-29` creates an organization.

**Who else is affected**

- `scripts/generate-seed.ts` inserts organizations with `id, name, created_at` (line 93) and has no goals.
- `supabase/tests/organizations.test.sql` (lines 24, 29, 30) and `tenant_isolation.test.sql` (line 71) call `create_organization` with two arguments.
- `organizations.test.sql:17`, `tenant_isolation.test.sql:16` and `invitations.test.sql:18` insert organizations with only `id` and `name`, which fails once the new columns are required (D19).
- `organization-switcher.tsx:19` always opens Members (D24).
- `README.md:68` says that two operations are SQL functions, which will no longer be true (D14).
- `tests/server/organizations/schema.test.ts` and `tests/server/actions.test.ts` cover the current creation form.
- Invitations do not read the changed data.

**Roles affected**

| Action | Owner | Manager | Seller | Non-member |
| --- | --- | --- | --- | --- |
| See goals | yes | yes | yes, read-only | 404 |
| Open Settings and read the time zone | yes | yes | 404 | 404 |
| Set, change or remove a goal | yes | yes | no | 404 |
| Change currency and time zone | yes | yes | 404 | 404 |
| Read `audit_log` through the API | yes | yes | no | no |

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The seller goals do not have to add up to the company goal. The page shows the difference and never blocks saving. | Goals can be filled in gradually, with slack. | user, 2026-12-26 |
| D2 | Goals can be set, changed or removed only for the current month and future months. Past months are read-only. | A closed month must not change afterwards. | user, 2026-12-26 |
| D3 | Every member sees the company goal and all seller goals. | The brief already opens the dashboard and leaderboard to every role. | user, 2026-12-26 |
| D4 | Only members with the `seller` role can have an individual goal. | Follows the brief: "per-seller goals". | user, 2026-12-26 |
| D5 | Each organization has one currency: USD, BRL or EUR. Amounts are never converted. | The user wants the currency to be a choice. The brief excludes multi-currency, so an organization never mixes currencies. | user, 2026-12-26 |
| D6 | Each organization has one time zone, which decides when its month starts and ends. | Months must turn at local midnight. | user, 2026-12-26 |
| D7 | Owners and managers can change both settings. | The user's choice; managers already set goals. | user, 2026-12-26 |
| D8 | The currency can only change while the organization has no goals. | Otherwise 50,000 dollars would silently become 50,000 reais. | user, 2026-12-26 |
| D9 | A goal can be removed, and the removal is recorded. | Undoes a goal created by mistake. | user, 2026-12-26 |
| D10 | `audit_log` is only recorded in this story, with no page. Owners and managers can read it through the API. | The brief only asks for the record. | user, 2026-12-26 |
| D11 | Currency and time zone are chosen when the organization is created and edited on a Settings page. | Both are needed before the first goal. | user, 2026-12-26 |
| D12 | Removing every goal unlocks the currency again. Goals of past months cannot be removed (D2), so the lock becomes permanent once a month with a goal closes. | A wrong currency noticed at the first goal can still be fixed. Each audit entry stores the currency it was written in. | user, 2026-12-26 |
| D13 | The time zone can change at any time. | A goal belongs to a calendar month, not to an instant, so no goal changes. The effect on sales is left to S3 (R2). | technical proposal |
| D14 | Changes to goals and settings go through SQL functions that also write `audit_log`. Clients get no direct write access to `goals`, `audit_log` or `organizations`. After checking the caller's role, each function locks the organization row before it checks anything else. | The change and its record must succeed or fail together, and no one can skip the record. The lock stops a first goal and a currency change from being saved at the same time. | technical proposal |
| D15 | Creating, changing and removing a goal, and changing the settings, are all recorded. Saving a value that did not change records nothing. | The brief requires edits; a history without the first value or the removal would be incomplete. | technical proposal |
| D16 | `audit_log` is append-only: no client can change or delete entries. | A record that can be edited proves nothing. | technical proposal |
| D17 | Amounts are greater than zero, with up to two decimal places, and at most 9,999,999,999.99. | Zero is the same as no goal; all three currencies use two decimals. | technical proposal |
| D18 | Each goal has its own Save and Remove. If two people change the same goal, the last one wins and both changes are recorded. | One person's save never overwrites the other rows. | technical proposal |
| D19 | Organizations created before this story get USD and UTC, which they can change in Settings. The new columns keep no default. | Existing rows need a value. Without a default, a forgotten value fails instead of silently becoming USD. | technical proposal |
| D20 | The page opens on the organization's current month and can move to any other month. | There is no limit to how far ahead goals can be set, since none was requested. The page address accepts months from 2000 to 2099; anything else opens the current month. | technical proposal |
| D21 | UTC is always offered and accepted as a time zone, and Settings always shows the stored one. | Node.js leaves UTC out of its own list, so a form built only from that list could replace the stored zone without anyone noticing. | technical proposal |
| D22 | Sellers have no access to Settings, on the page or through the API. They get the 404 page and no link to it, and the API refuses to give them the time zone. The currency stays readable, because it is part of every amount they see. | The user's choice. | user, 2026-12-26 |
| D23 | Amounts are typed with a point for decimals and no thousands separator (`50000.00`), and shown in the US English format (`$50,000.00`, `R$50,000.00`, `€50,000.00`). A comma is refused with a message that shows the expected format. | The interface is in English. Refusing commas avoids reading `50,000` as 50. | technical proposal |
| D24 | Switching organizations keeps opening Members, as today. | Not requested; Members is still the landing page. | technical proposal |
| D25 | When creating an organization, the currency starts empty ("Choose a currency") and must be chosen. The time zone starts with the browser's, when it is in the list, and empty otherwise. | The currency locks at the first goal, so nobody should get one without noticing. The browser's time zone is almost always the right one, and it stays visible. | technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** Given an owner or manager, when they save a company goal or a seller goal for the current month or a future one, then the page shows the saved amount in the organization's currency, in the format of D23.
- [ ] **AC2** The database refuses a second goal for the same seller and month, and a second company goal for the same month. Saving again changes the existing goal.
- [ ] **AC3** Creating, changing or removing a goal adds one `audit_log` entry with the author, the month, the seller (if any), the currency, and the old and new amounts. Saving the same amount adds none.
- [ ] **AC4** If writing the `audit_log` entry fails, the goal does not change.
- [ ] **AC5** A goal for a past month, in the organization's time zone, cannot be created, changed or removed, on the page or through the API. The rule has tests at fixed instants on both sides of a month boundary, in a time zone other than UTC.
- [ ] **AC6** A goal cannot be given to an owner, to a manager or to someone from another organization.
- [ ] **AC7** The page shows how far the seller goals are above or below the company goal, and saving works in either case. Without a company goal, it shows only the seller total.
- [ ] **AC8** A seller sees every goal of their organization and has no way to change one, on the page or through the API.
- [ ] **AC9** An amount that is zero, negative, not a number, too large, or has a comma or more than two decimals shows a readable error and changes nothing. The database also refuses invalid amounts sent through the API, and does not round extra decimals.
- [ ] **AC10** Creating an organization requires one of the three currencies and a valid time zone, on the page and through the API. UTC is accepted. The form never picks a currency by itself, and suggests the browser's time zone.
- [ ] **AC11** An owner or manager can change the time zone at any time, and the currency only while there are no goals. Each change is recorded with the old and new values. Saving only one setting never changes the other. A seller gets the 404 page in Settings, and cannot read the time zone or change either setting through the API.
- [ ] **AC12** A member of organization A cannot read or write goals, settings or audit entries of organization B. Signed-out visitors cannot either. Through the API, an organization that does not exist and one the user does not belong to give the same error. The automated isolation test covers both new tables.
- [ ] **AC13** No client can add, change or delete `audit_log` entries directly, and sellers cannot read them. Owners and managers can read those of their own organization through the API.
- [ ] **AC14** The header links to Goals and Members for every role, and to Settings only for owners and managers, and the new pages work on mobile and desktop.
- [ ] **AC15** The seed has goals for both demo organizations, and running the generator twice gives the same file.
- [ ] **AC16** Lint, typecheck, Vitest and pgTAP tests are green, with new tests covering AC2 to AC13 and AC17.
- [ ] **AC17** The goals page opens on the current month of the organization's time zone, and the user can move to the previous and next months, including past ones.

## 5. Tasks

- [x] New migration — settings on `organizations`; `goals` and `audit_log` with constraints, RLS and grants; functions to set and remove a goal and to change settings; new `create_organization`, with the two-argument version dropped so that it cannot be called. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1-AC6, AC8, AC10-AC13)
- [x] `src/server/goals/` — schema, service and actions (AC1, AC5-AC9)
- [x] `src/server/organizations/` — settings in creation, reading and editing (AC10, AC11)
- [x] `src/app/org/[orgId]/goals/` — goals page with month navigation (AC1, AC5, AC7-AC9, AC14, AC17)
- [x] `src/app/org/[orgId]/settings/` — settings page (AC11, AC14)
- [x] `src/app/onboarding/` — currency and time zone fields (AC10)
- [x] `src/app/org/[orgId]/layout.tsx` — navigation (AC14)
- [x] `scripts/generate-seed.ts`, `supabase/seed.sql` and `src/types/database.ts` (AC15)
- [x] pgTAP: new goals and settings tests; both new tables in the isolation test; existing `create_organization` calls and organization inserts in all three files (AC2-AC6, AC8, AC10-AC13)
- [x] Vitest: schemas, month and money helpers, and action validation (AC5, AC7, AC9, AC10)
- [x] Documentation — README features and the architecture decision about SQL functions; data model, story and out-of-scope notes in `docs/PROJECT_BRIEF.md` (settings, one currency per organization)
- [x] Manual test (spec §5)

**File List:**

New:

- `supabase/migrations/20261226120000_goals_and_settings.sql`
- `supabase/tests/goals.test.sql`, `supabase/tests/settings.test.sql`
- `src/lib/money.ts`, `src/lib/month.ts`
- `src/server/goals/schema.ts`, `src/server/goals/summary.ts`, `src/server/goals/service.ts`, `src/server/goals/actions.ts`
- `src/server/organizations/time-zones.ts`
- `src/app/org/[orgId]/goals/page.tsx`, `src/app/org/[orgId]/goals/goal-form.tsx`
- `src/app/org/[orgId]/settings/page.tsx`, `src/app/org/[orgId]/settings/settings-forms.tsx`
- `src/app/org/[orgId]/organization-nav.tsx`
- `tests/lib/money.test.ts`, `tests/lib/month.test.ts`
- `tests/server/goals/schema.test.ts`, `tests/server/goals/summary.test.ts`, `tests/server/goals/service.test.ts`
- `tests/server/organizations/service.test.ts`

Changed:

- `src/server/organizations/schema.ts`, `src/server/organizations/service.ts`, `src/server/organizations/actions.ts`
- `src/app/org/[orgId]/layout.tsx`
- `src/app/onboarding/page.tsx`, `src/app/onboarding/create-organization-form.tsx`
- `src/components/form.tsx`
- `scripts/generate-seed.ts`
- `supabase/seed.sql`, `src/types/database.ts` (generated)
- `supabase/tests/organizations.test.sql`, `supabase/tests/invitations.test.sql`, `supabase/tests/tenant_isolation.test.sql`
- `tests/server/organizations/schema.test.ts`, `tests/server/actions.test.ts`
- `README.md`, `docs/PROJECT_BRIEF.md`
- `docs/specs/s2-goals/story-s2-goals.md` (tasks and this list)

Outside git: none.

## 6. Out of scope

- Sales and progress towards a goal (S3 and S4).
- A page that shows the change history (D10).
- Converting amounts, or more than one currency in an organization (D5).
- Copying goals from one month to another, or importing them.
- Goals per store or per team.
- Changing the organization's name, changing roles and removing members.
- Changing the page users land on after sign-in. It stays Members until the dashboard exists.

## 6.1 Dependencies and risks

- Depends on S1, which is merged. S3 and S4 depend on the two settings and on `goals`.
- **R1** `create_organization` changes its parameters, so the old app fails against the new database and vice versa. → Nothing is deployed yet; both ship together.
- **R2** Changing the time zone near a month boundary can reopen or close a month for editing. Once sales exist, it would also move sales made near midnight into another month, even a closed one. → Rare and recorded in `audit_log`; S3 must decide the rule for sales.
- **R3** Node.js and Postgres carry their own time zone lists, which can differ. → The database has the final word, the app shows a readable error, and D21 covers UTC.
- **R4** Seeded goals belong to fixed months, because the seed must be identical on every run, so they become past months over time. → The spec defines which months to seed; S4 will need its own answer for a dashboard demo that is always current.

## 7. Analysis resolution

**Round 1** (rev. 1 → rev. 2)

- **C1** → answered by the user on 2026-12-26: removing every goal unlocks the currency. D12 updated, with its limit for past months.
- **C2** → fixed: D21, AC10, AC11 and R3.
- **C3** → fixed: D13 and R2.
- **C4** → fixed: D14 locks the organization row first.
- **C5** → fixed: AC5 (fixed instants), AC9 (database refuses, no rounding) and AC12 (signed-out visitors, same error).
- **C6** → fixed: §2, D19 (no default), D24 (switcher) and the migration, test and documentation tasks.
- **C7** → fixed: D22 and D23, AC9 and AC11.

**Round 2** (GO, rev. 2 → rev. 3)

- **C8** → fixed: D25 and AC10.
- **C9** → fixed: AC1 (format), AC13 (owners and managers can read) and AC17 (opening month and navigation). D20 also states the range of months the address accepts.

**User review** (rev. 4 → rev. 5)

- The user approved the story and decided that sellers have no access to Settings, on the page or through the API. D22, the roles table, AC11 and AC14 changed. This replaces the answer given to C7 in round 1.
