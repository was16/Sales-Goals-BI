# Story — Notice of every blocked attempt

> **Status:** Implemented (2027-01-02) and tested by the user. Rev. 5, accepted by the user. Analysis: GO in round 4, 10/10. [Spec](spec-blocked-attempts.md) approved in round 3, score 4.6
> **Branch (proposed):** `feat/blocked-attempts`
> **Original request:** "fiz o merge, pode iniciar-demanda dos avisos na branch nova", about the story of `docs/PROJECT_BRIEF.md` §6: "**Notice of every blocked attempt** (after V5) — Owner/manager also gets a notice when someone calls the database directly to do what the app does not let them do, such as a seller who tries to create or change a product. Today only the attempts to see hidden amounts with the TV link give one." The user's rule behind it (2026-12-28): "o bloqueio deve ser sempre em ambos os lugares, n so na tela, na validacao do banco tbm deve ter o bloqueio, se alguem tentar deve bloquear a avisar q teve a tentativa". Names made only of invisible characters were added to this story when V5 was closed.
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — it changes how every write function and every table answers a refusal, and about 240 lines of the database tests expect the answer of today.

---

## 1. Objective

The database already refuses what a person may not do, but nobody finds out. After this story, a refused call of a signed-in person is recorded in the audit, and the owner and the managers get the notice that exists today for the TV link, saying who tried and what. Nothing that is refused today becomes possible.

The story also closes a gap that the validation of V5 found: a direct call can save a name that looks blank.

## 2. Findings

**Why nothing is recorded today**
- The functions refuse with an exception of code `42501`: `private.lock_organization`, `lock_organization_for`, `lock_organization_as_owner`, and checks inside `record_sale`, `dashboard`, `tv`, `audit_entries`, `dismiss_tv_attempts`, `get_company_details` and `get_time_zone`. An exception undoes everything in the call, so a record written before it disappears. `tv_by_link` avoids this by returning `refused` instead of raising (`supabase/migrations/20261231120000_tv_mode.sql:340-351`).
- Direct writes to tables stop earlier: the role `authenticated` has only `select` on the tables, and Postgres refuses the rest before any trigger runs. The exception is `invitations`, which the app writes directly: owners have `insert` on four columns and `delete`, limited by policies (`src/server/invitations/service.ts:57-89`). A manager or seller who deletes there gets a success with no row deleted.
- `writable_sale` answers `SG008` (not found) to a seller who uses the id of a sale of someone else, or of a return of one in `cancel_return`, so this attempt looks like a wrong id.
- `current_day`, `current_month`, `sales_total` and `tv_attempts` do not refuse: someone without access gets nothing, or zero. `set_my_name` refuses only who is not signed in.

**What was tried, in separate databases with the same versions of Postgres (17.12) and PostgREST (16.8), on 2027-01-02**
- A function that catches the exception of the inner function, writes the record and sets `response.status` to 403 keeps the record, and what the inner function had written is undone.
- With the privilege to write, a `before` trigger can record the attempt and cancel the write: `POST`, `PATCH` and `DELETE` answered 403, the records stayed, and the tables did not change. Functions of the app, which run as the owner of the tables, were not affected.
- The row that the call reaches says which organization it belongs to. Someone in two organizations was recorded only in the one of the row.
- Letting a change or deletion reach rows that the person cannot read would leak them through errors, as round 2 of the analysis found. What works instead: for these two methods, and only on the table that was called, the rule that hides the row also notes its organization, and still answers "hidden". The filter and the values of the caller never see the row.
  - With a filter that fails on purpose (`like` ending in a backslash), a value of the wrong type, the rows asked back, their count and related tables, the answer was the same 403 with a hidden row that matched and without one. The attempts were recorded.
  - Postgres applies simple comparisons (ids, dates, whole numbers and equal texts) before that rule, so only the organizations of the matching rows are noted. The others, such as `like` and comparing amounts or values of a fixed list (role, permission, origin, kind), come after it. Then every organization of the person with hidden rows in that table, among the ones that pass the simple comparisons, is noted, also if no row would match.
  - A change that went over 20,000 hidden rows took 0.7 s.
- With the trigger turned off, a second barrier still refused the insert, the change and the deletion. This one was tried in the first version of the rule, and the barriers did not change.
- A function marked `stable` cannot record: PostgREST runs it in a read-only transaction. Any function called with `GET` has the same limit: refused, without a record. A permitted `GET` still works on a function that is not `stable`.
- When the caller asks for exactly one row (`.single()`) and there is none, PostgREST undoes everything, also the record. A function avoids it by giving one row of nulls when it refuses. A table cannot. `PUT` has the same problem: it answered 400, without a record.
- A change or deletion without any filter is refused by `safeupdate` before any trigger.
- A refusal that does not raise has no error code in the body, and `postgrest-js` turns the body `null` into "no error" (`node_modules/@supabase/postgrest-js/src/PostgrestBuilder.ts`, the branch of `!res.ok`), so the app would show success. A response header set by the database arrives with the answer, and can carry the code.

**Notice and audit of today**
- `tv_attempts()` gives one row for each organization that the person owns or manages, and `dismiss_tv_attempts()` keeps until when each one has seen them (`supabase/migrations/20270101120000_audit.sql`). A trigger on `audit_log` announces only `tv.amounts_refused`.
- `/notices` (`src/app/notices/route.ts`) and `src/components/attempt-notices-client.tsx` show one card for each organization, whose button opens the audit with `subject=tv`.
- `audit_entries` finds the author by comparing with the members of now (`supabase/migrations/20270104120000_settings.sql:330`), so someone from outside who joins later would get a name in the old entries.
- The audit has the subjects of `ACTIONS_BY_SUBJECT` (`src/server/audit/schema.ts`), and only `tv.amounts_refused` is shown as blocked (`src/server/audit/view.ts:288`). `audit_entries` calls someone who is not a member "outsider" only for that action.
- With the subject TV, the page has the button that turns the link off (`src/app/org/[orgId]/audit/page.tsx`).

**Where the app could cause a false alarm**
- Most services check the role or the permission before they call the database: audit, calendar, goals, integrations, invitations, organizations, permissions, products, dashboard and TV mode, also when the last two ask again every minute.
- `recordSale`, `cancelSale`, `returnSale` and `cancelReturn` check only that the person is a member (`src/server/sales/service.ts:320, 334, 349, 366`). A seller whose permission was removed with the page open would cause an attempt with a normal click.

**Names**
- `memberships.display_name` and `organizations.name` accept from 2 to 80 characters without spaces around (`supabase/migrations/20261224120000_accounts_and_organizations.sql`). `btrim` removes only the common space, so tabs and zero-width characters pass. The same name is sent with the other company details, and with the language in the profile. `nameSchema` (`src/server/organizations/schema.ts:8-12`) removes more spaces at the ends, but also accepts zero-width characters.
- `organizations` is updated by every sale (`sale_count`), so a rule on the table that runs on every update could stop the sales of an organization that already has such a name.

**Project rules that apply:** rules in `src/server/`; Zod at every server entry; RLS and `organization_id` on tenant tables; forbidden actions blocked on the page and in the database; texts in both languages; the webhook stays as it is.

**Roles affected:** an organization has one owner, because owners cannot be invited (`src/server/invitations/schema.ts:9`). Owners and managers get notices and read the audit. Sellers and non-members get neither, and do not find out that the attempt was recorded.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | An attempt is a call of a signed-in person, straight to the database, that is refused because of who they are: their role, a permission they do not have, or not being a member. It covers changing something and asking for data. Opening an address of the app without access is not an attempt: it stays a 404 page without a notice. | A mistyped or old link would give false alarms. | user, 2027-01-02 |
| D2 | It covers every function that refuses by role or permission, and creating, changing or deleting rows straight in any table. Functions that answer with nothing instead of refusing are not attempts, like D12. | A curious seller would try the table as much as the function. | user, 2027-01-02 (the two ways: technical proposal) |
| D3 | A refusal by a rule that is the same for everyone is not an attempt: a closed month, a sale of yesterday, an invalid amount, a currency that is locked. | The person was allowed to ask. | technical proposal |
| D4 | The attempt of a seller, or of someone outside, gives a notice to the owner and the managers. The one of a manager gives a notice only to the owner. Nobody gets a notice of their own attempt, so the one of the owner is only recorded. In the audit, owner and managers read all of them, except that a manager does not see their own. Nothing else tells them that it was recorded, such as the announcement that reaches the open pages. All of this also holds for the TV link, when whoever asks for its hidden amounts is signed in. | The manager must not be able to dismiss it before the owner sees it, nor use the records to find out what only the owner may read, such as the emails of the invitations. | user, 2027-01-02 (attempt of the owner, and the announcement: technical proposal) |
| D5 | Someone signed in who is not a member also gives a notice, as "Someone outside the organization". No name, email or id of theirs is shown or can be read. What counts is whether they were a member at that moment: joining later does not give a name to old entries, also the ones of the TV link. | The same as the TV link does today. | user, 2027-01-02 (at that moment: technical proposal) |
| D6 | The answer stays a refusal, with the status 403, and does not say that it was recorded. The code `42501` goes in a header of the answer, and the app treats it as the error of today. The id of a sale or return of another seller answers exactly like an id that does not exist, and is recorded. So does an organization that exists and one that does not. | Whoever tries must not learn more than today. | technical proposal |
| D7 | The entry says who and what they tried, such as "Tried to create a product", or "Tried to change sales directly in the database". It never keeps what they sent. | It could be very large, or hold data of other people. | technical proposal |
| D8 | At most one entry a minute for the same person, organization and action, and at most 10 a minute for the same person and organization. | Nobody can delete entries of the audit, so nobody may fill it. | technical proposal, after S5a |
| D9 | One notice for each organization, as today, for both kinds of attempt. It says what the last one was and who made it, and how many were recorded since the last dismissal. Dismissing works as today. | Several cards would fill the screen. | technical proposal, after S5b D5 |
| D10 | The audit has a new subject, "Blocked attempts", with both kinds, and the notice opens it. The attempts of the TV link leave the subject TV. The button that turns the link off also appears in the new subject. | All the attempts in one place, and the way from the notice to the button stays. | technical proposal |
| D11 | An attempt always belongs to the organization of the data: the one that the call names, or the ones of the rows that it was aimed at. It is never guessed from the organizations of the person. By the id of a row, by the organization, or by another simple comparison, it is exact. When the filter is by part of a text, by an amount, or by a value of a fixed list (role, permission, origin, kind), the database cannot tell which hidden rows match without showing them to the caller. Then the attempt is recorded in every organization of the person that has hidden rows there and passes the simple comparisons, also if none would match. A call that reaches no row at all is refused, and there is nothing to record. | "sempre tem que ser possivel rastrear […] se tem 2 preciso saber de qual empresa é o dado que tentou alterar, dessa forma eu faco a relacao". | user, 2027-01-02 (filters that are not exact: technical proposal) |
| D12 | Reading a table gives only the rows that the person may see, without an error, as today, and is not an attempt. Neither is reading a table or column that no client can read, which stays refused. | The data stays hidden, and Postgres cannot tell a normal question from a curious one. | user, 2027-01-02 |
| D13 | If the record or the announcement fails, the action is still refused. | The block matters more than the notice. | technical proposal, after S5b D7 |
| D14 | The name of a person (profile, new organization, invitation) and of an organization needs at least one visible character, on the page and in the database, by one closed list of invisible characters that both use. Names that already exist stay, and stop nothing except the two forms that send them: the company details and the profile ask for a visible name first. | "Pessoas e empresa". | user, 2027-01-02 (names that exist: technical proposal) |
| D15 | Creating and revoking invitations become functions, like every other write of the app. Direct writes to `invitations` are then refused and recorded like in the other tables. | The app would otherwise write to a table where direct writes are attempts. | technical proposal |
| D16 | Recording, canceling and returning a sale check the permission before calling the database, with the message of today. | A normal click is not an attempt. | technical proposal, after D1 |
| D17 | Someone who is not a member gives a notice when the call names the organization: a function, or a new row. Changing or deleting rows by someone outside is refused without a record. | A call for "all the rows" by one person would alert every organization of the app, and it would have to touch data of organizations that are not theirs. | technical proposal, which narrows D5 |
| D18 | The filter "Done by" of the audit gets "Someone outside the organization", for both kinds of attempt. | They must be found too. | technical proposal |

## 4. Acceptance criteria

- [x] **AC1** Given a seller, when they call the function that creates a product, or insert a row in the products, or change or delete an existing one straight in the table, then nothing changes, the answer is 403, and the audit has one entry for each, with their name and what they tried.
- [x] **AC2** The same holds, with `POST`, for every function that refuses by role or permission, and for the insert, update and delete of every table. The test takes every table of `public` and every function of `public` that `authenticated` can call, except a list with a reason for each one, so that a new one cannot be forgotten. Inserting an organization is one of them, because there is no organization to record it in.
- [x] **AC3** No call that works today is refused, and no call that is refused today works, for owner, manager, seller and non-member. The exception is writing straight to `invitations` (D15). Nothing that the app does leaves an entry of an attempt, also for the owner of one organization who is a seller in another and creates and revokes invitations.
- [x] **AC4** An attempt of a seller, or of someone outside, gives a notice to the owner and the managers of that organization, without reloading. One of a manager gives it only to the owner, and not to other managers. One of the owner gives none. A manager does not find their own attempts in the audit, neither on the page nor reading the function or the table directly, and no announcement reaches them. The owner and the other managers find them.
- [x] **AC5** Someone outside appears as "Someone outside the organization" in the notice and in the audit, can be found with the filter, and nothing that owners or managers can read, also with a direct call, identifies them. This stays so after they join.
- [x] **AC6** Sellers and non-members get no notice, and the answer that they get does not say that the attempt was recorded.
- [x] **AC7** A seller who uses the id of a sale or return of another seller gets the same status, headers and body as for an id that does not exist. The first is recorded, and the second is not. The same goes for the id of an organization that exists and one that does not.
- [x] **AC8** Repeating the same attempt within a minute is refused and adds no entry. A different one adds another, up to 10 a minute for a person in an organization.
- [x] **AC9** The notice counts both kinds of attempt in one card for each organization, describes the last one, opens the audit with the subject "Blocked attempts" and all periods, and comes back after a dismissal only with a later attempt.
- [x] **AC10** That subject lists both kinds, also the ones from before this story, and has the button that turns the TV link off. Old addresses with the subject TV still work.
- [x] **AC11** Someone in two organizations who changes or deletes rows straight in a table, by their id or by the organization, is recorded only in the organization of the rows, also when they cannot read them. The answer never has data of a hidden row, and its status, headers and body do not tell whether there was one. This includes a filter or a value that fails, the rows asked back, their count and related tables.
- [x] **AC12** Refusals by a rule (D3), 404 pages of the app and reading tables leave no entry.
- [x] **AC13** With the record or the announcement failing, the action is still refused.
- [x] **AC14** When the permission of a person is removed while they use the app, the app shows the same messages as today, never a success for something that was refused, and leaves no entry of an attempt, also when recording, canceling or returning a sale.
- [x] **AC15** A name of a person or of an organization made only of spaces, tabs, zero-width or other invisible characters is refused on the page, with a message in the language of the person, and in the database. `José`, `李雷` and names with an emoji are accepted. An organization that already has such a name still records sales, and its company details are refused until the name is visible. The same goes for the profile of a person with such a name, also when only the language changes. The same examples run on the page and in the database.
- [x] **AC16** Notice and audit are in both languages. The webhook and the TV link answer exactly as before.
- [x] **AC17** Lint, typecheck, build, `npm test`, `test:db` and `test:parity` are green, with new tests for the criteria above.

## 5. Tasks

- [x] Migration — refusals of the functions and of the tables, record, recipients, announcement, audit, rule of the names; with the rollback SQL in the spec. Applied locally by the agent, remotely by the user
- [x] Generated types
- [x] `src/server/supabase/` — a refused call is always an error with its code
- [x] `src/server/sales/`, `src/server/invitations/` — check first (D16), functions for invitations (D15)
- [x] `src/server/notices/`, `/notices`, notice card and its texts
- [x] `src/server/audit/`, audit page and its texts
- [x] `src/server/organizations/schema.ts` — visible characters
- [x] Database tests — the answer of a refusal changes in all files, plus new tests
- [x] Unit tests
- [x] Documentation — README (notices, audit), `docs/PROJECT_BRIEF.md` (§5 and the story)
- [x] Manual test (spec §5), by the user

**File List:**

- New: `supabase/migrations/20270106120000_blocked_attempts.sql`, `supabase/tests/attempts.test.sql`, `src/server/supabase/refusal.ts`, `src/lib/visible.ts`, `tests/visible-names.json`, `tests/lib/visible.test.ts`, `tests/server/supabase/refusal.test.ts`
- Generated: `src/types/database.ts`
- Server: `src/server/supabase/{server,public}.ts`, `src/server/sales/service.ts`, `src/server/invitations/{service,actions}.ts`, `src/server/notices/{schema,service}.ts`, `src/server/audit/{schema,service,view}.ts`, `src/server/organizations/{schema,service}.ts`, `src/server/profile/service.ts`
- Pages and texts: `src/app/org/[orgId]/audit/page.tsx`, `src/app/notices/route.ts` (a comment), `src/components/attempt-notices-client.tsx`, `src/components/attempt-notices.tsx` (a comment), `src/texts/{audit,messages}.ts`, `src/texts/notices.tsx`
- Database tests: `supabase/tests/{audit,calendar,dashboard,goals,invitations,permissions,products,profile,sales,settings,tenant_isolation,tv,webhook}.test.sql`
- Unit tests: `tests/server/actions.test.ts`, `tests/server/audit/{schema,service,view}.test.ts`, `tests/server/invitations/invitations.test.ts`, `tests/server/notices/service.test.ts`, `tests/server/organizations/service.test.ts`, `tests/server/profile/service.test.ts`, `tests/server/sales/service.test.ts`, `tests/server/webhooks/handler.test.ts`
- Documentation: `README.md`, `docs/PROJECT_BRIEF.md`, this story

## 6. Out of scope

- Blocking or removing a person after attempts, emails about them, and where they came from (address, device).
- Attempts without signing in, and with wrong webhook tokens, TV links or invitations.
- Names of products, days off and tokens.
- Performance, which is the next story.

## 6.1 Dependencies and risks

- Needs V5, which is in `main`.
- **R1** To see a direct write, the database must let it reach the table, and stop it there. Today the missing privilege stops it. → Two barriers that do not depend on each other: a trigger cancels the write, and another rule refuses it if the trigger is missing. A test checks each table and operation with each barrier alone, and fails for a table without them.
- **R1a** To find the organization of a hidden row, the rule that hides it runs something for a change or deletion. → The row stays hidden from everything that the caller wrote, and only members of that organization are noted. Tests try to get hidden data through errors, rows asked back, counts and related tables (AC11). Recording takes a few milliseconds more, so somebody patient could measure whether a row passes a simple comparison, and with many tries learn the value of a text, a date or a whole number. Amounts of money are not exposed this way. Accepted: these comparisons already run before the rules of today, also when reading, so the time already tells something; and insisting gives notices. A manager helped by a seller or by another manager can still learn from the audit which tries were recorded (D4). Also accepted: the owner gets a notice of each one.
- **R1b** That Postgres applies the simple comparisons first depends on how it plans the query. → If it changes, an attempt could be recorded in a second organization of the same person, and no data would leak. A test covers it for every table.
- **R2** The answer of a refusal changes, and the app could take it for a success. → One place turns it into the error of today, with tests (AC14).
- **R3** A permission removed at the very moment of a click gives a notice about someone who did nothing wrong. → Accepted: with D16, it needs both in the same instant, and the entry says what was tried.
- **R4** Reading functions stop being `stable`. → They keep the same numbers, and `test:parity` checks it.
- **R5** Someone with many accounts who knows the id of the organization can add 10 entries a minute for each account. → Accepted: the id is random and only members see it.

**Known limits:** these calls are refused as today, but leave no record:
- a function that refuses, called with `GET`;
- a direct write with `PUT` or that asks for exactly one row back (`.single()`), or a change or deletion without any filter;
- a new row that names no organization, or one that does not exist;
- a change or deletion by someone who is not a member (D17);
- a call with an unknown column, a wrong type, or a filter by a column that nobody can read. For `goal_versions` and `attempt_dismissals`, which no client can read, only an insert is recorded.

## 7. Analysis resolution

**Round 1** (NO-GO, 7/10)
- C1 → fixed: §2, D16, AC14, R3.
- C2 → fixed: §2, D15, AC3.
- C3 → answered by the user: the organization must always be the one of the data. D11 is new, and the experiment that proves it is in §2; AC11, R1a.
- C4 → tested: the record is lost when one row is asked for and there is none. Functions give one row; tables are in "Known limits".
- C5 → tested and fixed: §2, AC2, "Known limits".
- C6 → answered by the user: reading tables only hides. D12 corrected.
- C7 → fixed: D6 and AC7. The header was tested.
- C8 → fixed: D2, AC2, §2.
- C9 → fixed: D5, AC5, §2.
- C10 → fixed: D14, AC15.
- C11 → fixed: D14, AC15. The list goes in the spec.
- C12 → fixed: D8, AC8, R5.
- C13 → fixed: D18, AC5.
- New in this revision, from D11: D17 (people from outside).

**Round 2** (NO-GO, 9/10)
- C14 → fixed with another mechanism, which keeps the answer of the user: a hidden row never reaches the filter or the values of the caller. Tried through PostgREST with the two attacks of the finding, in §2. D11, AC11, R1a, R1b.
- C15 → tested `PUT` and fixed: §2, AC2, "Known limits".
- C16 → fixed: D17, "Known limits". It will be pointed out to the user with the approval.
- C17 → fixed: AC15.

**Round 3** (NO-GO, 9/10)
- C18 → answered by the user: a manager does not see their own attempts. D4, AC4. The announcement in real time would tell the same, so it is included.
- C19 → fixed: D11. It will be pointed out to the user with the approval.
- C20 → fixed: R1a.

**Round 4** (GO, 10/10)
- C21 → fixed: §2, D11.
- C22 → fixed: R1a.
- C23 → fixed: D4.
