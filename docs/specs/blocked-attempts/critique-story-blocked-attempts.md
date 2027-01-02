# Critique — Story Notice of every blocked attempt

## Round 1 — 2027-01-02 — story rev. 1

**Verdict:** NO-GO — score 7/10
The scope follows the request, and the four answers of the user are in D1, D4, D5 and D14. But one finding of the story is wrong: recording, canceling and returning sales do not check the permission in the app, so an ordinary click can accuse an honest seller (C1). `invitations`, the one table that the app writes directly, has no decision (C2). D11 tells an owner that a person belongs to another organization (C3). Some common ways to call the database would also leave no record (C4, C5, C6).

Checked against the code, the migrations and the catalog of the local database (Postgres image 17.12, PostgREST 16.8). What is marked **to test** comes from how PostgREST works and was not run here.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | No | AC2 has no list to test against (C8); AC7 and D6 do not say what the answer is (C7); AC3 and AC11 contradict each other for `invitations` (C2) |
| 4 | Scope IN and OUT | No | Reads and calls that leave no record are missing or described wrongly (C5, C6) |
| 5 | Dependencies | Yes | V5, merged at `d1748a1` |
| 6 | Complexity | Yes | COMPLEX, with reasons. The count of about 240 lines holds: 242 lines of `supabase/tests/` have `42501` |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | R3 rests on a wrong finding (C1); the leak between organizations is missing (C3) |
| 9 | Definition of done | Yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | Yes | |

### Findings

#### C1 — HIGH — correction — The app does cause false alarms: four sales actions do not check the permission
- **Problem:** §2 says "Every service checks the role or the permission before it calls the database". `recordSale`, `cancelSale`, `returnSale` and `cancelReturn` only call `requireOrganization`, which checks that the person is a member. The database is the only one that checks the permission.
- **Effect:** a manager removes "cancel sales" from a seller who has the page open. Ten minutes later the seller clicks Cancel, and the owner and managers get a notice of a blocked attempt. R3 accepts this because "it needs both in the same instant", which is not true here. It is also against D1, which only counts calls straight to the database.
- **Evidence:** `src/server/sales/service.ts:313-375` (`requireOrganization` at lines 320, 334, 349 and 366); `salesMessage` in the same file turns `42501` into "You no longer have permission to do this.", so the app expects this case.
- **Correction:** fix the finding. Add a task and an AC: these four services check the permission first and give the same message as today, not the 404 page (AC14), without calling the database. Then R3 is true. List the services that were checked, because the list of §2 names only the helpers.

#### C2 — HIGH — correction — `invitations` has no decision, and D11 would accuse an owner who uses the app
- **The app writes this table directly.** Creating an invitation does a `delete` and an `insert`, and revoking one does a `delete`. AC3 protects only "what the app writes through its functions".
- **False alarm:** a deletion does not say which organization was meant (D11). Someone who owns A and is a seller in B revokes an invitation of A in the app. The trigger cannot tell this from an attempt against B, so either it records an attempt in B or it misses the real ones.
- **The answer of today is not a refusal.** A manager or seller who deletes invitations gets a success with no row deleted, because the policy only filters. D6 wants 403, and AC3 says that no call that works today is refused.
- **The insert is refused by the policy**, with an exception that would undo the record. The trigger has to decide before it.
- **R1 is wrong for this table.** "No policy allows the write" does not hold for owners. Only the grant by column stops an owner from choosing `invited_by`, `expires_at` or `accepted_at`, so a grant of the whole table would open that.
- **Evidence:** `src/server/invitations/service.ts:57-71` and `83-89`; `supabase/migrations/20261224120000_accounts_and_organizations.sql:189-237`; grants in the catalog: `insert` only on `organization_id`, `email`, `role` and `token_hash`, and `delete` on the table.
- **Correction:** add a decision for this table. The simplest one that fits the rest of the story is to move creating and revoking to functions, like every other write, and then treat the table like the others. Otherwise, say which attempts on it are recorded and which are not. Add ACs for a manager and a seller who insert and delete, and for the owner of A who is a seller in B.

#### C3 — HIGH — user decision — D11 tells an organization that the person is also in another one
- **Problem:** when someone is in more than one organization, "the entry says that the call may have been meant for another one". The owner of A then learns that their seller also belongs to another company. Nothing tells them that today: owners and managers read only the memberships of their own organization. The notice also goes to an organization that may have nothing to do with the attempt.
- **Evidence:** D11, AC11; the policy "Owners and managers read memberships, everyone their own" on `memberships`. D11 is a technical proposal, and the user was not asked about this.
- **Question:** "When someone who is in two companies tries to change or delete rows straight in a table, the database does not know which company was meant. What should happen?"
  - **(a)** Record it in every company of the person, with one neutral sentence used for everybody, also for who is in only one: "straight in the database, which does not say for which company". Nobody learns about the other company. *(recommended)*
  - **(b)** Record it only when the person is in one company. Nobody is accused wrongly, but the attempts of people in two companies are not noticed.
  - **(c)** Keep D11, and accept that the sentence reveals the other company.

#### C4 — HIGH — correction — Asking for a single row can undo the record
- **Problem:** `.single()` asks PostgREST for exactly one row. With none, PostgREST answers 406 with `PGRST116` and undoes the transaction, including the record. A refused function that returns no row, or an insert that the trigger cancels, has no row.
- **Where it matters:** `get_company_details` returns a table, and the app itself calls it with `.single()`. A seller who copies that call would leave no record, and the app would get `PGRST116` instead of `42501` (AC14). The same goes for `from("products").insert(…).select().single()`, a very common way to write with supabase-js, so AC1 would fail.
- **Evidence:** `src/server/organizations/service.ts:127-130`; the result of `get_company_details` in the catalog is `TABLE(…)`. The experiments in §2 mention only plain calls. **To test** with PostgREST 16.8, for the function and for insert, update and delete.
- **Correction:** repeat the experiment with a single row asked for, and with the rows asked back (`return=representation`). Functions must still give one row when they refuse. If the tables cannot keep the record in this case, it goes to "Known limits", because it is an easy way around the notice.

#### C5 — MEDIUM — correction — Calling a function with `GET` leaves no record
- **Problem:** §2 says that a `stable` function cannot record because its transaction is read-only. The same happens to any function called with `GET`, also a volatile one. After this story, `GET /rpc/dashboard` or `GET /rpc/get_company_details` by a seller without permission would be refused, by D13, and recorded nowhere. AC2 promises a record for every function.
- **Evidence:** AC2, D13 and "Known limits", which does not have it. supabase-js does this with `{ get: true }`. **To test** with PostgREST 16.8, including that the answer is still a 403.
- **Correction:** test it, write it in "Known limits", and say in AC2 that it holds for `POST`. Check also that a permitted `GET` still works after the functions stop being `stable` (AC3, R4).
- **Another common case to list:** the local role of the API loads `safeupdate`, which refuses a change or deletion without a filter before any trigger runs. `DELETE /products` with no filter leaves no record.

#### C6 — MEDIUM — user decision — Reading tables is most of "seeing data", and D12 leaves it out
- **Problem:** the user decided that direct calls for seeing data count. D12, a technical proposal, excludes every read of a table. A seller who asks for the goals, the other members, the audit or the sales of other people gets an empty list and nobody is told. Only the reading functions would give a notice.
- **D12 is also not exact:** it says that reading never gives an error. `goal_versions` and `attempt_dismissals` cannot be read by any client, and neither can columns such as `audit_log.actor_id`, `webhook_tokens.token_hash` and `organizations.time_zone`. Those reads are refused with `42501`, and "Known limits" covers only filtering by such a column.
- **Evidence:** D1, D12; grants by table and column in the catalog; the `select` policies, which filter without an error.
- **Question:** "When someone asks a table directly for data that they may not see, the database gives an empty list and cannot send a notice. Is that fine?"
  - **(a)** Yes. The data stays hidden, and only the functions and the attempts to change something give notices. *(recommended)*
  - **(b)** No. Reading would have to go through functions, and the tables would be closed to direct reading. That is much larger, and should be a story of its own.
- **In any case:** correct D12 and "Known limits".

#### C7 — MEDIUM — correction — The story does not say what a refused call answers
- **Problem:** D6 promises "the status 403 and the code `42501`". §2 says that a 403 with the body `null` or an empty one has no code. To keep the record, the function cannot raise, so the code has to travel some other way, and the functions return `void`, `uuid`, `integer`, `date`, `text`, `jsonb` and tables. D6 cannot be checked as written.
- **The id of another seller's sale (AC7):** today it raises `SG008`, like an unknown id. To be recorded it cannot raise, but the unknown id still does. Any difference in status, headers or body tells the seller that the sale exists, which is what D6 wants to avoid.
- **Also missing in AC7:** `cancel_return` with the id of a return of another seller goes through the same check, and D6 and AC7 name only the sale.
- **Evidence:** D6, AC6, AC7, R2; `private.writable_sale`, called by `cancel_sale`, `return_sale` and `cancel_return`; `PostgrestBuilder.ts`, where `JSON.parse("null")` gives no error.
- **Correction:** say where the code travels, for functions and for tables. AC7: status, headers and body are the same for an id of someone else and for one that does not exist, for the sale and for the return. Add the same to AC6 for an organization that exists and one that does not, which the rules of the project require.

#### C8 — MEDIUM — correction — AC2 has no list to be tested against
- **Problem:** "every function that refuses by role or permission" and "the tables that the app uses" are not defined, and the test must find them "by itself". Some cases fit both readings:
  - `current_day` and `current_month` give null to someone outside, `sales_total` gives zero and `tv_attempts` gives no rows. They do not refuse.
  - `set_my_name` has a `42501` only for someone not signed in. §2 does not list it.
  - `goal_versions` and `attempt_dismissals` cannot be read, so a change or deletion with a filter is refused before the trigger. Only an insert can be recorded.
- **Evidence:** the catalog has 26 functions that `authenticated` can call and that refuse by role or permission, and 18 tables in `public`.
- **Correction:** put both lists in the story, or a rule that the test can apply, such as: every table of `public`, and every function of `public` that `authenticated` can call, except a list with a reason for each. State that the four functions above are not attempts because they answer with nothing, like D12.

#### C9 — MEDIUM — correction — Someone outside gets a name when they join later
- **Problem:** `audit_entries` finds the author by comparing `actor_id` with the members of now. Someone who tries from outside and accepts an invitation a week later then appears by name in the old entries, and the filter by person finds them. D5 and AC5 say that nothing identifies them. Joining can really happen; leaving cannot yet, because the app has no way to remove a member.
- **Evidence:** `supabase/migrations/20270104120000_settings.sql:330` (`author.user_id = l.actor_id`); D5, AC5.
- **Correction:** decide that the entry keeps what the person was at that moment. Comparing the date of the entry with the one of the membership also solves the entries of the TV link from before this story. Add it to AC5, with the filter by person.

#### C10 — MEDIUM — correction — A name that already looks blank stops more than D14 says
- **Problem:** D14 says that names that exist "do not stop anything else", and AC15 tests only sales. Two forms send the name together with other things:
  - Company details always send the name, so a new phone number would be refused.
  - The profile checks the name before anything else, so the person could not change only the language.
- **Evidence:** `src/server/organizations/service.ts:145-147` and `schema.ts:35-37`; `supabase/migrations/20270104120000_settings.sql:109`; `src/server/profile/schema.ts:6-12`, although `saveProfile` already skips a name that did not change.
- **Correction:** choose one. Either a name that did not change is accepted in both forms, on the page and in the database, or D14 says that these two forms ask for a new name first. The second is simpler and reasonable. Put the choice in AC15.

#### C11 — LOW — correction — "Invisible" needs a closed list
- **Problem:** AC15 says "or other invisible characters". The page (JavaScript) and the database (Postgres) do not have the same character classes, so they can disagree. Cases to decide: soft hyphen, Hangul filler (U+3164), blank Braille (U+2800), direction marks and variation selectors.
- **Correction:** one list, in the spec, used by both, with a test that runs the same examples on both sides.

#### C12 — LOW — correction — One entry a minute for each action does not stop someone from filling the audit
- **Problem:** the reason of D8 is "the same limit as the TV link, so nobody can fill the audit". The TV link has one entry a minute for the whole organization. Here, 26 functions and up to 3 operations on 18 tables give about 80 entries a minute for one seller. Nobody can delete entries of the audit.
- **Correction:** add a limit for each person, whatever the action, or correct the reason and accept it in R5.

#### C13 — LOW — correction — The filter by person has no option for attempts from outside
- **Problem:** the filter has the members, the webhook and the TV link. Today "TV link" also finds people from outside, but only for `tv.amounts_refused`. The new attempts from outside would appear only under "Everyone".
- **Evidence:** `src/app/org/[orgId]/audit/page.tsx` (options of `person`); `audit_entries`, the condition of `done_by = 'tv'`.
- **Correction:** add the option "Someone outside the organization", or say in D10 that the new subject is enough.

### What is good
- The cause is explained correctly: an exception undoes the record, and the missing grants stop a direct write before any trigger. The grants, policies and functions in the catalog confirm it.
- The trap of the body `null`, which the app would take for a success, was found before the spec and has a risk and an AC.
- Direct queries on `audit_log` do not reveal someone outside, as long as the id stays only in `actor_id`, which clients cannot read. D7 keeps it out of the payload.
- D13 keeps the block when the record fails, and the webhook and the TV link stay out of the change.
- The rule of the names takes into account that every sale updates `organizations`.

### For the spec
- The webhook, the seed and the functions write to the same tables as the table owner, and a function marked `security definer` always sees the owner as the current user. The condition that tells a direct write apart has to be outside such a function, or nothing would be recorded.

## Round 2 — 2027-01-02 — story rev. 2

**Verdict:** NO-GO — score 9/10
The 13 findings of round 1 are solved, and the answers of the user are in D1, D2, D4, D5, D11, D12 and D14. What stops the story is new, and comes from the correction of C3: a change or deletion can now reach rows that the person cannot read, and errors in the filter or in the values sent tell what those rows contain (C14). The experiment in §2 only tried calls that end without an error. The other three findings are small.

Checked against the code, the migrations and the catalog of the local database, with `select` queries only. What is marked **to test** comes from how PostgREST works and was not run here.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC11 is testable, but the mechanism of R1a would fail it (C14) |
| 4 | Scope IN and OUT | Yes | "Known limits" needs four more cases (C15, C16) |
| 5 | Dependencies | Yes | |
| 6 | Complexity | Yes | COMPLEX |
| 7 | Business value | Yes | |
| 8 | Risks | No | R1a says that the answer does not tell whether there was a row, which is not true (C14) |
| 9 | Definition of done | Yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | Yes | |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §2, D16, AC14. The other services named in §2 do check first, also `dashboard/service.ts:18`, `tv/service.ts:90` and `notices/service.ts` |
| C2 | RESOLVED | D15, and AC3 has the owner of one organization who is a seller in another |
| C3 | RESOLVED | Answered by the user: D11, AC11. Nothing tells an organization about another one. The mechanism has a new problem, C14 |
| C4 | RESOLVED | §2; functions give one row, tables are in "Known limits" |
| C5 | RESOLVED | §2, AC2 (`POST`), "Known limits", also for `safeupdate` |
| C6 | RESOLVED | Answered by the user: D12 |
| C7 | RESOLVED | D6 (header), AC7 (status, headers and body, for sale, return and organization) |
| C8 | RESOLVED | AC2 has a rule that a test can apply; D2 leaves out the functions that answer with nothing |
| C9 | RESOLVED | D5, AC5, also for the entries of the TV link |
| C10 | RESOLVED | D14. The profile is missing in AC15 (C17) |
| C11 | RESOLVED | D14: one closed list for both, with the same examples in AC15 |
| C12 | RESOLVED | D8, AC8, R5 |
| C13 | RESOLVED | D18, AC5 |

### Findings

#### C14 — HIGH — correction — A change or deletion can be used to read hidden rows, through errors
- **Problem:** R1a lets a `PATCH` or `DELETE` reach every row of the organization, and the caller writes the filter. The trigger hides whether a row was reached only when the call ends normally. If the call fails **while** it goes through the rows, the answer is a different error, so it tells whether a hidden row matched. Today the policies keep those rows away from the filter.
- **Two ways, both confirmed in the local database with plain `select` queries:**
  - **In the filter.** A `like` pattern that ends with a backslash fails only when a row gets that far. `name like '%\'` with `price > 0` gives `LIKE pattern must not end with escape character`; with `price > 99999999` it gives no error. So any condition before it can be asked as a yes or no question, and text can be read letter by letter (`like 'M\'` fails for "Maria", `like 'X\'` does not).
  - **In the values sent.** PostgREST joins the table with the values of the body. With `target_amount` as `"abc"`, the same kind of join on `goals` fails with `invalid input syntax for type numeric` when a row has an amount above 1, and gives no error when none is above 999999999. This needs no text column, so it also works for `goals`.
- **What a seller could read:** the goals, the sales of other sellers, the names of the members, the emails of the invitations, the labels of the tokens, and the audit, whose `payload` holds amounts. These calls also leave **no record**, because the error undoes it. It goes against D6, D12, AC3 and AC11.
- **Possible third way (to test):** a slow regular expression in the filter runs only on the rows that are reached, so the time, or the limit of 8 seconds of `authenticated`, tells the same.
- **What is sound in the same mechanism:**
  - The caller cannot set `request.method`: PostgREST sets it for each request, and no exposed function calls `set_config` for the caller.
  - Rows asked back, counts and related tables come from the rows that were changed, which are none.
  - The organization of the row is right, and nobody is recorded in an organization whose rows they did not reach.
  - The barriers of R1 (no policy for the insert, `with check (false)`, the trigger after the deletion) do not depend on the trigger that cancels.
- **Correction:** repeat the experiment through PostgREST with these errors, in `PATCH` and `DELETE`, for a row that matches and one that does not. Then change the mechanism. Options to try:
  - **(a)** Reach hidden rows only when the filter and the values cannot fail on them. For example, a function that runs before each request (`db_pre_request`) moves `PATCH` and `DELETE` on tables to a role that can filter only by `id` and `organization_id`. The error in the values sent must be tested there too: with only these two columns it would tell at most that a row with a known id exists.
  - **(b)** Do not reach hidden rows. A change or deletion is recorded only for rows that the person can read, such as the products for a seller who records sales. For the others it is refused, without a record, and goes to "Known limits". D11 stays true, because nothing is guessed.
- **If only (b) works,** it makes the answer of the user to C3 smaller, so ask: "To record who tries to change data that they cannot even see, the database would have to let the call touch that data, and that opens a way to discover it. Is it fine to only block these cases, without a notice?" Options: yes, only block *(recommended)*; or no, and look for another way, which may need a larger story.
- **In any case:** AC11 and R1a must say that errors are included: a filter or a value that fails gives the same answer whether there was a hidden row or not.

#### C15 — LOW — correction — More direct writes that leave no record are missing in "Known limits"
- **`PUT`:** PostgREST also writes a row with `PUT`, and expects exactly one row written. With the write canceled there is none, so it should answer another error and undo the record, like `.single()`. **To test.** D6 promises 403 for it.
- **A new row that names no organization:** an insert into `organizations` has only its own new `id`, and any other insert can leave `organization_id` out or use one that does not exist. `audit_log.organization_id` must point to an organization, so nothing can be recorded. AC2 asks for the insert of every table.
- **Correction:** test `PUT`, add these cases to "Known limits", and name the insert into `organizations` as an exception in AC2.

#### C16 — LOW — correction — D17 makes an answer of the user smaller, and only the decision says it
- **Problem:** the user answered that someone from outside gives a notice. D17, a technical proposal, leaves out their changes and deletions in tables. The decision is right, but "Known limits" does not have it, so it is easy to miss when approving.
- **The reason is also incomplete:** the stronger one is that a person from outside would have to reach rows of an organization that is not theirs, which is the problem of C14 between organizations.
- **Correction:** add it to "Known limits", complete the reason, and point it out to the user when asking for approval.

#### C17 — LOW — correction — AC15 does not cover the profile of someone whose name already looks blank
- **Problem:** D14 says that two forms ask for a visible name first. AC15 checks only the company details.
- **Evidence:** D14, AC15; `src/server/profile/schema.ts:6-12` checks the name before the language.
- **Correction:** add to AC15 that the profile is refused, also when only the language changes, until the name is visible.

### What is good
- D11 follows the answer of the user literally: the organization comes from the data, and is never guessed.
- D15 removes the only direct write of the app, which makes the rule for the tables the same everywhere.
- AC2 and R1 have tests that fail for a new table or function without the block.
- D16 makes R3 true, and D8 now limits each person whatever the action.

### For the spec
- **Large changes:** the trigger runs for every row reached. A deletion of all the sales must not reach the limit of 8 seconds, because that would lose the record and change the answer. Record once for each organization in a call, and leave early for the other rows.
- **Limit of D8:** two calls at the same time must not both pass it.
- **Change of organization:** a `PATCH` that sends another `organization_id` belongs to the organization that the row had.
- **Reading functions:** a function that is not `stable` sees new data at each query. Keep the calculation in an inner `stable` function, so that one answer never mixes two moments.
- **GraphQL:** `graphql_public` is exposed by the API. The extension is not installed locally, but where it is, the new privileges also open its changes, with `POST` as the method. The triggers stop them; say in the spec that it stays off, or test it.

## Round 3 — 2027-01-02 — story rev. 3

**Verdict:** NO-GO — score 9/10
C14 to C17 are solved, and the corrections broke nothing in C1 to C13. The new mechanism closes the leak through errors: in every path checked, the filter and the values of the caller run on a hidden row only when they cannot fail. One smaller leak is left, and it is not in the answer but in the audit: a manager reads the record of their own attempts, and the record exists only when a hidden row matched (C18). Closing it changes an answer of the user or accepts the leak, so the user has to choose. The other two findings are corrections of the text.

Checked against the migrations and the catalog of the local database, with `select` queries, `explain` without `analyze`, and `GET` calls without signing in. The experiments of the coordinator were not repeated. What is marked **to test** was not run.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | |
| 4 | Scope IN and OUT | Yes | "Known limits" now has the cases of C15 and C16 |
| 5 | Dependencies | Yes | |
| 6 | Complexity | Yes | COMPLEX |
| 7 | Business value | Yes | |
| 8 | Risks | No | The audit as a way to ask about hidden rows is missing (C18), and R1a says less than what can be measured (C20) |
| 9 | Definition of done | Yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | Yes | |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 to C13 | STILL RESOLVED | The decisions and ACs that solved them are still there: D16 and AC14 (C1), D15 and AC3 (C2), D11 and AC11 (C3), "Known limits" (C4, C5), D12 (C6), D6 and AC7 (C7), AC2 (C8), D5 and AC5 (C9), D14 and AC15 (C10, C11), D8 (C12), D18 (C13) |
| C14 | RESOLVED | §2, D11, AC11, R1a, R1b. The hidden row fails the policy before any comparison that can raise an error. `explain` confirms the order with the policies of today: `period = any (…)`, then the policy, then `target_amount < 100`. In the catalog, the comparisons of ids, dates, whole numbers and texts are leakproof; the ones of `numeric`, of enums and `like` are not. What is left is C18, which is another way |
| C15 | RESOLVED | §2 (`PUT` tested), AC2 and "Known limits" |
| C16 | RESOLVED | Reason of D17 and "Known limits". It still has to be pointed out to the user with the approval |
| C17 | RESOLVED | AC15 |

### Findings

#### C18 — MEDIUM — user decision — A manager can use the audit to find out what only the owner may read
- **Problem:** the answer of a refused call is always the same, but the record is not. It exists only when a hidden row passed the simple comparisons (§2, D11). D4 lets managers read all the attempts, also their own, so a manager can ask a yes or no question and read the answer in the audit.
- **How:** the manager sends `PATCH /invitations` with the organization and `email=gte.m`. If an entry appears, there is an invitation with an email from "m" on. Repeating it with other letters gives the whole email. `<` and `>=` between texts count as simple comparisons: `explain` shows `email >= 'm'` and `email < 'n'` before `private.has_role(…)`.
- **What it reveals:** the emails of the invitations and the codes of the sellers, two tables that only the owner reads. The audit does not have them today: invitations are not recorded in it, and codes are not in any payload. The labels of the tokens are already in the audit, so they are not new.
- **Real effect:** limited. It needs a manager, D8 allows one entry a minute for each of the two operations, and every "yes" is recorded and gives the owner a notice. But nothing stops it, and it goes against D6 ("whoever tries must not learn more than today").
- **Who cannot do it:** sellers and people from outside, because they do not read the audit. On the other tables a manager already reads the rows.
- **Evidence:** D4, D6, D8, D11; policies "Owners read invitations" and "Owners read seller codes"; `proleakproof` is true for `text_lt` and `text_ge`; managers read `audit_entries` and also `audit_log` directly.
- **Question:** "A manager who keeps trying to change the invitations directly in the database could look at the audit, see which attempts were recorded, and slowly discover the emails that you invited. You would get notices while it happens. What should we do?"
  - **(a)** A manager does not see their own attempts in the audit. The owner still sees and is told about all of them, and the other managers see them too. It closes this way, and changes a little the answer that managers read all of them. *(recommended)*
  - **(b)** Leave it as it is, and accept it as a risk, because every discovery gives the owner a notice.
  - **(c)** For the invitations, codes and tokens, only block changes to rows that the person cannot read, without a record. Nothing can be discovered, but the owner is not told.
- **Then:** put the choice in D4 or R1a. With (a), AC4 or AC11 must check both ways of reading, the function and the table `audit_log`.

#### C19 — LOW — correction — D11 says two things that do not agree with §2
- **Problem:**
  - D11 says that a call "aimed at no row is refused, and there is nothing to record". §2 says that with `like` or a comparison of amounts the organizations are noted "also if no row would match". So "every goal above 999999999" is recorded.
  - D11 says that an attempt belongs to "the ones of the rows that it was aimed at". In the same case, someone in two companies who aims at a product of A by part of its name is also recorded in B, where nothing matched.
- **Is D11 an honest answer to the user?** Yes, in general. The organization comes from real rows that the call went through, by id or by organization it is exact, and nobody is recorded in a company that they are not in. The case above is the exception. D11 mentions it and marks it as a technical proposal, but its example, "every goal below 100", sounds as if both companies had such goals.
- **Correction:** say it plainly in D11, such as: "When the filter is by part of a text or by an amount, the database cannot tell which rows would match without showing them to the caller. Then the attempt is recorded in every organization of the person that has hidden rows there, also if none would match." Keep "nothing to record" for when no row passes the simple comparisons. Point it out to the user with the approval, together with D17.

#### C20 — LOW — correction — R1a accepts less than what can be measured
- **Problem:** R1a says that somebody patient could measure "whether a row exists", and accepts it because "each try gives a notice". Neither is exact:
  - With `<` and `>=` between texts, dates and whole numbers, the time also tells the value, not only that the row exists. Amounts of money are safe, because they are compared after the policy.
  - A try that reaches no row leaves no record, and repeated ones within a minute add no entry (D8).
- **What lowers it:** these comparisons already run before the policies today, also when reading, so the time already tells something. The story makes the difference larger, because recording takes longer.
- **Evidence:** R1a, D8; the `explain` of C18, which uses only the policies of today.
- **Correction:** write R1a with this. The reasonable reason to accept it is that the way already exists and that insisting gives notices.

### What is good
- The policy that always answers "hidden" is simpler and safer than letting the row through: rows asked back, counts and related tables cannot show what was never reached.
- A table whose policy reads another one notes only the table that was called.
- R1b is honest about what depends on the planner, and its worst case is a record in another organization of the same person, without a leak.
- "Known limits" is now complete enough for the user to approve knowing what is not noticed.

### For the spec
- **The address of the call can be written in another way.** PostgREST 16.8 finds the table also with an encoded letter: `GET /%67oals` got the same answer as `/goals`, while an unknown table gets 404. `request.path` should have the text as it was sent (**to test**). If so, `targets` would be false, and a change of hidden rows would be refused without a record. It leaks nothing, but it is an easy way around the notice. An option that does not use the address: a `before` trigger of the statement, which runs before the rows are read, sets a value of the transaction with the table, and `targets` reads it. If it stays possible, it goes to "Known limits".
- **Filters joined by `or`:** if one part is not a simple comparison, the whole filter runs after the policy. `explain` confirms it for `period = … or target_amount < 100`. The test of R1b should have this case as one that records in both organizations.
- **Long calls:** the limit of 8 seconds of `authenticated` undoes the record. 0.7 s for 20,000 rows leaves room, but `note` should leave early for an organization that it already noted.
- **Related tables that come back to the same table,** such as goals → members → goals: **to test** that they do not note rows that the call did not aim at.
- **`note` must never raise,** also when the record fails (D13), or the error would tell that a hidden row was there.

## Round 4 — 2027-01-02 — story rev. 4

**Verdict:** GO — score 10/10
C18 to C20 are solved, and the corrections broke nothing in C1 to C17. Hiding their own attempts from a manager closes the way of C18: the audit page, the function, the table, the notice and the announcement are all covered by D4 and AC4. Three small corrections of the text are left. None changes what the story does, and they can go in together with the spec.

Checked against the migrations, the functions of the notices, the grants, the policies and the operators in the catalog of the local database, with `select` queries and `explain` only.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC4 says who finds what, and by which way of reading |
| 4 | Scope IN and OUT | Yes | |
| 5 | Dependencies | Yes | |
| 6 | Complexity | Yes | COMPLEX |
| 7 | Business value | Yes | |
| 8 | Risks | Yes | R1a now says what can be measured. What two people together can do is missing (C22) |
| 9 | Definition of done | Yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | Yes | |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 to C17 | STILL RESOLVED | The decisions and ACs listed in rounds 2 and 3 are still there. Only D4, D11, AC4 and R1a changed, and none of them takes back an earlier correction |
| C18 | RESOLVED | Answered by the user, option (a): D4, AC4. No other way to see the record was found: the ids of `audit_log` are random and not sequential, `actor_id` cannot be read by clients, and the channel of the announcements is not among the columns of `tv_settings` that clients read |
| C19 | RESOLVED | D11 says when the record is exact and when it is not, also when no row would match. One kind of filter is missing (C21). It still has to be pointed out to the user with the approval, together with D17 |
| C20 | RESOLVED | R1a: the value of texts, dates and whole numbers, not of amounts, and the reason to accept it |

### Findings

#### C21 — LOW — correction — D11 leaves out filters by role, permission, origin and kind
- **Problem:** D11 says that only filters "by part of a text or by an amount" are inexact, and that "another simple comparison" is exact. A comparison with a value of a fixed list, such as `role=eq.seller`, looks simple, but Postgres applies it after the rule that hides the row. So these attempts are also recorded in every organization of the person with hidden rows there.
- **Evidence:** `enum_eq` is not leakproof in the catalog. `explain` as `authenticated` on `memberships` puts `role = 'seller'` after `private.has_role(…)`, and `display_name = 'x'` before it. Columns of this type: `memberships.role`, `invitations.role`, `seller_permissions.permission`, `sales.source`, `calendar_dates.kind`, `organizations.currency` and `tv_settings.ranking_order`.
- **Effect:** no leak. Only someone in two organizations, with such a filter and without the organization, is recorded in both.
- **Correction:** name them in D11 and §2, such as "by part of a text, by an amount or by a value of a fixed list, such as the role". Better, say that the exact ones are ids, dates, whole numbers, yes or no, and equal or ordered texts, and that every other one is not. The test of R1b should have one of each.

#### C22 — LOW — correction — Two people together can still do what C18 describes, and no risk says so
- **Problem:** the other managers see the attempts of a manager, and managers see the ones of sellers. So a manager with the help of a seller, or of another manager, can still find out the emails of the invitations: one tries, the other reads the audit.
- **Is it acceptable?** Yes. It follows from the answer of the user, who wants the other managers to see them. It needs two accounts of the same organization, and only the owner can invite them. Every "yes" gives the owner a notice.
- **Evidence:** D4, AC4; the policies "Owners read invitations" and "Owners read seller codes".
- **Correction:** add one sentence to R1a, as accepted. Nothing else changes.

#### C23 — LOW — correction — It is not clear if D4 covers a manager who uses the TV link while signed in
- **Problem:** D1 defines an attempt as a direct call of a signed-in person, and D9 and D10 speak of "both kinds". The TV link also keeps who asked, when the person is signed in. Today a manager who does it gets the notice of their own attempt and finds it in the audit. D4 does not say if that changes.
- **Evidence:** `tv_by_link` calls `private.write_audit`, which keeps `auth.uid()`; `tv_attempts()` counts every `tv.amounts_refused`, whoever made it.
- **Correction:** say in D4 that it holds for both kinds when the person is signed in, which is the simplest rule, and that an attempt with the link without signing in goes to the owner and the managers, as today. AC16 stays true, because the answer of the link does not change.

### What is good
- D4 includes the announcement in real time, which would have told a manager the same as the audit.
- AC4 asks for a test of the page, the function and the table, and not only of the screen.
- R1a gives a real reason to accept the risk, and says what is not exposed.

### For the spec
- **Channel of the owner:** every owner and manager of an organization receives the same `attempts_channel` today, so the attempt of a manager needs another channel, which `tv_attempts()` gives only to the owner. Like the one of today, it must not be a column that clients can read. Announcing on the shared channel, also without data, would break AC4.
- **Policy of `audit_log`:** `actor_id` is null for the webhook and for the TV link, so the comparison must be `is distinct from`, or managers would stop seeing these entries. It hides only attempts: a manager still sees their own normal changes.
- **`audit_entries` and `tv_attempts` do not go through the policy,** because they run as the owner of the table. Each one needs the same condition, also in the count and in the last attempt of the notice. One helper for the three avoids a difference.
- **Dismissal:** `dismiss_tv_attempts` accepts the id of any attempt. It should accept only the ones that the person can see, so that the answer and the effect are the same as for an unknown id.
- The notes of round 3 still hold, above all the address of the call written in another way.
