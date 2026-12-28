# Story — TV mode (S5a)

> **Status:** Implemented (2026-12-28), pending the user's test and the merge. Validation: approved in round 2. The agent ran the manual test in Chrome. Rev. 4. Story analysis: GO in round 3, 9/10; rev. 4 applies its three LOW findings. [Spec](spec-s5a-tv-mode.md) approved in round 3, score 4.6
> **Branch:** `feat/s5-tv-mode` (created by the agent at the user's request, from `main` at `c00b2ff`)
> **Original request:** "pode recriar e iniciar a s5, a identidade visual é o designer q vou rever, ele so vem depois do produto pronto funcional, ai venho com os retoques, vc pode criar a nova branch qnd for iniciar a s5". Brief, `docs/PROJECT_BRIEF.md` §6: "**S5 — TV mode** (after MVP) - Full-screen leaderboard that updates in real time (Supabase Realtime) and highlights when a seller hits the goal."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — a second kind of access without a signed-in user, the first browser connection to Supabase, and settings that decide what leaves the server.

---

## 1. Objective

The sales room has a TV, and today nobody can leave the results on it: the dashboard needs an account, does not update by itself and was made to be read up close.

TV mode is a full-screen page with the ranking and the progress of the company. It updates by itself when something changes and celebrates the goals that are reached. The TV opens it with a secret link, without anyone's account. Members can open it too, so the owner can follow the sales room from their own office.

The user split S5 in two. **S5a** (this story) has TV mode, its settings and its link, and blocks and records attempts to get amounts that are turned off. **S5b** comes right after: a pop-up that tells owners and managers about an attempt on whatever page they are, and the audit page that it opens, with the full history and the button to turn the link off.

## 2. Findings

**Database**
- `public.dashboard(organization_id, month)` returns the parts of the dashboard, and each one is null without its permission (`supabase/migrations/20261230120000_working_days.sql:307-483`). It needs a signed-in member, because `private.can` reads `auth.uid()` (`20261227120000_sales_and_permissions.sql:70-91`).
- The ranking has totals and monthly goals, but not the net before today, which the daily goal needs (`20261230120000_working_days.sql:451-458`). The value already exists in `seller_totals` (`:377`). The calendar is not sent to someone who only sees the ranking (`:402`).
- Only one function is open to signed-out callers, `record_webhook_sale`. It checks the hash of a token before anything else (`20261228120000_sales_webhook.sql:168-190`). The app has no admin key, and the README presents that as a decision (`README.md:119`).
- Sales, returns, goals, the calendar and permissions are written only by SQL functions, also when a sale comes from the webhook. A trigger on the tables sees every change.
- Every sale updates `sale_count` in `organizations` (`20261227120000_sales_and_permissions.sql:230-233`), so an announcement on that table must look only at the columns that matter.
- `audit_log` requires an author, or a `token_id` in the payload (`20261228120000_sales_webhook.sql:51-53`). An attempt from the TV has neither.
- A test allows a single function to signed-out callers (`README.md:121`). It has to accept the second one. `public.dashboard` and its tests do not change (D26).
- `realtime.send` exists in the local database, and the owner of the migrations can call it. Tested on 2026-12-28 with a signed-out client: a message sent in a transaction arrived 149 ms after it, a rolled back transaction sent nothing, and a client did not get the message of another topic. The function turns its own errors into warnings.

**Server**
- `describeToday` already calculates the daily goal and its status from a net before today, a goal and the calendar (`src/server/dashboard/view.ts`). Its status is about the monthly goal: on a day off, its daily goal is the one of the next working days, and when the month is reached today it has none. TV mode needs its own rule for the goal of today (D16).
- `rankSellers` orders by net, percentage of the goal or number of sales, and returns no id (`src/server/dashboard/view.ts`). Names can repeat.
- Tokens are created in `src/server/token.ts` and only their hash is stored. A new webhook token is shown once, in a `CopyField` (`src/app/org/[orgId]/integrations/token-forms.tsx:26-36`).
- `src/proxy.ts` sends signed-out visitors to the sign-in page, except on the paths of `PUBLIC_PATHS`, compared by exact match (`src/server/supabase/session.ts:7,35`).

**Pages**
- Every page below `/org/[orgId]` gets the header and the menu of its layout (`src/app/org/[orgId]/layout.tsx`), so a full-screen page has to live outside of it.
- Settings is open to owners and managers only (`requireManager`, `src/server/organizations/service.ts:54`). Sellers get a 404 page.
- The browser has no Supabase client today. `realtime-js` comes with `@supabase/supabase-js`, so no new dependency is needed.

**Project rules that apply:** rules in `src/server/`; Zod at every server entry; RLS and `organization_id` on tenant tables; writes to settings through SQL functions that also write to `audit_log`; no secrets in the repo.

**Roles affected:** owners and managers configure the TV and its link, and open TV mode with everything. Sellers open it with the parts they have permission for. The TV of the link only reads what the settings allow. A non-member without the link sees nothing.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | There are two ways in, each with its own address. **With the secret link**, the TV opens without an account and only reads. **Signed in**, a member opens TV mode of an organization with their own permissions. Neither falls back to the other: in a browser that has both, the address decides. | The TV does not hold anyone's account, and the owner can follow it from another room. One address with two meanings would leave numbers on the screen after signing out, or record false attempts. | user, 2026-12-28 (separate addresses: technical proposal) |
| D2 | TV mode shows the ranking and the progress of the company: the month against its goal, and today against the goal of the day. It always shows the current month. No charts. | The user's choice. | user, 2026-12-28 (current month: technical proposal) |
| D3 | For the TV of the link, Settings decides everything about the data: whether the ranking appears, whether the company appears, whether amounts of money appear, and the order of the ranking. At least one of the two parts must be on. The TV has no control over any of it. | "toda configuração com relação a que dados será exibido fica na configuração, e o modo tv pelo link n tem acesso a ela". | user, 2026-12-28 (order and minimum of one part: technical proposal) |
| D4 | Until someone changes them, the settings show both parts, without amounts, ordered by percentage of the goal. | Customers may see the TV, so money only appears after a choice. The order matches the number that is visible. | technical proposal |
| D5 | Owners and managers change these settings and manage the link. | Both already use Settings, and a manager usually takes care of the room. | user, 2026-12-28 |
| D6 | Each organization has at most one link, for all its TVs. It has no expiry. Creating a new one ends the previous one, and it can also be turned off. Both ask for confirmation when a link exists. | The user's choice of a single link. A TV should not go dark on a date nobody remembers. | user, 2026-12-28 (no expiry, replacement: technical proposal) |
| D7 | The link is shown only once, when it is created, and only its hash is stored. Settings shows whether there is a link and since when. | Same as webhook tokens. | technical proposal |
| D8 | Opening the link stores its token in a cookie that page scripts cannot read, and goes to an address without the secret. The TV can be turned off and on and still works; the cookie is renewed while the TV is in use, because browsers limit its life. It does not change the session of someone signed in on the same browser. | The address bar of a TV is visible to everyone in the room. | technical proposal |
| D9 | When the link ends, the TV leaves the numbers right away and says that the link does not work anymore. An unknown link shows the same message. The same rule applies to a signed-in page: when the person signs out or loses a permission, the part, or all the numbers, leaves the screen at the next answer. A refusal is never treated as a lost connection (D20). | Access that ended must end on a screen that is already open. | technical proposal |
| D10 | Signed in, TV mode needs the permission for the ranking or for the company progress, and shows only those parts. The settings of D3 do not apply. The person can choose the order and show or hide the amounts, on the page itself; the choice stays in the address. Amounts start hidden and the order starts with percentage of the goal. | "a pessoa logada tbm pode acessar esse modo, vendo aquilo que ela tem permissao". Someone may project it in a room with customers. | user, 2026-12-28 (starting values: technical proposal) |
| D11 | What Settings turns off is blocked in both places, for amounts and for each part. The page does not get it, and the database itself does not give it to the link, whoever calls it. Without amounts, there are only names, a key for each seller (because names can repeat), positions, counts, percentages rounded down to two decimals, whether each goal was reached, and the day of the numbers. A seller without a goal appears as "No goal". For a member, who has permission for the amounts, hiding is a choice of display, and the page still does not receive them. | "o bloqueio deve ser sempre em ambos os lugares, n so na tela, na validacao do banco tbm deve ter o bloqueio". An exact fraction could reveal the amounts. | user, 2026-12-28 (rounding: technical proposal) |
| D12 | Four goals are celebrated: of the month and of the day, for each seller and for the company. A goal is only celebrated when its part is visible. | The user's choice of month and day, together with the parts of D2. | user, 2026-12-28 |
| D13 | A celebration is a large message with the name and the goal, for 8 seconds. Several wait in line. When one change reaches the goals of the month and of the day of the same seller or company, only the month is celebrated. There is no sound. | Browsers block sound without a click, and two messages in a row for one sale would be noise. | technical proposal |
| D14 | A celebration happens when an open page sees a goal go from not reached to reached. Opening the page never celebrates what was already reached, and neither does the first answer of a new day or month. The same goal is celebrated once per page and period, even if a cancellation undoes it and another sale reaches it again. | A TV that restarts must not repeat the whole month. | technical proposal |
| D15 | The ranking also marks who reached the goal of the month, and who reached the goal of today, for as long as it is true. | Someone who looks later still sees it. | user, 2026-12-28 |
| D16 | The goal of today of a seller uses the rules of S4b: what is left of their monthly goal before today, divided by the working days left, today included. It exists only on a working day, with a monthly goal that was not reached before today. It is reached when the net of today is at least that value, so reaching the month today also reaches the day. When returns reopen a goal that had been reached before today, there is no goal for today. The company follows the same rule. TV mode shows the goal of today of each seller to whoever sees the ranking, and with it how much each one sold today. | The user chose this knowing that the daily goal of each seller becomes visible to all. | user, 2026-12-28; S4b (reopened month, and reaching both: technical proposal) |
| D17 | The database announces that something changed, without saying what, on a random channel of each organization. The page then asks the server for the numbers again. These changes are announced: sales, returns, monthly goals, working days and dates, the time zone, members, seller permissions, and the settings and link of the TV. A change of many rows announces once. The channel changes when the link does, the last announcement goes to the old one, and signed-in pages move to the new one with their next answer. A page asks the server at most once every 2 seconds, however many announcements arrive. | Permissions and settings stay in one place, and someone who listens to the channel learns no number. | technical proposal |
| D18 | The page also asks again every 60 seconds. | Covers a lost connection and the turn of the day or month, which no write announces. | technical proposal |
| D19 | An announcement that fails never stops a sale or any other write. | The TV is less important than the record. | technical proposal |
| D20 | When the server cannot be reached or fails, the last numbers stay on the screen with a "Reconnecting" notice, until it answers again. | Better than an error page that needs a click. | technical proposal |
| D21 | Eight sellers fit on a screen. With more, the pages alternate every 15 seconds, with the number of the page visible. | Nobody scrolls a TV. | technical proposal |
| D22 | A button opens the full screen of the browser, in both ways in. The page also asks the browser to keep the screen on, where it can. | Browsers only allow full screen after a click. It does not change what is shown. | technical proposal |
| D23 | The visual identity is not part of this story. TV mode uses the current colors and components. | The user reviews the design after the product works. | user, 2026-12-28 |
| D24 | An attempt is an explicit request for amounts with a valid link while they are turned off: through the address of the TV, or by calling the database directly. There is no way to ask for a part that is turned off. The request is refused, and recorded in `audit_log` without the link, at most once a minute. Telling owners and managers is S5b. | "se alguem tentar deve bloquear a avisar q teve a tentativa", and the split chosen afterwards. The limit keeps someone from filling the log. | user, 2026-12-28 (what counts and the limit: technical proposal) |
| D25 | Existing and new organizations start with the settings of D4 and no link. | Same way as the working days of S4b. | technical proposal |
| D26 | The numbers of TV mode are calculated in the database, for both ways in and with or without amounts: the goal of today, what was reached, percentages, positions and working days left. It is an exception to "business rules in `src/server/`". The dashboard does not change and keeps its rules in TypeScript. Which celebrations to show is still decided in the app. | Only the database can refuse amounts to a direct call and still say how far each goal is. One calculation for every TV means that all of them agree. | technical proposal, from the user's decision in D11 |

## 4. Acceptance criteria

- [x] **AC1** Given an owner or a manager in Settings, when they create the TV link, then it is shown once, and only its hash is stored. Creating another one or turning it off asks for confirmation. A seller cannot see these settings, create or end a link, neither on the page nor by calling the database.
- [x] **AC2** Given the link, when it is opened in a browser without a session, then TV mode appears at an address without the secret, and still appears after the browser is closed and that address is opened again. Each use renews the life of the cookie. In a browser where someone is signed in, opening the link does not end their session, and each address keeps its own view.
- [x] **AC3** Given the TV of a link, then it shows exactly the parts, the order and the amounts chosen in Settings, with no control to change them. A part that is turned off is also missing from the answer of the database to a direct call with the link. Settings refuses to turn both parts off. An organization that never changed them has both parts, no amounts, and the order by percentage of the goal.
- [x] **AC4** Given amounts turned off, then the page of the TV, the data sent to it, and the answer of the database to a direct call with the link contain no amount of money, nor values from which one can be calculated. A member with amounts hidden gets none in the page.
- [x] **AC5** Given a link that was turned off or replaced, then an open TV loses its numbers in up to 5 seconds, or 65 without Realtime, and opening that link shows that it does not work.
- [x] **AC6** Given a signed-in member with permission for the ranking or the company progress, when they open TV mode from the dashboard, then they see only the parts they have permission for, and can change the order and show the amounts; reloading keeps the choice. Without both permissions they get a 404 page, and so does a non-member. On an open page, a part whose permission was removed leaves in up to 5 seconds, and all numbers leave in up to 65 seconds after signing out.
- [x] **AC7** Given an open TV mode, when any of the changes of D17 happens, by hand or by the webhook, then the page shows it in up to 5 seconds, without anyone touching it. This still works on a signed-in page after the link changes.
- [x] **AC8** Given an open TV mode, when a sale makes a seller or the company reach the goal of the month or of the day, then the celebration appears for 8 seconds and the seller stays marked. Two sellers at once appear one after the other; the month and the day of the same seller appear once, as the month. Reloading, a new day, and reaching again a goal that was undone do not celebrate.
- [x] **AC9** The goals of today, percentages and positions match the rules of S4a and S4b, checked in tests with fixed numbers and against the seed data. The cases include a day off, no goal, the month reached before today, reached today, and reopened, and give the same result with and without amounts. With the seed, net, percentages and positions are always equal to the ones of the dashboard, and the goal of today is equal on a working day with the goal of the month still open.
- [x] **AC10** Nothing on the channel has names, amounts or ids of the organization. Changes in organization A do not reach the TVs of organization B, and a link of A never reads data of B (automated tests).
- [x] **AC11** Given a failure to announce a change, then the sale is recorded anyway.
- [x] **AC12** Every change to the settings of the TV, every link created or turned off, and every recorded attempt is in `audit_log`, without the link or its hash.
- [x] **AC13** Given the server out of reach, then the last numbers stay with a notice, and the page recovers by itself.
- [x] **AC14** With 8 sellers or fewer, everything fits a 1920×1080 and a 1280×720 screen without scrolling, and a button opens the full screen. With more, the pages alternate; this is checked with temporary local sellers, removed after the test, because the seed has up to 5. On a phone (375 px) the page can be read without horizontal scrolling.
- [x] **AC15** Celebrations are announced to screen readers and have no movement when the system asks for reduced motion.
- [x] **AC17** Given amounts turned off, when someone asks for them with the link, through the address or directly to the database, then the request is refused and recorded, except in the cases of R2. Repeating it within a minute adds nothing. Normal use of the TV never records an attempt, also when the settings change while it is open.
- [x] **AC16** Lint, typecheck and tests are green, with new tests covering the rules, the settings, the link, the isolation and the announcements. The dashboard page keeps its numbers.

## 5. Tasks

- [x] Migration: settings and link of the TV, the numbers of TV mode for both ways in (D26), the record of attempts, and the announcements — with the rollback SQL in the spec; applied locally by the agent, remotely by the user
- [x] `src/server/tv/` — settings, link, reading the numbers for both ways in, and the rules of which goals to celebrate
- [x] TV pages outside `/org/[orgId]`, and the paths open to signed-out visitors
- [x] Settings — card "TV mode"; dashboard — link to TV mode
- [x] Notes of the permissions that now show more (`src/lib/permissions.ts`)
- [x] The same fixed cases for the numbers of TV mode (pgTAP) and of the dashboard (Vitest), and the list of functions open to signed-out callers
- [x] Generated types (`npm run db:types`)
- [x] Tests (Vitest and pgTAP)
- [x] Documentation — README (features, the second function open to signed-out callers, the exception of D26, how updates work), `docs/PROJECT_BRIEF.md` (S5, data model, roles), `docs/specs/README.md`
- [x] Manual test (spec §5)

**File List:**

New:

- `supabase/migrations/20261231120000_tv_mode.sql`
- `src/server/tv/schema.ts`, `service.ts`, `actions.ts`, `cookie.ts`
- `src/server/supabase/public.ts`
- `src/app/tv/page.tsx`, `data/route.ts`, `open/[token]/route.ts`, `[orgId]/page.tsx`, `[orgId]/data/route.ts`
- `src/app/tv/tv-screen.tsx`, `use-tv-data.ts`, `ranking.tsx`, `company.tsx`, `celebration.tsx`, `controls.tsx`
- `src/app/org/[orgId]/settings/tv-forms.tsx`
- `src/lib/celebrations.ts`, `tv-requests.ts`
- `supabase/tests/tv.test.sql`
- `tests/db/tv-parity.sql`, `tv-parity.test.ts`, `vitest.db.config.mts`
- `tests/server/tv/schema.test.ts`, `service.test.ts`, `actions.test.ts`, `routes.test.ts`, `session.test.ts`, `numbers.ts` (fixture)
- `tests/lib/celebrations.test.ts`, `tv-requests.test.ts`

Changed:

- `src/server/supabase/session.ts`, `src/server/webhooks/service.ts`
- `src/lib/permissions.ts`
- `src/app/org/[orgId]/settings/page.tsx`, `src/app/org/[orgId]/dashboard/page.tsx`
- `src/types/database.ts` (generated)
- `supabase/tests/tenant_isolation.test.sql`, `tests/server/dashboard/view.test.ts`
- `next.config.ts`, `vitest.config.mts`, `package.json`, `.github/workflows/ci.yml`
- `README.md`, `CLAUDE.md`, `docs/PROJECT_BRIEF.md`
- `docs/specs/README.md` (status), `docs/specs/s5a-tv-mode/story-s5a-tv-mode.md` (status, tasks and this list)

## 6. Out of scope

- The visual identity and the final design of the page (D23).
- More than one link, names for TVs, different settings for each TV, and a list of connected TVs.
- Charts, past months and forecasts in TV mode. Sound.
- Making the other pages update by themselves.
- The pop-up about attempts and the audit page (S5b), decided by the user on 2026-12-28: a pop-up for owners and managers on any page, which opens the audit page, where they see what happened and turn the link off. The page has the full history.
- Leads (S6), the deploy and the README screenshots.

## 6.1 Dependencies and risks

- Depends on S4a and S4b, both merged.
- **R1** Whoever has the link sees the TV from anywhere. → It is the nature of a link. It only reads, shows what the settings allow, and can be turned off at once.
- **R2** Not every attempt can be recorded. A signed-out call straight to a table is refused by Postgres before any code runs, and a call to the function by GET runs in a read-only transaction. → Accepted: nothing is given in either case.
- **R3** Percentages and goals still give a hint about the results of each seller to whoever is in the room. → It is the purpose of the ranking, and it can be turned off.
- **R4** A lowered goal can be celebrated without a sale. → Accepted: the goal was in fact reached.
- **R5** Each open TV holds one connection, and the free tier has a limit of them. → One per page, closed with it.
- **R6** The remote project must allow public Realtime channels, which is a setting of Supabase. → In the deploy notes; without it, the page still updates every 60 seconds.
- **R7** Old TV browsers may not run the app. → Not covered; a computer or a stick with a current browser does.
- **R8** The rules of the goal of today exist in SQL and in TypeScript, and one could change without the other. → The same fixed cases are tested on both sides, and the seed numbers are compared.
- **R9** Whoever knows the channel can also send announcements. → They carry nothing, and each page limits how often it asks the server (D17).

## 7. Analysis resolution

**Round 1 (NO-GO, 8/10)**
- C1 → answered by the user: block in the database too, and report attempts. D11, D24, AC4 and AC17; R2 rewritten.
- C2 → D16 has the exact rule, §2 corrected, cases in AC9.
- C3 → D9 and D20, with time limits in AC6.
- C4 → full list in D17, and AC7.
- C5 → §2, D16 and the tasks.
- C6 → AC1, AC3, AC6, AC8 and AC14.
- C7 → D25, D17 (one announcement for many rows) and AC14.
- C8 → D8. C9 → D14. C10 → citation fixed.

**Round 2 (NO-GO, 8/10)**
- C11 → D11, D24 and AC3: parts are blocked in the database too.
- C12 → D26, D11 (rounding), R8 and the tasks. The calculation serves both ways in, so `public.dashboard` does not change, which replaces the answer to C5.
- C13 → D1 and AC2: one address for each way in.
- C14 → R2. The function returns the refusal instead of raising it; the spec has the detail.
- C15 → AC2 has the cookie and the session. The notice moved to S5b.
- C16 → D17 and R9.
- C17 → answered by the user: a pop-up on any page, which opens the audit page. There is no audit page yet, so the user chose to split S5; the pop-up and the page are S5b.

**Round 3 (GO, 9/10)**
- C18 → AC9. C19 → D11. C20 → AC17.
