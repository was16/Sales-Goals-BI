# Spec critique — Notice of every blocked attempt

## Round 1 — 2027-01-02 — spec rev. 1

**Verdict:** BLOCKED (weighted average 3.6) · **Conformance with the story:** CONFORMANT

The design holds on the real schema: the two barriers, the organization of the data, and the wrappers of the functions behave as §1.1 says. One line of §3.3 does not: the name of the setting that remembers a noted organization is not valid in Postgres, so a direct write that reaches a row ends in an error, and that error tells that a hidden row was there (C1). It is a small correction. Four MEDIUM findings remain: the new functions stay open to signed-out callers (C2), the database tests cannot run as planned inside one transaction (C3), the trigger of the names can run before the barrier (C4), and the sentence of the card cannot come from the texts of the audit (C5). No finding needs the user.

**How it was checked.** The migrations, the services and the catalog of the local database, read only. The SQL of §3.1 and §3.3, and the wrapper of `create_product`, were run in a throwaway Postgres 17.12 with a copy of the local schema and seed, on all 18 tables. The bodies that §3.3 only describes were written from the description. Not run: PostgREST, Kong, the other 27 wrappers, §3.4, §3.5 and the rollback as a whole.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR and nothing was invented; AC11 and D13 fail as written (C1), and one direct write escapes the record (C4) |
| Completeness | 25% | 3 | Grants of the new functions (C2), the state between tests (C3), and parts of the rollback (C7) are missing |
| Consistency | 20% | 4 | The card contradicts the texts that it says it uses (C5); small differences in lists and counts (C6, C7, C10) |
| Feasibility | 15% | 3 | The mechanism works on the real schema after C1; §5.3 does not work as planned (C3) |
| Alignment | 15% | 4 | Rules in the database and in `src/server/`, new migration, no new dependency; the explicit revoke of the project is missing (C2) |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, AC1, AC2 | FR-1, FR-2, §3.2, §3.3 | §5.1–§5.3 | Covered; C3, C4, C6 |
| D3, D12, AC12 | §3.2 "Other errors", §3.3 | §5.3, §5.5 | Covered |
| D4, AC4, AC6 | FR-6, FR-7, §3.4, §3.5 | §5.3, §5.5 | Covered |
| D5, D18, AC5 | §3.1, §3.5 | §5.3, §5.4 | Covered |
| D6, AC7 | FR-1, FR-4, §3.2, §3.6 | §5.1, §5.3 | Covered |
| D7 | §3.1 | §5.3 | Covered |
| D8, AC8 | FR-5, §3.1 | §5.3 | Covered; the test needs C3 |
| D9, AC9 | §3.4 | §5.4, §5.5 | Covered; C5 |
| D10, AC10 | §3.5 | §5.4, §5.5 | Covered |
| D11, D17, AC11 | FR-2, FR-3, §3.3 | §5.1, §5.3 | Covered, but fails as written (C1) |
| D13, AC13 | FR-5, §3.1 | §5.3 | Covered, but not for the code before `record_attempt` (C1) |
| D14, AC15 | FR-11, §3.7 | §5.3, §5.4 | Covered; C9, C12 |
| D15, AC3 | FR-8, §3.2 | §5.2, §5.4, §5.5 | Covered |
| D16, AC14 | FR-9, FR-10, §3.6 | §5.4, §5.5 | Covered |
| AC16 | CON-1, §3.5 | §5.4, §5.5 | Covered |
| AC17 | all | §5.6 | Covered |
| Phantom requirements | | | None |

Notes "For the spec" of the story critique:

| Note | In the spec |
| --- | --- |
| Condition outside `security definer` (round 1) | Yes, in `when` of the trigger |
| Large changes, long calls (rounds 2, 3) | Yes, `app.noted_<org>`, with the error of C1 |
| Two calls at once (round 2) | Yes, advisory lock |
| `PATCH` of the organization (round 2) | Yes, uses `old` |
| Inner `stable` function (round 2) | Yes |
| GraphQL (round 2) | Yes, stays off |
| Address written in another way, related tables, `or` (round 3) | Yes |
| `note` must never raise (round 3) | **No** (C1) |
| Channel of the owner, `is distinct from`, one condition for the three, dismissal (round 4) | Yes |

### Check against the code
| Claim | Result |
| --- | --- |
| 18 tables, 28 functions | Right, but `tv_by_link` is in neither list of §3.2 (C6) |
| Moving a function keeps its body working | Right. The bodies qualify parameters by the function name, which does not change, and no function calls a public one |
| `when (current_user = 'authenticated')` | Right on the real tables. The functions run as `postgres` |
| Organization of the data | Right, after C1. Someone who manages B and sells in A: goals of A noted only A, goals of B only B, and a filter by amount only A, which has the hidden rows |
| Own visible rows that the filter does not match | Right: no record. Postgres puts the policy of today before the new one in the `or` |
| Policies that read other tables (`sale_items`, `sale_return_items`) | Right, only the table that was called |
| Second barrier with `refuse_row` off | Right for insert, update and delete on `goals`: `42501` |
| Constraints and keys of `audit_log` | Right. An unknown organization fails on the foreign key and is caught. Signed out fails on `audit_log_has_an_author` and is caught |
| Locks of the inner function | Right: they end with the subtransaction, and the record only needs a compatible lock |
| Plans of normal readings | The same plans, with a much higher estimated cost (C11) |
| postgrest-js | Right: a body with `code` and a status that is not 2xx becomes `error` (`node_modules/@supabase/postgrest-js/src/PostgrestBuilder.ts`, the branch of `!res.ok`) |
| `.single()` on a function that refuses | Right: only `get_company_details` (`src/server/organizations/service.ts:129`) |
| Callers that expect `42501` | Sales, products, dashboard and TV mode. They keep working with the new error |
| Generated types | Only `public` is exposed (`supabase/config.jsonc:15`), so the moved functions do not appear twice |

### Findings

#### C1 — HIGH (Feasibility, approach works; Security) — correction — A direct write that reaches a row ends in an error, which tells that it exists
§3.3 remembers each noted organization with `set_config('app.noted_<org>', '1', true)`. An id has hyphens, and Postgres refuses them in the name of a setting. On the real schema, as a seller:

- change of a hidden goal → `ERROR: invalid configuration parameter name "app.noted_36f17f3e-…"`, and nothing is recorded;
- the same change with an organization without rows → no error, status 403.

The answer differs exactly when a hidden row matches, which AC11 and D13 forbid, and its text has the id of the organization. The call is outside the `exception` block of `record_attempt`, so nothing catches it.

**Correction:** remove the hyphens (`replace(org::text, '-', '')`), which worked for every case tried. Write the bodies of `refuse_write`, `refuse_row`, `note_hidden` and `note_organization` in the spec, as they were tried, because this is the part where a detail opens a leak. Put everything that `note_organization` does inside a block that catches errors, as round 3 of the story critique asked.

#### C2 — MEDIUM (Alignment, patterns; Security) — correction — The new functions stay open to signed-out callers
§3.2 takes the grant from the function that moves, but says nothing about the public one that replaces it. The default privileges of the project give `execute` on a new function of `public` to `anon`, and Postgres gives it to everyone. Confirmed: the new `create_product` has `anon=X`, and `anon` gets the 403 of the wrapper instead of "permission denied". The new functions of `private`, `record_attempt` included, also start with `execute` for everyone. Nothing is exposed today, because each function checks the person, but the rule of the project is an explicit revoke, and `supabase/tests/tenant_isolation.test.sql:349-354` requires exactly two functions for `anon`.

**Correction:** add to §3.2 `revoke execute … from public, anon, authenticated` and the grant to `authenticated` for each public function, and to §3.1 and §3.3 the revoke for each private one, with the list of the ones that `authenticated` needs (`note_hidden`, `note_organization`, `refuse`, and the condition of the policy of `audit_log`).

#### C3 — MEDIUM (Feasibility; Completeness, tests) — correction — The database tests share one transaction, and the mechanism keeps state in it
Each pgTAP file is one transaction. In production each call has its own, so this only affects the tests, but it affects most of §5.2 and §5.3:

- `now()` does not move, so the limit of 10 a minute stops the records. 28 different functions in one transaction gave 10 entries. §5.3 expects one for each of the 28 functions and 54 writes, for each person.
- `app.noted_<org>` stays set. A second direct write, on another table, was refused without a record.
- `app.direct_write` stays set, so later readings of that table also note hidden rows.
- `response.status` stays 403, so `pg_temp.refused()` would be true for a call that was **not** refused. This one can hide a real failure.

**Correction:** the helper clears `response.status`, `response.headers`, `app.direct_write` and the `app.noted_*` settings before each statement, and the tests move or delete the previous entries between cases. Say also how the helper checks that "nothing changed".

#### C4 — MEDIUM (Accuracy, requirement covered) — correction — The trigger of the names can refuse before the barrier, without a record
The triggers of §3.7 run `before insert or update` on `memberships` and `organizations`, like `refuse_row`, and Postgres runs them in the order of their names. With a name such as `check_visible_name`, which comes before `refuse_row`, a seller who sends an invisible `display_name` for their own row got `SG045`, and nothing was recorded. AC1 and AC2 ask for 403 and a record, and the "Known limits" of the story do not have this case. It leaks nothing: a hidden row never reaches the trigger.

**Correction:** give these triggers a `when` that leaves out `authenticated`, or a name that comes after `refuse_row`, and add the case to §5.3.

#### C5 — MEDIUM (Consistency, contradiction) — correction — The sentence of the card cannot be the one of the audit
§3.4 says that the service makes the sentence "with the texts of the audit", and that `Notice` gets `text`. The sentences of §3.5 have no author and no organization ("Tried to create a product. It was blocked."), because the audit shows the author beside them. The card of §3.4 has both inside the sentence, in bold ("**Carlos Lima** tried to create a product in **Aurora**. It was blocked."), which one string cannot carry. Joining pieces also gives "directly in the database in Aurora", and the Portuguese one needs its own order.

**Correction:** choose one. For example, the card shows the name and the organization as its own line, and the sentence of the audit below. Or `src/texts/audit.ts` keeps, for each target, only the action ("create a product"), and the audit and the card have one sentence each around it. Write the fields of `Notice`, and the texts for someone outside and for the operations on tables, in both languages.

#### C6 — LOW (Consistency) — correction — `tv_by_link` is in neither list of functions
`authenticated` can execute it (`supabase/migrations/20261231120000_tv_mode.sql:519`), so the test of the catalog of §5.3 would fail. Add it to the list with reasons: it records its own attempts.

#### C7 — LOW (Completeness) — correction — The rollback misses some parts
- Step 2 says "the 26 that existed", but `dismiss_attempts` is one of them and did not exist with that name. It is 25.
- `audit_log_refusals_idx` and the trigger `announce_attempt`, whose `when` changes, are not named.

The comparison of the catalog that §3.8 asks for would find them.

#### C8 — LOW (Completeness, files) — correction — The test against fixed texts refuses `"X-Refusal"`
`tests/texts.test.ts` takes "Refusal" for a text for people, and only leaves out `Cache-Control`, `Referrer-Policy` and `Content-Type`. Use `"x-refusal"` in `refusal.ts`, which the test accepts and which means the same, or list the test in §3.9. §3.9 also calls the unit tests "new", but the ones of notices, audit, sales, invitations, organizations and profile change.

#### C9 — LOW (Completeness) — correction — `SG045` does not say which name
Creating an organization sends two names, and both triggers raise the same code, so `settingsError` cannot choose the field. Send the field in `detail`, as `SG028` does with `hint`.

#### C10 — LOW (Consistency) — correction — Small points of the SQL
- §3.1 says that a null organization "returns at the start". The code has no such return. The insert fails and is caught, so only the text is wrong.
- An insert with `on conflict do update` is recorded as `update`, because both triggers of the statement run. Confirmed on `products`. Accept it in the text, or keep the first operation.
- One call that notes two organizations takes two locks, in the order of the rows. Two calls of the same person at once can block each other, and one loses a record. The answer does not change.
- `when others` does not catch the limit of time of the call, so a call that waits 8 seconds answers with another error. Say it in the risks.

#### C11 — LOW (Accuracy, NFR-1) — correction — The cost can turn on JIT, and the seed will not show it
With 24,000 sales in one organization, the plans and the times stayed the same, but the estimated cost of a count went from 13,316 to 74,132. JIT is on, with a limit of 100,000, which a larger organization would pass, and compiling adds time to each reading. §6 compares times with the seed, which has 644 sales. Compare the estimated costs too, or try a lower cost: it only has to be above the one of the comparisons.

#### C12 — LOW (Accuracy) — correction — Four invisible characters are missing
`U+1BCA0–1BCA3` are invisible by the Unicode standard ("default ignorable") and are not in the list of §3.7. It has every other one of that property, and all the spaces. The expression was tried in Postgres with `José`, `李雷`, a name with an emoji and four invisible ones, with the right answers.

#### C13 — LOW (Completeness, risks) — correction — The migration and the app depend on each other
Between the migration and the deploy, the app of today takes a refusal for a success, and `/notices` calls functions that are gone. Say in §6 that both go together, in which order, and what people see in between.

### Security
- **Leak of hidden rows:** C1. After its correction, every direct write tried on the real schema with both barriers on gave status 403, except the case of C4, with and without a hidden row.
- **Grants:** C2. The new privileges on tables go only to `authenticated`, and the second barrier refuses without the first. `owner_channel` is not readable, because `tv_settings` has grants by column.
- **Functions:** the ones shown have an empty `search_path`. The described ones need it too, and `security definer` in `note_organization` and `note_hidden`.
- **Someone outside:** the entry has no id or name, and `actor_id` stays without a grant.
- **Own attempts of a manager:** covered in the page, the function, the table, the notice and the announcement.
- No service role key, no secret, no new dependency, and the webhook does not change.

### What is good
- §1.1 separates what was tried from what was not, and §5.1 tries the rest before anything else.
- Keeping each function as it is, and answering in a thin layer, leaves the rules of today untouched.
- The list of tables and functions is checked against the catalog, so a new one cannot be forgotten.
- One place in the app turns a refusal into the error of today, so the services do not change.
- Creating an invitation becomes one step, and can no longer remove the old one and fail before the new one.

## Round 2 — 2027-01-02 — spec rev. 2

**Verdict:** BLOCKED (weighted average 4.0) · **Conformance with the story:** CONFORMANT

C1 to C13 are solved. The whole migration was written from the spec and run on the real schema, and the parts that round 1 left out behave as described, also through PostgREST. One expression of §3.3 does not do what the text says: while nobody has written directly, `note_hidden` runs on every normal reading, for each hidden row (C14). With 20,000 more sales, the list of a seller ends in a timeout. The correction is one `coalesce`, and it was tried. The other four findings are LOW, and no finding needs the user.

**How it was checked.** In throwaway containers with Postgres 17.12 and PostgREST 16.8, and a copy of the local schema and seed: the SQL of §3.1 and §3.3 as written, the wrappers of the 28 functions, §3.4, §3.5 and §3.7 written from the description, the helpers of §5.2, and the rollback of §3.8 in its order. Not run: Kong, Realtime (only the function that sends was replaced), the application, and the existing pgTAP files with the new helper. `requireOrganization`, the services and the texts were read.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC is covered and nothing was invented; NFR-1 fails as written (C14) |
| Completeness | 25% | 4 | The described parts are enough to implement; `attempts()` misses one column (C16) and one rule (C17) |
| Consistency | 20% | 4 | "`note_hidden` does not run" is not true (C14), one time is far from the real one (C15), and one test contradicts a known limit (C18) |
| Feasibility | 15% | 3 | Everything else works on the real schema and through the API; reading needs C14 |
| Alignment | 15% | 5 | Explicit grants, empty `search_path`, rules in the database and in `src/server/`, new migration, no new dependency |

### Traceability (story → spec → test)
The table of round 1 stays, with these changes:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, AC1, AC2 | FR-1, FR-2, §3.2, §3.3 | §5.1–§5.3 | Covered; C18 |
| AC3, R4 | NFR-1, §3.3 | §5.1, §6 | Covered, but reading gets slower as written (C14) |
| D4, D5, AC4, AC5 | §3.4, §3.5 | §5.3, §5.5 | Covered; C17 |
| D9, AC9 | §3.4 | §5.4, §5.5 | Covered; C16 |
| D11, AC11, D13, AC13 | §3.1, §3.3 | §5.1, §5.3 | Covered; C15 |
| D14, AC15 | §3.7 | §5.3, §5.4 | Covered |
| Phantom requirements | | | None |

### Check against the code
| Claim | Result |
| --- | --- |
| Functions that return tables | Right. `get_company_details` refused: 403, `x-refusal: 42501` and one row of nulls, also with `.single()`, and the attempt is recorded. `audit_entries` refused: 403 and `[]`, recorded |
| Scalars and `jsonb` | Right: `get_time_zone`, `dashboard`, `tv` and `record_sale` give 403 and `null`, recorded. Permitted calls of `get_company_details`, `audit_entries` and `dashboard` answer 200 |
| `dashboard` with `GET` | Right: permitted answers 200; refused answers 403 without a record |
| `SG008` | Right: `cancel_sale` with a sale of another seller and with an unknown id gave the same status (400), headers and empty body. Only the first was recorded. `return_sale` and `cancel_return` too, in SQL. `SG008` is only raised by `writable_sale`, so a sale or return that was already canceled is not an attempt |
| Unknown organization, or a person without an account | Right: same 403, nothing recorded |
| Invitations | Right: creating twice replaces the open one, revoking works, no entry is left; a manager is refused and recorded |
| Notices by role | Right: an attempt of the manager counts only for the owner, and the manager does not find it in `attempts()`, `audit_entries` or the table. A dismissal changes only who dismissed |
| TV link, signed in | Right for a manager and for someone outside, who stays outside after joining. This needs C17 |
| Names | Right: `SG045` with the column in `detail`, for both names. A direct write with an invisible name gives 403 and is recorded. A sale count changes in an organization with a blank name |
| Helper of §5.2 | Right: true for a refused call, false for a permitted one right after it. 50 of the 54 writes were true, without touching any other data, and the other four are C18. Of the 50, 47 left an entry: inserting an organization has none to record it in, and the seed has no invitation to change or delete |
| Grants | Right: `anon` executes only `record_webhook_sale` and `tv_by_link`. In `private`, `authenticated` gets the four new functions of §3.1, besides the ones of today |
| Rollback | Right: in the order of §3.8 it gave the same grants, triggers, policies, indexes and functions. Four recreated functions differ in the hash of their text, which comes from the line endings of the files on Windows, so compare the catalog without `\r` |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.3; no error through the API, with and without hidden rows |
| C2 | RESOLVED | "Grants" in §3.1; checked in the catalog |
| C3 | RESOLVED | §5.2; the helper was tried |
| C4 | RESOLVED | `when (current_user <> 'authenticated')` in §3.7; 403 and recorded |
| C5 | RESOLVED | §3.4; the texts for the author exist (`src/texts/audit.ts:45-46,167-168`). C16 remains |
| C6 | RESOLVED | §3.2 |
| C7 | RESOLVED | §3.8; run in its order |
| C8 | RESOLVED | §3.6, §3.9 |
| C9 | RESOLVED | §3.7 |
| C10 | RESOLVED | §3.1, §3.3, §6 |
| C11 | RESOLVED | Cost 100, and §5.1 compares the estimated costs |
| C12 | RESOLVED | §3.7 |
| C13 | RESOLVED | §6 |

### Findings

#### C14 — HIGH (Feasibility, approach works; Accuracy, NFR-1) — correction — Every normal reading runs `note_hidden` for each hidden row
The policy of §3.3 is `current_setting('app.direct_write', true) = 'goals' and private.note_hidden(organization_id)`. Before the first direct write of a connection, the setting does not exist and the first part is null, not false. Postgres stops an `and` only at false, so it goes on to `note_hidden`. There, `app.direct_call` does not exist either, so `note_organization` fails, is caught, writes a warning in the log of the server, and undoes the mark that the organization was noted. The next hidden row starts again. Nothing is recorded, but §3.3 says "Without a direct write, `note_hidden` does not run", and that is the normal state of the connections of the app.

Measured as a seller who counts the sales:

| | As written | With the setting empty, or corrected |
| --- | --- | --- |
| Seed, 570 hidden rows | 169 ms | 20 ms |
| 20,000 more sales, in SQL | 6.5 s | 0.5 to 0.6 s |
| The same, through PostgREST | **500, "statement timeout", after 8 s** | 206 in 0.5 s |
| Warnings in the log, for two requests | 37,826 | 0 |

It affects every reading by someone with hidden rows, which is every seller. After a direct write, the connection keeps the setting as empty text and the problem disappears, so a measure taken after one does not show it.

**Correction:** `coalesce(current_setting('app.direct_write', true), '') = 'goals' and …`, applied to the 18 tables. Reading the sales gave no warning and the times of the right column, and the direct changes tried after it were still refused and recorded. The sentence of §3.3 is then true. In §5.1, compare the times on a **new** connection, and in §5.3 add a reading by a seller with the setting absent that does not run `note_hidden`.

#### C15 — LOW (Consistency; Completeness, risks) — correction — 20,000 hidden rows take seconds, and not 0.17 s
On the real schema, a direct change by a seller over 20,000 hidden sales took 4.0 to 4.2 s, in a container where reading the same rows takes 0.5 s. §1.1 and §6 say 0.17 s. At about twice as many rows it would pass the 8 seconds, and the answer would be an error without a record. The change is still refused. Most of the time is `note_hidden` asking `is_member` again for each row of an organization that is already noted.

**Correction:** in `note_hidden`, check first whether `app.noted_<org>` is `1`. Tried: 1.0 s. Correct the number in §1.1 and §6.

#### C16 — LOW (Completeness) — correction — `attempts()` does not give the action
§3.4 lists the id, day, time, `payload`, author kind and author name. The functions of `src/server/audit/view.ts` choose the sentence by `action`, which is not there. An attempt of the TV link has an empty `payload`. **Correction:** add `action` to the columns of the last one.

#### C17 — LOW (Completeness) — correction — The role in an attempt of the TV link needs the rule of §3.5
§3.4 takes the role "from the membership of `actor_id`". Someone outside who uses the TV link and later joins as a manager would then count as a manager, and the attempt would leave the notices of the other managers, against D5 ("whether they were a member at that moment"). **Correction:** use only a membership that is not newer than the entry, as §3.5 does for the author. Tried, with the right result.

#### C18 — LOW (Consistency, tests) — correction — Two details of the tests
- §5.3 expects one entry for the three operations on every table. In `goal_versions` and `attempt_dismissals`, a change or deletion with a filter raises "permission denied", as the "Known limits" of the story say. Write these four cases as an exception that is expected.
- The helper moves the entries two minutes back. Only `audit.test.sql` gives its memberships a date; in the other files they start at `now()`, so the moved entries become older than the membership, and §3.5 shows their author as someone outside. Give the memberships an older date in the tests that check the author. The statement also has to run outside `security definer`, or the triggers do not fire; only the cleaning needs it.

### Security
- **Leak of hidden rows:** none found. With `return=representation` and the count, a change gave the same status, `Content-Range` and body (`[]`) with and without hidden rows that match.
- **Own attempts of a manager:** hidden in the three ways of reading.
- **`owner_channel`:** not readable, also by the owner: "permission denied".
- **Error of `create_invitation`:** a role that the table refuses returns the row in `details`, only to the owner who sent it. The app never sends one.
- No service role key, no secret, no new dependency. `record_webhook_sale` and `tv_by_link` do not change.

### What is good
- The descriptions of §3.2, §3.4, §3.5 and §3.7 were enough to write the whole migration, and it applied the first time.
- The wrappers need no change in the functions of today, and the answers through the API are the ones of §1.1.
- The helper of §5.2 finds a refusal without hiding a failure.
- The rollback has the right order, including the grants by column of `invitations`.

## Round 3 — 2027-01-02 — spec rev. 3

**Verdict:** APPROVED (weighted average 4.6) · **Conformance with the story:** CONFORMANT

C14 to C18 are solved, and their corrections broke nothing in C1 to C13. The SQL of §3.3 was taken from the spec by a script and run as it is. Reading on a new connection never runs `note_hidden`, and a direct change over 20,000 hidden rows takes about 1 second. No pair told whether a hidden row was there. Three LOW findings remain, about the tests and the text. None changes the migration, and no finding needs the user.

**How it was checked.** In throwaway containers with Postgres 17.12 and PostgREST 16.8, and a copy of the local schema and seed: §3.1, §3.3 on the 18 tables, and the wrapper of `create_product`. A seller of the seed was added to the second organization. Not run again: the other wrappers, §3.4, §3.5, §3.7 and the rollback, which round 2 ran. Their changes in rev. 3 (C16, C17) were checked by reading. Not run in any round: Kong, Realtime and the application.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, nothing was invented, and NFR-1 now holds |
| Completeness | 25% | 4 | The tests need data and cases that the text does not name (C19), and one file is missing (C21) |
| Consistency | 20% | 4 | §1.1 still says that parts were not tried (C20), and one line of §5.3 is wider than the code (C19) |
| Feasibility | 15% | 5 | The SQL works as written on the real schema and through the API |
| Alignment | 15% | 5 | Explicit grants, empty `search_path`, rules in the database and in `src/server/`, new migration, no new dependency |

### Traceability (story → spec → test)
The tables of rounds 1 and 2 stay, with these changes:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| AC3, R4 | NFR-1, §3.3 | §5.1, §5.3, §6 | Covered |
| D1, D2, AC1, AC2 | FR-1, FR-2, §3.2, §3.3 | §5.1–§5.3 | Covered; C19 |
| D4, D5, AC4, AC5 | §3.4, §3.5 | §5.3, §5.5 | Covered |
| D9, AC9 | §3.4 | §5.4, §5.5 | Covered |
| D11, AC11, D13, AC13 | §3.1, §3.3 | §5.1, §5.3 | Covered; C19 |
| D14, AC15 | §3.7 | §5.3, §5.4 | Covered; C21 |
| Phantom requirements | | | None |

### Check against the code
| Claim | Result |
| --- | --- |
| The SQL of §3.1 and §3.3 applies as written | Right, on the 18 tables. The 18 policies have the `coalesce` |
| Without a direct write, `note_hidden` does not run | Right. On a new connection, four readings of the sales by a seller: 0 calls of `note_hidden` and 0 warnings |
| Reading the seed on a new connection | Right: 27 to 81 ms through PostgREST, 570 hidden rows |
| Reading with 20,000 more hidden sales | 0.46 to 0.51 s, where rev. 2 ended in a timeout. Estimated cost 16,117, far from the 100,000 of JIT |
| A direct change over 20,000 hidden rows takes 1.0 s | Right: 0.9 to 1.2 s for a change and a deletion, by organization and by amount, recorded once. With 50,000 rows, 2.7 s |
| The same over rows of an organization that is not theirs | 1.0 s with 50,000 rows. Refused, and nothing is recorded there (D17) |
| Hidden row that matches and none give the same answer | Right: 162 pairs on `sales`, `sale_items`, `products`, `memberships`, `calendar_dates` and `audit_log`, all equal in status, headers and body. They cover the id, `like` ending in a backslash, filters joined by `or`, related tables (except on `audit_log` and `sale_items`), a value of the wrong type, and the rows and the count asked back |
| Organization of the data | Right: by id, by organization, by `or` and by amount, only the one of the rows. With one id of each, both |
| Insert in every table | Right: 403 in the 18. All but `organizations` left one entry, as the story says |
| Second barrier, with both triggers off | Right on `goals`: insert, update and delete by a seller, and update and delete by the owner, raise an error |
| Wrapper of `create_product` | Right: 403, `x-refusal: 42501`, recorded and no product. An organization that does not exist gives the same answer, without an entry |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 to C13 | RESOLVED | No regression. `note_hidden` reads the setting inside its `exception` block, and the name has no hyphens (C1). The grants are the same (C2) |
| C14 | RESOLVED | §3.3; measured on a new connection, above. §5.1, §5.3 and §6 keep it from coming back |
| C15 | RESOLVED | `note_hidden` leaves early; the time of §1.1 and §6 was confirmed |
| C16 | RESOLVED | `action` is in the columns of `attempts()` in §3.4 |
| C17 | RESOLVED | §3.4 uses a membership that is not newer than the entry, like §3.5 |
| C18 | RESOLVED | §5.2 (older memberships) and §5.3 (`goal_versions`, `attempt_dismissals`) |

### Findings

#### C19 — LOW (Completeness, tests; Consistency) — correction — Some tests need data and cases that §5.1 and §5.3 do not name
As written, a few of them would fail on a right implementation, or pass without testing anything:

- **§5.3, "one entry" for every table.** Inserting an organization leaves none, as §3.3 and AC2 say. A change or deletion by someone outside leaves none either (D17). Only the two tables that no client can read are named as exceptions.
- **§5.3, every function "as seller".** With the default permissions, `dashboard` and `tv` answer a seller, and `record_sale` goes on to the rules of the sale. They refuse only without the permissions, so the test has to remove them first.
- **§5.1, pairs for each table.** In the seed, `audit_log`, `invitations`, `webhook_tokens` and `attempt_dismissals` are empty, and nobody is in two organizations. Without new rows, the pairs compare nothing with nothing.
- **§5.1, hidden rows.** A seller reads the products and their own sales. For a row that the person can read, a filter that fails answers 400 and not 403. This tells nothing new, but it looks like a leak. The script has to confirm first that the row is hidden.

**Correction:** name these cases in §5.1 and §5.3, and say that the script of §5.1 creates its rows and that `supabase db reset` comes after it.

#### C20 — LOW (Consistency) — correction — §1.1 still says that parts were not tried
"Not tried yet […]: PostgREST and Kong with the real schema, the other functions of §3.2, and §3.4 to §3.7". The row about 20,000 rows of the same section says "real schema, through PostgREST", and round 2 ran the 28 wrappers and the database part of §3.4, §3.5 and §3.7. **Correction:** leave only what was not tried: Kong, Realtime, the application (§3.6 and its parts of §3.4, §3.5 and §3.7), and the existing pgTAP files with the new helper.

#### C21 — LOW (Completeness, files) — correction — The invitation needs its action to show `SG045`
§3.7 shows the message on the field also when an invitation is accepted. `acceptInvitationAction` (`src/server/invitations/actions.ts`) sends any problem to the page of the invitation, and cannot return an error of a field. The file is not in §3.9. It only matters if the page and the database ever disagree, because `nameSchema` refuses first. **Correction:** add the file to §3.9.

### Security
- **Leak of hidden rows:** none found in the 162 pairs. Leaving early in `note_hidden` changes only the time, and only for an organization that the same call already noted.
- **Rows of other organizations:** a change without an organization in the filter reaches them, is refused, and notes only the organizations of the person.
- **Grants, channels and own attempts of a manager:** nothing changed since round 2.
- No service role key, no secret, no new dependency.

### What is good
- The SQL of the spec ran without one edit, so the implementation can copy it.
- §6 says why a new connection matters when measuring, which is how C14 stayed hidden.
- The correction of C15 is small, and its new number was confirmed.
