# Critique — Story S5 (TV mode)

## Round 1 — 2026-12-28 — story rev. 1

**Verdict:** NO-GO — score 8/10
The story follows the user's seven answers closely, and its reading of the code is mostly right. What blocks it is R2: with amounts off, the database would still give the amounts to whoever has the link, and the user has not been asked about it. The reason given for accepting it is also incomplete. Three behaviors also need a definition before the spec: when a daily goal is reached, what happens to an open page whose viewer loses access, and which changes are announced.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | No | "Reach the goal of the day" (AC8) is not defined (C2); several decisions have no AC (C6) |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | S4a, S4b, Realtime setting (R6) |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | R2 contradicts D3 and R1, and leaves out an alternative (C1) |
| 9 | Definition of done | Yes | ACs, AC16 and the manual test |
| 10 | Aligned with the request and docs | Yes | Matches the brief and the answers, except for C1 |

### Findings

#### C1 — HIGH — user decision — With amounts off, the link still gives the amounts (R2)
- **Problem:** D3 says that Settings decides "whether amounts of money appear", and R1 says that the link "shows what the settings allow". R2 admits that whoever has the link can call the database and read the amounts of the visible parts. So this setting is enforced only in the app, while the function is open to signed-out callers. `README.md:119` states the opposite principle for such functions: "It enforces every rule by itself, because anyone can call it without the app."
- **Reach:** the caller needs the token, the project URL and the publishable key. The token is in the link. S5 opens the first browser connection to Supabase (§2, Pages), so the page itself will give the other two. AC4 passes anyway, because it only checks the page and the data sent to it.
- **The reason in R2 is incomplete:** it names only two ways out, the goal rules in SQL or an admin key. There is at least a third. With amounts off, the function can return each net and goal as a fraction of the goal, and `src/server/` keeps the rules. The spec would have to settle:
  - rounding: `shareOf` works in whole cents (`src/server/dashboard/view.ts:101-104`), so "reached" could differ at the edge of a cent;
  - sellers without a goal, and the order by net amount, which would need the position from SQL.
- **Correction:** fix R2 and R1, whatever the answer is.
- **Question for the user:** "When the settings hide the amounts, someone who has the TV link and technical knowledge could still read them from the database. Is that acceptable?"
  - (a) No: the database itself must not give amounts when they are off. More work and more tests.
  - (b) Yes: keep it as a documented limit, and say so next to the setting, not only in the README.
- With (a), add an AC: calling the function with the token and amounts off returns no amount (pgTAP).

#### C2 — MEDIUM — correction — "Reached the goal of the day" is not defined, and `describeToday` does not give it
§2 says that `describeToday` "already calculates the daily goal and its status". Its status is about the **monthly** goal (`view.ts:176-197`), and its `dailyGoal` does not match D16 and D15 in two cases:
- **Day off:** `dailyGoal` is not null. It is the goal "of the next working days" (`view.ts:234-238`). D16 says that a seller has none on a day off, so using the value as it is could celebrate a daily goal on a Sunday.
- **Monthly goal reached today:** the status becomes `reached_today` and `dailyGoal` becomes null (`view.ts:194,236`). D15 still wants the seller marked as having reached the goal of today.

The case `reopened` (the month was reached before today, and a return undid it) also has no daily goal, which D16 does not say for the company or the sellers. Add a decision with the exact rule (net of today against the goal of today, only on a working day, and what counts when the month is reached today or reopened), and list these cases in AC9.

#### C3 — MEDIUM — correction — An open page whose viewer loses access is not covered
D9 and AC5 cover only the link. AC6 covers only the moment when a member opens the page. Nothing says what an open page does when the member signs out, loses one of the two permissions, or loses both. An implementer could treat the refusal as D20 ("the last numbers stay on the screen"), which would keep numbers that the person can no longer see. Decide that a refusal is not a lost connection: the part, or all the numbers, leaves the screen at the next answer. Add it to an AC with a time limit.

#### C4 — MEDIUM — correction — The list of announced changes is incomplete
AC7 lists sales, cancellations, returns, goals, the calendar and the settings of the TV. Other writes also change the page:
- **Time zone:** `set_time_zone` updates `organizations` (`20261226120000_goals_and_settings.sql:249`), and the time zone decides `today` in the dashboard (`20261230120000_working_days.sql:325-329`).
- **A new seller:** the ranking lists every seller membership (`:397`).
- **Seller permissions:** they decide what a signed-in page shows (see C3). §2 mentions them, but D17 and AC7 do not.
- **The link:** D17 changes the channel with the link. Signed-in pages listen to the same channel, so they must also learn the new one, or they silently fall back to 60 seconds and break AC7.

For each one, say whether it is announced or waits for the 60 seconds of D18. If `organizations` gets a trigger, limit it to the columns that matter: every sale already updates `sale_count` there (`20261227120000_sales_and_permissions.sql:230-233`).

#### C5 — LOW — correction — Effects on the dashboard function and its tests are not listed
The ranking needs `net_before_today` and the calendar. If `public.dashboard` changes for that:
- `supabase/tests/dashboard.test.sql:237` fails, because it asserts "with only the ranking, there is no calendar". The exact ranking JSON at `:97` changes too.
- A seller with only `view_ranking` can also read the sales of today of each colleague through the API. D16 accepts the daily goal being visible; say that this comes with it.

The test that allows only one function for signed-out callers (`README.md:121`) also has to change. Name these in §2 or in the tasks, so that changing an existing assertion is a choice and not a surprise.

#### C6 — LOW — correction — Decisions without an AC
- D22: the full-screen button. The brief asks for "Full-screen", and no AC checks it.
- D13: the queue, and only the month being celebrated when both goals are reached.
- D14: a goal undone and reached again is not celebrated twice.
- D3 and D4: at least one part on, and the starting values.
- D6: the confirmation.
- D10: the controls of the signed-in page and the choice kept in the address.

Add them to the existing ACs or to new ones.

#### C7 — LOW — correction — Seed, new organizations and AC14
- The story does not say how existing and new organizations get their settings and channel. S4b used a trigger plus an insert for the existing ones (`20261230120000_working_days.sql:58-76`).
- The seed inserts hundreds of sales and then updates their dates. Triggers that announce each row would send a message for each one on every `db reset`. Announce once per statement, or say why not.
- The local seed data has 5 and 3 sellers, so AC14 "with more, the pages alternate" cannot be seen with it. Say how it is checked, without changing the seed totals that the tests use.

#### C8 — LOW — correction — The cookie can expire although the link does not
D6 says that a TV "should not go dark on a date nobody remembers", but D8 keeps the token in a cookie, and current browsers limit the life of a cookie (400 days in Chrome). Say that the cookie is renewed while the TV is in use.

#### C9 — LOW — correction — The first answer of a new day or month
D14 celebrates a change "from not reached to reached" that an open page sees, once per period. After midnight, the first answer of the new period can already have a goal reached, if a sale came before it. Say whether that answer celebrates or is only the starting point, like opening the page.

#### C10 — LOW — correction — Wrong lines in a citation
§2 cites `src/server/supabase/session.ts:8,40`. `PUBLIC_PATHS` is on line 7 and the comparison on line 35.

### What is good
- The answers of the user are respected: a single link, owners and managers, no control on the TV of the link, and the permissions of the person when signed in.
- Other citations that I opened are right: the dashboard function, `private.can`, `record_webhook_sale`, `token-forms.tsx`, `requireManager` and `README.md:119`.
- `realtime.send` does turn its errors into warnings, and `postgres` can run it (checked in the local database). I did not repeat the 149 ms test, because it writes.
- The channel only says that something changed, so permissions and settings are checked in one place (D17), and the 60-second check covers its failures (D18).
- D11 removes the amounts on the server instead of hiding them on the screen.
- The story avoids an admin key and new dependencies, and the tasks include rollback, generated types, docs and tests.

## Round 2 — 2026-12-28 — story rev. 2

**Verdict:** NO-GO — score 8/10
All ten findings of round 1 were addressed, and the new rules for the goal of today, lost access and announcements are clear. The remaining problems come mostly from the fix of C1. The block in the database is written only for amounts, not for a part that is turned off. The story also does not say that this block moves business rules to SQL. Finally, it does not say which view a browser with both a session and the link gets. All three are corrections to the text.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | Yes | Small gaps in C15 |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | §6.1 |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | The same rules in SQL and TypeScript are not listed (C12) |
| 9 | Definition of done | Yes | ACs, AC16 and the manual test |
| 10 | Aligned with the request and docs | No | "Sempre em ambos os lugares" is applied only to amounts (C11) |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | The user answered. D11, D24, AC4 and AC17 block amounts in the database; R2 was rewritten. The fix leads to C11, C12 and C14 |
| C2 | RESOLVED | D16 has the exact rule, including a day off, reached today and reopened; §2 explains the difference from `describeToday`; cases in AC9 |
| C3 | RESOLVED | D9 ("A refusal is never treated as a lost connection"), with time limits in AC6 |
| C4 | RESOLVED | D17 lists the time zone, members, permissions and the link; signed-in pages move to the new channel (D17, AC7); §2 has the note about `sale_count` |
| C5 | RESOLVED | §2 names the tests, D16 says that the sales of today of each seller become visible, and §5 has the task |
| C6 | RESOLVED | AC1 (confirmation), AC3 (one part, starting values), AC6 (controls, address), AC8 (queue, month only, reached again), AC14 (full screen) |
| C7 | RESOLVED | D25, one announcement for many rows (D17), temporary sellers (AC14) |
| C8 | RESOLVED | D8 renews the cookie while the TV is in use |
| C9 | RESOLVED | D14: the first answer of a new day or month does not celebrate; also in AC8 |
| C10 | RESOLVED | §2 cites `session.ts:7,35`, which is right |

### Findings

#### C11 — MEDIUM — correction — A part that is turned off is not blocked in the database
- **Problem:** the user said that the block must "sempre" be in both places. D3 lets Settings hide the ranking or the company, and not only amounts. D11, AC4 and AC17 require the block in the database only for amounts. AC3 says only what the TV "shows". A function that always returns the ranking and lets the app remove it would pass every AC, and the link would still give the names and percentages of the sellers to a direct call.
- **What to do:** in D11, say that the database does not give a part that is turned off either. Add it to AC4, or to AC3, for a direct call with the link. In D24, say whether asking for a part that is turned off can be an attempt, or whether the function has no way to ask for it.

#### C12 — MEDIUM — correction — Blocking amounts in the database moves rules to SQL, and the story does not say so
- **Problem:** with amounts off, the server cannot receive net amounts or goals. So the goal of today, "reached", the percentages and the order by net amount must be calculated in SQL. Today these rules exist only in TypeScript: `percentOf`, `rankSellers`, `shareOf` (`src/server/dashboard/view.ts`) and `workingDays` (`src/server/calendar/rules.ts`). §5 still puts the "rules for goals reached and for hiding amounts" in `src/server/tv/`, and `CLAUDE.md` says "Business rules in `src/server/`". The exception described in the README is for writes that must happen together, and this is a read.
- **Fractions are not a way out:** round 1 suggested returning each net as a fraction of the goal, and that was incomplete. An exact fraction can reveal the amounts in cents, or a divisor of them, which AC4 forbids ("nor values from which one can be calculated"). A rounded one can give a different "reached", which AC9 forbids.
- **What to do:** add a decision that accepts this exception to the project rule, with its reason. Say which rules exist in SQL, whether the TV with amounts on uses the same ones, and that percentages leave the database already rounded down to two decimals, as in `percentOf`. Add the risk of the two versions drifting apart, covered by the same fixed cases in pgTAP and Vitest. Update the tasks and the README item.

#### C13 — MEDIUM — correction — A browser with both a session and the link has no defined view
- **Problem:** D1 says that both ways open "the same page", and D8 says that the link does not change the session of someone signed in on that browser. An owner who creates the link will probably test it in their own browser. Nothing says whether they then see the view of the link (Settings decides, no controls) or their own (permissions, with controls). Two rules depend on the answer:
  - **D9 and AC6:** after signing out, all numbers must leave. If the page falls back to the cookie of the link, they stay.
  - **D24 and AC17:** the choice of a member stays in the address (D10). If the TV uses the same address, opening a member's address with "show amounts" in a browser that has only the link records an attempt. AC17 says that normal use never does.
- **What to do:** decide it. The simplest is one address for each way in, where neither falls back to the other. Add the case to AC2 or AC6. The function of the link must then also work when the browser has a session.

#### C14 — LOW — correction — "Refused and recorded" has two limits in the database
- An exception undoes everything that the call wrote, including the entry in `audit_log`. `record_webhook_sale` refuses with `raise exception` (`20261228120000_sales_webhook.sql:193`), so copying that pattern would never record an attempt. The function has to return the refusal as a result.
- PostgREST runs a function called with GET in a read-only transaction, so the record cannot be written there. This is its documented behavior; I did not test it here. The amounts are still not given, but AC17 promises a record for any direct call. Add this case to R2, or limit AC17 to calls that can write.

#### C15 — LOW — correction — Parts of the new decisions without an AC
- D24: the notice ends after 30 days or when the link changes, and shows the date of the last attempt. AC17 checks only that it appears.
- D8: the cookie is renewed while the TV is in use, and opening the link does not end the session of someone signed in.

#### C16 — LOW — correction — Anyone who knows the channel can also send to it
R6 uses public Realtime channels, where a client with the publishable key can send messages and not only listen. Whoever has the link, or was a member, can know the channel and make every open page ask the server again and again. No number leaks. Say in D17 or in the risks that a page limits how often an announcement makes it ask, within the 5 seconds of AC7.

#### C17 — LOW — user decision — Where the notice of an attempt appears
D24 shows it only in Settings and removes it after 30 days. Someone who does not open Settings in that time never sees it, and the user asked to be told ("avisar q teve a tentativa"). The story marks this as a technical proposal, so it needs a clear confirmation.
- **Question for the user:** "Where should owners and managers see that someone tried to get the amounts?"
  - (a) Only in Settings, next to the TV link.
  - (b) Also on the dashboard, for owners and managers, until someone dismisses it or the link changes.

### What is good
- D16 is now precise, and it agrees with `shareOf` and `statusOf`: what is left before today is always at least the share of today, so reaching the month also reaches the day.
- D9 and D20 separate a refusal from a lost connection, with time limits that can be tested.
- D17 covers the link change on both sides: the last announcement goes to the old channel, and signed-in pages move to the new one.
- D24 limits the records to one a minute, and AC17 protects normal use from false attempts when the settings change.
- The existing tests that will change are named with the right lines (`dashboard.test.sql:97` and `:237`).

## Round 3 — 2026-12-28 — story rev. 3

**Verdict:** GO — score 9/10
C11 to C17 are solved, and the split follows the user's answer: S5a blocks and records, S5b tells. The fixes did not create a contradiction that changes what the user gets. What remains is three LOW corrections to the wording of ACs and decisions, which can be made together with the spec.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, with the split |
| 3 | Testable ACs | No | One sentence of AC9 is false on some days (C18), and AC17 promises more than R2 (C20) |
| 4 | Scope IN and OUT | Yes | §6 describes what goes to S5b |
| 5 | Dependencies | Yes | §6.1 |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R2, R8 and R9 cover the gaps of round 2 |
| 9 | Definition of done | Yes | ACs, AC16 and the manual test |
| 10 | Aligned with the request and docs | Yes | The exception to "business rules in `src/server/`" is explicit (D26) |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C11 | RESOLVED | D11 blocks "amounts and each part" in the database; AC3 checks a direct call; D24 says that there is no way to ask for a part that is off |
| C12 | RESOLVED | D26 states the exception, its reason and its reach; D11 rounds down to two decimals; R8 and §5 have the shared cases and the README item. `public.dashboard` stays as it is, so the change of its tests named in C5 is no longer needed |
| C13 | RESOLVED | D1 ("Neither falls back to the other") and AC2 ("each address keeps its own view") |
| C14 | RESOLVED | R2 has the GET case; §7 says that the function returns the refusal. AC17 was not adjusted, see C20 |
| C15 | RESOLVED | AC2 has the renewal of the cookie and the session; the notice moved to S5b |
| C16 | RESOLVED | D17 (one request every 2 seconds, within the 5 seconds of AC7) and R9 |
| C17 | RESOLVED | The user chose the pop-up and the audit page, and then the split. §1, D24 and §6 record it, and `docs/specs/README.md` lists S5b |

### Findings

#### C18 — LOW — correction — "The seed numbers are equal to the ones of the dashboard" is not always true
AC9 asks for this without a limit, but D16 differs from the dashboard on purpose, as §2 says:
- on a day off, `describeToday` gives the goal of the next working days (`src/server/dashboard/view.ts`, comment of `dailyGoal`), and TV mode gives none;
- when the month is reached today, the dashboard has no daily goal, and TV mode has one.

The seed moves its sales to the day of the load (`scripts/generate-seed.ts:4`), so a test written as AC9 says could pass on a Monday and fail on a Sunday. Limit the sentence to the numbers that both define in the same way (net, percentage and position), and to the goal of today only on a working day with the status `open`.

#### C19 — LOW — correction — The list of D11 leaves out what the celebrations need
D11 says that without amounts there are "only" names, positions, counts, percentages and whether each goal was reached. Two other values are needed:
- **A key for each seller.** D14 compares one answer with the next one. §2 notes that the ranking has no id and that names can repeat; nothing in the database makes `display_name` unique in an organization. With the name alone, two sellers with the same name would be mixed up, and a celebration could be missed or repeated.
- **The day of the numbers.** D14 does not celebrate the first answer of a new day or month, and only the database knows the day in the time zone of the organization.

Add both to D11. The key should not be useful for anything else. It does not break AC10, which is about the channel.

#### C20 — LOW — correction — AC17 still promises a record for every direct call
AC17 says that a request made "directly to the database" is "refused and recorded". R2 accepts that a call by GET is refused without a record. Add "except the cases of R2" to AC17, so that the test does not have to prove something that the story gave up.

### What is good
- The block now applies to amounts and to parts, in the page and in the database, as the user asked, and both are checked by an AC.
- One calculation for both ways in avoids a TV that disagrees with the owner's screen, and leaves the dashboard and its tests alone.
- Two addresses also protect against false attempts: the choice that a member keeps in the address never reaches the link.
- S5a is useful without S5b: the attempts are already kept in `audit_log`, which owners and managers can read (`20261226120000_goals_and_settings.sql:380-382`), so S5b can show the ones that happened before it.
- The citations of §2 that I opened again are right, including the constraint on the author of `audit_log` (`20261228120000_sales_webhook.sql:51-53`).
