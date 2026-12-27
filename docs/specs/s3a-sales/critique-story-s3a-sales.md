# Critique — Sales, returns and seller permissions (S3a)

## Round 1 — 2026-12-26 — story rev. 1

**Verdict:** NO-GO — score 9/10

The story covers the request, the split into S3a and S3b, and the user's answers. Every `file:line` it cites is correct. Two MEDIUM findings block it: the reference number cannot be used to find a sale, which is why the user wanted it (C1), and the permanent currency lock after a canceled sale is credited to the user without proof (C2). The LOW findings are gaps in wording, risks and coverage.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | yes | Some rules are missing from them (C3, C4) |
| 4 | Scope IN and OUT | yes | §4 to §6; excluding all search causes C1 |
| 5 | Dependencies mapped | yes | S1 and S2 are merged (`855d678`) |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | no | R3 misses the reopened month (C3), and R4 is accepted for a wrong reason (C5) |
| 9 | Definition of done | yes | AC22 and the manual test |
| 10 | Aligned with the request and docs | yes | Except C1 and C2 |

### Findings

#### C1 — MEDIUM — correction — A sale cannot be found by its reference

- **Evidence:** the user was asked about a reference because, without one, only the amount, date, time and seller help to find a sale when a customer returns something. The answer was "sim, de preferencia gerada de forma automatica". D18 repeats the purpose ("easy to say and to look for"). However, §6 excludes "searching", and D24 and D25 only offer one month at a time, 50 sales per page.
- **Why it matters:** returns always happen on a later day (AC6), often in a later month. Someone who has `#1042` must guess the month and go through its pages. The reference does not do its job.
- **Fix:** add a decision, an AC and a task for opening a sale by its exact reference, in any month. A seller finds only their own sales; any other number gives the same "not found" result as one that does not exist. Keep other kinds of search out of scope.

#### C2 — MEDIUM — user decision — D20 credits the user with a permanent lock after a canceled sale

- **Evidence:** D20 says "the first sale locks the currency for good, even if it is canceled", with the source "user, 2026-12-26 (S2)" and the reason "The question the user answered in S2 already included sales". The S2 documents do not show that. S2 D8 and D12 speak only of goals, and the answer quoted in `docs/specs/s2-goals/critique-story-s2-goals.md` (C1) is "Only before the first goal; after that it is locked". In S2 D12 the user chose to unlock the currency once all goals are removed, so that a mistake can be fixed.
- **Why it matters:** a manager who notices the wrong currency at the first sale and cancels it at once can never fix it. The only way out is another organization. This is the opposite of what S2 D12 allows for goals.
- **Question for the user:** if every sale of the organization was canceled, can the currency change?
  - **A.** No, the first sale locks it for good (current D20). The history never shows an old amount in a new currency.
  - **B.** Yes, while there are no goals and every sale is canceled. A mistake can be fixed, but each sale must then keep its own currency, so that canceled ones still show the right one.
- **Then:** align D20 and AC17. If the S2 question did cover canceled sales, quoting it in D20 is enough.

#### C3 — LOW — correction — R3 hides two effects of a time zone change

- **Evidence:** R3 says that "today" can go back one day, and concludes that "a sale with a return can never be canceled, and no date moves".
- **Problem 1:** on the first day of a month, going back one day also reopens the previous month. New sales and returns would then be stored in it. This contradicts §1 ("The result of a closed month never changes") and the reason of D5. S2 R2 accepted the same effect for goals.
- **Problem 2:** "a sale with a return can never be canceled" is a rule that exists only in a risk. No decision or AC has it, so it may get no test. It also does not say whether a canceled return counts.
- **Fix:** state the reopened month in R3 as an accepted exception, and move the rule to D3 and AC5.

#### C4 — LOW — correction — Simultaneous requests are covered only for the reference number

- **Evidence:** AC3 covers two sales recorded at the same time. Nothing covers two returns of the same sale at the same time, which could each see the full amount left and together exceed it (D4, AC6). Nothing covers a first sale recorded while the currency changes (D20, AC17). S2 D14 solved this with a lock, but `private.lock_organization` refuses sellers, as §2 notes.
- **Fix:** add a decision like S2 D14: every function of this story locks before it checks. Mention both cases in AC6 and AC17.

#### C5 — LOW — correction — The reason for accepting R4 is not true

- **Evidence:** R4 accepts that a seller can guess how many sales the organization has, because "the leaderboard shows more than that". The leaderboard shows totals per seller, not the number of sales. It does not exist yet, and §2 says S4 gives it its own permission, so some sellers may never see it.
- **Why it matters:** the user decided that a seller sees only their own sales (D10). The leak is small, but it should be accepted for the real reason and be visible at approval.
- **Fix:** rewrite R4: the number reveals the approximate count, never amounts or sellers, and this is the price of a short sequential reference.

#### C6 — LOW — correction — Some behavior of the Sales page is not decided

- **Evidence:** D24 and D25 describe the lists, but not what each row shows. AC6 refuses a return "above what is left", and nothing says that the page shows what is left. No AC covers an invalid or future month in the page address, which S2 D20 settled for goals.
- **Also:** if rows show a time, sellers cannot read the time zone needed to format it (`20261226120000_goals_and_settings.sql:341-343`).
- **Fix:** list the fields of a sale (reference, day, seller, amount, amount returned or left, canceled) and of a return (day, reference of the sale, amount, canceled). Say whether a time appears. Say that an invalid or future month opens the current one.

#### C7 — LOW — correction — Decisions that do not match the ACs or earlier stories

- **AC6** refuses a return on the day of the sale. D3 and D4 do not say so. The rule follows from the user's answer ("apos o fechamento do dia, somente devolucoes"), so add it to D4. Also state its effect: a partial return on the same day means canceling the sale and recording a new one.
- **D22** lets a seller lose access to goals. This replaces S2 D3 ("Every member sees the company goal and all seller goals"), a user decision. D23 names the S2 decision it replaces; D22 should too.

#### C8 — LOW — correction — The README task is too narrow

- **Evidence:** the documentation task covers only "README features". The README section "Business rules on the server" lists the writes that are SQL functions and ends with "every change to goals and settings", which will be incomplete. The demo users table does not say which seller can cancel and return, although AC20 creates one for that purpose.
- **Fix:** add both to the task.

### What is good

- All cited lines were opened, and each says what the story claims. The five landing links are the complete list.
- §2 finds side effects that are easy to miss: Goals takes its names from `listMembers`, and hiding Members would send sellers to a 404 page.
- The map of functions answers the user's request for a report and is a clear basis for the permissions page.
- Permissions are enforced through the API, not only by hiding links (D21, D22, AC10, AC14).
- Storing the local day settles the question S2 left open, and AC9 requires tests on both sides of midnight.
- Technical proposals are marked as such, apart from C2, and S3b and S4 stay out of scope.

## Round 2 — 2026-12-26 — story rev. 2

**Verdict:** GO — score 10/10

All eight findings of round 1 are resolved, and the user answered the open question about the currency (C2). The new findings are all LOW: one missing criterion, three wordings that could mislead the spec, and one screen state that is not described. None needs a user decision, and all can be fixed while the spec is written.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | yes | The permission to record has no refusal criterion (C9) |
| 4 | Scope IN and OUT | yes | §4 to §6 |
| 5 | Dependencies mapped | yes | §6.1 |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | yes | R3 leaves out one effect (C12) |
| 9 | Definition of done | yes | AC22 and the manual test |
| 10 | Aligned with the request and docs | yes | User decisions match the answers received |

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D29 and AC23 open a sale by its exact reference in any month; the pages task includes it; §6 excludes only other kinds of search |
| C2 | RESOLVED | The question was asked again and the user chose the permanent lock. D20 has that source, and AC17 says "even a canceled one" |
| C3 | RESOLVED | R3 states that the previous month reopens. The rule about returns is in D3 and AC5, and says that only returns that count block a cancellation. See C12 for a detail lost in the rewrite |
| C4 | RESOLVED | D31, AC6 and AC17 cover simultaneous requests. See C11 for the wording |
| C5 | RESOLVED | R4 gives the real reason and says what the number does not reveal |
| C6 | RESOLVED | D30 lists the fields and excludes times; D24 and AC19 cover invalid and future months |
| C7 | RESOLVED | D4 has the same-day rule and its effect; D22 names S2 D3 |
| C8 | RESOLVED | The documentation task includes "Business rules on the server" and the demo seller |

### Findings

#### C9 — LOW — correction — No AC refuses a seller without permission to record

- **Evidence:** D11 and the map of functions make "Record own sales" a permission. AC1 covers only a seller who has it. AC2 refuses recording for someone else. AC10 covers the missing permission only for canceling and returning, and AC14 only for Goals and Members.
- **Why it matters:** of the five permissions, this is the only one with no criterion for when it is off, so it may get no test.
- **Fix:** add to AC1 or AC10: without the permission to record, the form does not appear and the API refuses, while the seller still sees their own sales (D17).

#### C10 — LOW — correction — AC12 can be read as hiding a seller's own permissions from the app

- **Evidence:** AC12 says that sellers "are refused by the API, also for their own permissions", without saying whether this means reading or changing. The app always connects as the signed-in user (`README.md`, "Row Level Security instead of filtering in the app"), and AC10 and AC14 need the seller's permissions to hide buttons and links.
- **Fix:** say that sellers cannot change any permissions, nor read those of other sellers, and that they can read their own.

#### C11 — LOW — correction — D31 does not describe the order used in S2

- **Evidence:** D31 says that every function "locks the organization before it checks anything else, as in S2 D14". S2 D14 says "After checking the caller's role, each function locks the organization row", and `private.lock_organization` does it in that order (`supabase/migrations/20261226120000_goals_and_settings.sql:81-90`).
- **Why it matters:** followed literally, D31 lets a non-member lock the row of an organization they do not belong to.
- **Fix:** write "checks that the caller is a member, then locks the organization before any other check". Permissions and amounts are then read after the lock.

#### C12 — LOW — correction — R3 no longer explains the case that D3 refers to

- **Evidence:** D3 says that its second condition "only matters after a time zone change (R3)". R3 now describes only new sales and returns in a reopened month. It does not say that, when "today" goes back one day, sales and returns of the day before can be canceled again.
- **Why it matters:** this is an exception to "The day's result is final once the day is over" (D3), on any day of the month. Without it, the condition in D3 and AC5 seems to have no purpose.
- **Fix:** add one sentence to R3: the previous day reopens too, so its sales and returns can be canceled again until local midnight, except sales with a return that counts.

#### C13 — LOW — correction — The first page of a new organization has nothing to do

- **Evidence:** AC15 sends whoever creates an organization to Sales. At that moment its only member is the owner (`20261226120000_goals_and_settings.sql:304-305`), and only sellers can be credited (D9, AC2), so the seller list is empty. Today the owner lands on Members, where the invitation form is (`src/app/org/[orgId]/members/page.tsx:49-64`).
- **Fix:** say what Sales shows when the organization has no sellers, for example a message with a link to Members instead of the form.

### What is good

- The answers to round 1 became decisions and criteria, not only notes in §7.
- D29 gives the same answer for another seller's number and for one that does not exist, so the search does not weaken D10.
- D20 and AC17 now say the same thing, with the user's explicit choice as the source.
- D4 states the practical effect of the same-day rule, which the user can check at approval.
- The CI change is recorded as outside the story, so it does not mix with its scope.
