# Story — Notice of blocked attempts and audit page (S5b)

> **Status:** Implemented (2026-12-28), pending the user's test and the merge. [Spec](spec-s5b-audit.md) approved in round 2, score 4.6.
> **Branch:** `feat/s5b-audit` (published by the user, from `main` at `40bf581`)
> **Original request:** "fiz o merge, pode iniciar-demanda S5b na branch nova". Decided by the user while planning S5a: "se alguem tentar deve bloquear a avisar q teve a tentativa" and "notificacao pop-up para owoner e manager, que leva para auditoria, assim idependente de onde eles estiverem, ele vao receber o aviso, podendo ver oque ouve e depois revogar o link".
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — a notice in real time on every page, with a state for each person, and a page that has to explain every kind of entry already recorded.

---

## 1. Objective

TV mode (S5a) refuses and records attempts to get amounts that are turned off, but nobody is told. And everything that the app records since S2 can only be read in the database.

With this story, owners and managers are told about an attempt on whatever page they are. The notice opens a new audit page, where they see what happened and can turn the TV link off. The same page answers who changed what in goals, sales, permissions and settings.

## 2. Findings

**What is recorded**
- `audit_log` has the organization, the author, the action, the entity, a payload and the time (`supabase/migrations/20261226120000_goals_and_settings.sql:34-46`), with an index by organization and time. Only functions write to it. Owners and managers read it, sellers do not (`:380-382`).
- 18 actions exist: `goal.created`, `goal.updated`, `goal.removed`; `sale.recorded`, `sale.canceled`; `return.recorded`, `return.canceled`; `permissions.changed`; `organization.currency_changed`, `organization.time_zone_changed`, `organization.work_week_changed`; `calendar_date.added`, `calendar_date.removed`; `token.created`, `token.revoked`; `tv.settings_changed`, `tv.link_created`, `tv.link_ended`; and also `tv.amounts_refused`, the attempts.
- Payloads have ids of sellers and tokens, and not names (for example `20261227120000_sales_and_permissions.sql:239-245`).
- The author is null for a sale of the webhook, whose payload has the `token_id`, and for an attempt with the link. If someone signed in calls the database directly with the link, the attempt has that person as the author, who may not belong to the organization.
- An attempt has an empty payload, and is recorded at most once a minute (`20261231120000_tv_mode.sql:340-351`).
- Creating an organization, inviting people and joining are not recorded.
- No function removes a member or changes a role, so every author and seller has a name today, except the outsider above.
- Members can read every column of the entries that they may see, `actor_id` included (`20261226120000_goals_and_settings.sql:346`).
- The seed writes no entries, so the audit page of the demo starts empty. Tests count on that.

**Realtime**
- Each organization has a random channel with empty messages, and the TV of the link listens to it. An attempt announces nothing (`20261231120000_tv_mode.sql:371-402`, S5a spec §3.1).
- `src/app/tv/use-tv-data.ts` has the browser connection: it asks the server again after an announcement, when the connection returns, when the tab becomes visible, and every minute.

**Pages**
- `src/app/org/[orgId]/layout.tsx` is around every page of an organization, and does not run again when someone goes from one page to another. TV mode for members is outside of it (`src/app/tv/[orgId]/page.tsx`).
- Lists of 50 rows with "Newer" and "Older" exist in Sales, and `MonthNav` changes the month (`src/app/org/[orgId]/sales/page.tsx`).
- Managers cannot read the time zone or the tokens straight from their tables. `get_time_zone` gives the first one. The label of a token is in the entry `token.created`, which managers can already read.
- Turning the link off exists in Settings (`end_tv_link`, `src/app/org/[orgId]/settings/tv-forms.tsx`).

**Project rules that apply:** rules in `src/server/`; Zod at every server entry; RLS and `organization_id` on tenant tables; hidden or forbidden data blocked on the page and in the database.

**Roles affected:** owners and managers get the notice and the page. Sellers, non-members and the TV of the link get neither.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | When an attempt is recorded, owners and managers of that organization get a notice in the corner of the page, at once if they are using the app, or when they next open it. It stays until the person opens the audit from it or dismisses it. It does not take the focus or cover a form. | "notificacao pop-up para owoner e manager […] idependente de onde eles estiverem". The user chose the corner. | user, 2026-12-28 |
| D2 | It appears on every page of the app for a signed-in person: the pages of an organization, the ones that create an organization and accept an invitation, and TV mode with one's own account. Never on the TV of the link, nor on the pages to sign in and sign up. | The user's choice, also for TV mode with one's own account. | user, 2026-12-28 (list of pages: technical proposal) |
| D3 | What counts is the role in the organization of the attempt, and not in the one that is open. Someone who manages B and sells in A is told about B on the pages of A, and never about A. The notice says the name of the organization, and there is one for each. | "independente de onde". | technical proposal |
| D4 | Each person dismisses their own notice, for all their devices. It covers the attempts shown until then: one recorded later brings it back. | One manager who dismisses it must not hide it from the owner. | user, 2026-12-28 (devices, and later attempts: technical proposal) |
| D5 | Several attempts are one notice, with the time of the last one and how many were recorded. As at most one a minute is recorded (S5a), the text says "recorded", and does not present the number as exact. It only counts attempts after the person became a member. | An insistent person must not fill the screen. | technical proposal |
| D6 | The notice has two actions: "See the audit", which opens the page of that organization with the subject TV and all months, and dismisses the notice, and "Dismiss". | "que leva para auditoria". With all months, nothing that is dismissed stays out of the list. | user, 2026-12-28 (all months: technical proposal) |
| D7 | The notice works by itself if Realtime fails: the page also asks every minute. A failure to announce never changes the record of the attempt. | Same rule as TV mode. | S5a D18, D19 |
| D8 | The announcement goes to a separate random channel, which only owners and managers receive. The message is empty. | The TV, and whoever has the link, do not have to know that the attempt was noticed. Pages of managers do not have to react to every sale. | technical proposal |
| D9 | The audit page is a new item of the menu, "Audit", for owners and managers. Sellers get a 404 page, and the database refuses them too. | They are the ones who can read the log today. | user, 2026-12-28 |
| D10 | It lists the full history that is already recorded, the newest first, 50 per page. Each entry says when (day and time, in the time zone of the organization), who, and what happened, in a sentence with names, amounts, and the values before and after. | "podendo ver o que houve". | user, 2026-12-28 (page size: technical proposal) |
| D11 | Three filters, which can be combined and stay in the address: subject, month and person. The subjects are Sales (with returns), Goals, Permissions, Settings (currency, time zone, working days and dates), Integrations (tokens) and TV. The month can also be "All months". It opens with the current month, all subjects and everyone. | The user's choice. "All months" is needed by D6. | user, 2026-12-28 (all months: technical proposal) |
| D12 | "Person" is who did it ("Done by"), and not the seller that the entry is about. It has every member of the organization, and also "Webhook" and "TV link", for what no person did. A sale of the webhook shows the label of the token. An attempt by someone signed in shows their name if they are a member, and "Someone outside the organization" if not; that one is found under "TV link". | Entries without an author must be found too, and the log must not reveal who other users are. | user, 2026-12-28 (webhook, TV and outsiders: technical proposal) |
| D13 | With the subject TV, the page shows whether there is a link, and the button that turns it off, with the same confirmation as Settings. Creating a new one stays in Settings, with a link to it. | "e depois revogar o link". | user, 2026-12-28 (where it appears: technical proposal) |
| D14 | The log cannot be changed or deleted on the page or through the API, by anyone. Nothing disappears from it: an action that the page does not know appears with its technical name when no subject is chosen, and a person who is not found appears as "Unknown person". | An audit with gaps is not an audit. | technical proposal |
| D15 | An attempt does not say where it came from. No address or device is stored. | The database does not know it, and storing it would be personal data. | technical proposal |
| D16 | Attempts recorded before this story also count for the notice. | They were never told. | technical proposal |
| D17 | The id of the author stops being readable through the API. The database gives the name, already with the rule of D12. | The user's rule: what is hidden on the page is blocked in the database too. | user, 2026-12-28 (how: technical proposal) |

## 4. Acceptance criteria

- [ ] **AC1** Given an owner and a manager on any page of D2, when an attempt to get the hidden amounts is recorded, then both see the notice in up to 5 seconds, without reloading, or in up to 65 without Realtime.
- [ ] **AC2** Given attempts while they were away, also from before this story, when they open the app, then the notice is there, with how many were recorded and the time of the last one. Attempts from before the person became a member do not count.
- [ ] **AC3** Given the notice, when a person dismisses it, then it leaves on that page, stays away after reloading and on another device, and stays for the others. The next recorded attempt brings it back.
- [ ] **AC4** Given an attempt recorded between the moment when the notice was shown and its dismissal, then the notice comes back for that one.
- [ ] **AC5** Given a notice with attempts in two different months, when the person chooses "See the audit", then the page lists all of them, the notice is dismissed, and the TV link can be turned off right there. The TVs then lose their numbers, and the page shows that there is no link, the new entry, and the way to Settings.
- [ ] **AC6** Given a member in TV mode, then someone who manages an organization with attempts sees the notice there. The TV of the link never does, nor a person who only sells, and neither the page nor the data that they get mentions it.
- [ ] **AC7** Given a person who manages B and sells in A, when there are attempts in both, then on the pages of A they get the notice of B, with its name, which opens the audit of B, and none about A.
- [ ] **AC8** Given a seller or a non-member, then the audit page is a 404, the menu does not have it, and a direct call to the database gives no entries, no attempts and no channel.
- [ ] **AC9** Given one entry of each of the 18 actions and of the attempts, then the page explains each one with names, formatted amounts, and the values before and after, without internal ids. The number that a webhook sale has in the other system is shown. An unknown action or person appears as in D14.
- [ ] **AC10** Given the filters, alone or combined, then the list has exactly the matching entries, the address keeps the choice, and invalid values in the address fall back to the defaults. Months start and end in the time zone of the organization.
- [ ] **AC11** Given more than 50 entries, then "Older" goes through all of them once, also when several have the same time or new ones are recorded meanwhile.
- [ ] **AC12** Entries of organization A never appear to a member of B, nor its notice. A manager who asks the database directly does not get the id of an author, and nobody can change or delete an entry (automated tests).
- [ ] **AC13** Given a failure of the announcement, then the attempt is still refused and recorded.
- [ ] **AC14** The notice is announced to screen readers without moving the focus, can be used with the keyboard, and does not hide the actions of the page at 375 px. The audit page has no sideways scrolling at 375 px.
- [ ] **AC15** Lint, typecheck and tests are green, with new tests for the notice, its dismissal, the filters, the sentences and the isolation. TV mode and Settings keep working as before.

## 5. Tasks

- [x] Migration: the state of the notice for each person, its channel and announcement, the reading of the audit with its filters, and the grant without the author (D17) — with the rollback SQL in the spec; applied locally by the agent, remotely by the user
- [x] `src/server/audit/` — list, filters, and the sentence of each action
- [x] `src/server/notices/` — attempts not seen, and dismissing them
- [x] Audit page, menu item, and turning the link off
- [x] Notice on the pages of the organization and in TV mode for members
- [x] Generated types (`npm run db:types`)
- [x] Tests (Vitest and pgTAP), and the existing pgTAP tests that read the author as a member, which keep checking it another way
- [x] Documentation — README, `docs/PROJECT_BRIEF.md` (S5b, data model, roles), `docs/specs/README.md`
- [ ] Manual test (spec §5)

**File List:**

New:

- `supabase/migrations/20270101120000_audit.sql`
- `src/lib/live.ts`, `notices.ts`, `tv-orders.ts`, `weekdays.ts`
- `src/server/notices/schema.ts`, `service.ts`
- `src/server/audit/schema.ts`, `view.ts`, `service.ts`
- `src/app/notices/route.ts`, `src/app/org/[orgId]/audit/page.tsx`
- `src/components/attempt-notices.tsx`, `attempt-notices-client.tsx`, `end-tv-link-form.tsx`
- `supabase/tests/audit.test.sql`
- `tests/lib/notices.test.ts`, `tests/server/notices/service.test.ts`, `route.test.ts`
- `tests/server/audit/schema.test.ts`, `service.test.ts`, `view.test.ts`

Changed:

- `src/types/database.ts` (generated)
- `src/app/tv/use-tv-data.ts`, `controls.tsx`, `[orgId]/page.tsx`
- `src/app/org/[orgId]/layout.tsx`, `organization-nav.tsx`, `settings/tv-forms.tsx`, `settings/calendar-forms.tsx`
- `src/app/onboarding/page.tsx`, `src/app/invite/[token]/page.tsx`, `src/app/globals.css`
- `src/components/month-nav.tsx`
- `src/server/supabase/session.ts`, `src/server/tv/actions.ts`
- `supabase/tests/calendar.test.sql`, `goals.test.sql`, `permissions.test.sql`, `sales.test.sql`, `settings.test.sql`, `tenant_isolation.test.sql`, `tv.test.sql`, `webhook.test.sql`
- `tests/server/tv/actions.test.ts`, `session.test.ts`
- `README.md`, `docs/PROJECT_BRIEF.md`
- `docs/specs/README.md` (status, by the coordinator), `docs/specs/s5b-audit/story-s5b-audit.md` (status by the coordinator, tasks and this list)

## 6. Out of scope

- Recording what is not recorded today: creating organizations, invitations, new members, signing in, and reading data.
- Notices about anything else, a list of old notices, email and push notifications.
- Searching by text, exporting, and deleting old entries.
- Demo entries in the seed.
- The visual identity.

## 6.1 Dependencies and risks

- Depends on S5a, merged on 2026-12-28.
- **R1** Managers see in the audit the labels of the webhook tokens, although only owners have the page Integrations. → They can already read these entries, which have no token or hash.
- **R2** Each open page of an owner or manager holds a Realtime connection, and the free tier has a limit. → Only for them, and the notice still works every minute without it.
- **R3** The audit page of the demo starts empty. → Any action in the demo fills it.
- **R4** The history has no invitations or new members, so "full" means everything that is recorded. → The page says that it does not record invitations and new members (manual test); recording more can be another story.
- **R5** Names are the current ones. If a member changes their name, old entries follow. → There is no way to change a name today.

## 7. Analysis resolution

**Round 1 (rev. 1, NO-GO 8/10) → rev. 2**
- **C1** Fixed: the notice opens the audit with all months (D6, D11, AC5).
- **C2** Fixed: the id of the author is no longer readable, and the database gives the name (D17, AC12).
- **C3** Fixed: "recorded" in D4, D5, AC1 and AC3, with the limit of one a minute.
- **C4** Fixed: the role in the organization of the attempt decides, and the page that creates an organization is included (D2, D3, AC6, AC7).
- **C5** Fixed: AC2 (D5, D16), AC5 (D13), AC12 (D14), and R4 in the manual test.
- **C6** Fixed: §2 and D14.
- **C7** Fixed: D12 and D14.
- **C8** AC9 shows the number of the other system, and AC11 covers a log that grows. The precision of the time and the refresh of the page go to the spec.

**Round 2 (rev. 2, GO 9/10) → rev. 3**
- **C9** Fixed: R4 says what the page tells.
- **C10** Fixed: §5 has the grant and the existing tests.
- **C11** Fixed: the page of an invitation has the notice (D2).
