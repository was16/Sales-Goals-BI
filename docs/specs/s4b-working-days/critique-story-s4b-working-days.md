# Critique — Working days and daily goal (S4b)

## Round 1 — 2026-12-27 — story rev. 1

**Verdict:** NO-GO — score 8/10

The story follows the brief and all the user's answers, and the main formulas (D7, D8, D12, D13) are correct. Two MEDIUM corrections block it. D16 does not say where the even pace starts when a goal is set during the month, and it contradicts AC12 when a goal is lowered (C1). The cards have no rule for a goal reached today, which is what the demo shows if it is loaded today (C2). The other findings are LOW, and one of them is a question for the user (C3).

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | no | AC12 contradicts D16 (C1); AC9 misses a case (C2); AC7 fails by a cent (C6) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S4a is merged |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | no | The reason in R2 is wrong for the even pace (C5) |
| 9 | Definition of done | yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | yes | |

### Findings

#### C1 — MEDIUM — correction — The even pace is undefined when a goal is set during the month, and falls when a goal is lowered

- **Evidence:** D16 says that after a change "the line keeps its past points and goes from there, in equal steps, to the current goal". AC8 includes "a goal set, changed or removed during the month". AC12 says "The even pace grows only on working days". Examples with 20 working days:
  - **Goal set.** There is no goal until working day 10, and the net is 45,000. A goal of 100,000 is set on working day 11. There are no past points to go from. Starting at zero, the line rises 10,000 per day and shows 10,000 on day 11, although the team already has 45,000 and its daily goal is 5,500.
  - **Goal lowered.** With a goal of 100,000, the line is at 70,000 after working day 14. The goal then changes to 60,000. The line must fall from 70,000 to 60,000 in 6 steps, so it does not grow.
  - **Goal removed.** D16 does not say that the line stops. If a goal is set again two days later, the starting point is again undefined.
- **Fix:** state the starting point when the day before has no pace. The net at the end of the day before is one option: in the first example, the steps then equal the daily goal of 5,500. State also that the line stops when the goal is removed, and that it can fall when the goal is lowered. Change AC12 to "changes only on working days", and add these three cases to it.

#### C2 — MEDIUM — correction — No rule for a goal reached today, and the card then contradicts itself

- **Evidence:** D11 and AC9 only cover a goal "reached before today". D7 and D8 use what was left at the start of today, but `ProgressCard` compares the goal with the net of now (`src/app/org/[orgId]/dashboard/progress-card.tsx:59-69`). The demo shows the problem. I calculated these numbers from `supabase/seed.sql` for a load on 2026-12-27, a Sunday, which is a day off for Harbor (D21):

  | Harbor Sports, company, December | Amount |
  | --- | --- |
  | Goal | 100,000.00 |
  | Net until yesterday | 96,895.32 |
  | Net of today | 3,216.81 |
  | Net now | 100,112.13 |

  The card would say "Goal reached, $112.13 above the goal". It would also show a daily goal of $776.17 for the next working days (3,104.68 divided by 4).
- **Fix:** add the case "reached today" to D11 and AC9, for a working day and for a day off. For example, the card says that the goal of the month is reached, and shows no goal for the next days. Decide also what the marks of the coming days show in the chart (D15). AC6 may need the same exception.

#### C3 — LOW — user decision — The Company card shows today's sales to sellers who have Charts off

- **Evidence:** D11 adds "the net of today" to the Company card. Sales per day belong to the Charts permission, "Company sales per day, and the total against the goal", while Company progress is "The company total and goal" (`src/lib/permissions.ts`). D18 says that the new numbers "come from numbers that the person already sees", and AC13 promises no net of a hidden part. The impact is small, because someone who looks at the total twice can already work out the difference.
- **Question for the user:** "A seller who sees Company progress but not Charts will now see how much the company sold today. Is that fine?" Options: (a) yes, and the note of that permission says so (recommended); (b) no, the Company card shows today's sales only to whoever also has Charts.
- **Fix, in both cases:** correct the reason in D18.

#### C4 — LOW — correction — Nothing says who can read the history of the goals

- **Evidence:** D19 creates a history of the monthly goals. AC3 covers writes, isolation between organizations, and the calendar settings. AC13 covers only the dashboard function. Today, reading `goals` needs the `view_goals` permission (`supabase/migrations/20261227120000_sales_and_permissions.sql`, policy "Members with permission read goals"). A history that any member can read would show past and future goals to a seller who has Goals off.
- **Fix:** say in D18 or D19 that clients cannot read the history directly, or that it follows `view_goals`. Add it to AC3.

#### C5 — LOW — correction — R2 is wrong: a number already on the page does change

- **Evidence:** R2 says "nobody sees a number change". That is true for the daily goal, but the even pace is already published, in the chart and in its table, over all days of the month (`src/server/dashboard/view.ts:105-106`). With D16 it changes in past months too. For a goal of 175,000 in December 2026, the pace on the 15th goes from 84,677.42 (15 of 31 days) to 83,695.65 (11 of 23 working days, Monday to Friday).
- **Fix:** say so in R2 and D16. It follows from the default that the user chose, so it needs no new question.

#### C6 — LOW — correction — AC7 is not always true, because of the cents and of days off

- **Evidence:** with 100.00 left and 3 working days, D8 gives 33.34, 33.33 and 33.33. If the team sells 33.33, one cent below its goal, 66.67 is left for 2 days and the next goal is 33.34. It is equal, not higher. A sale on a day off in between (D9) can also make the next goal lower after a bad day.
- **Fix:** limit AC7 to consecutive working days without other changes, and allow a difference of one cent.

#### C7 — LOW — correction — The forecast does not say whether sales on days off enter the average

- **Evidence:** D12 says "the average net per working day until yesterday", and D13 adds "that average" to the net until yesterday. Take 10 working days passed and 10 left, with 50,000 sold on working days and 5,000 on days off. The forecast is 110,000 if the average uses the whole net, and 105,000 if it uses only the net of working days. The demo has sales on days off (D21), so the choice is visible.
- **Fix:** define the average in D12. The whole net divided by the working days passed matches D9, where those sales count in every total.

#### C8 — LOW — correction — Some rules are only in an AC or only in a risk

- **Evidence:**
  - AC2 refuses "a date after 2099" and a name that is "too long". No decision sets these limits, and the maximum length is missing.
  - R3 says that, after a time zone change, "the change made last wins from today on". This needs its own handling: a version dated tomorrow would otherwise replace a newer one dated today. No AC tests it.
- **Fix:** put the limits in D2, and add the case of R3 to AC8.

#### C9 — LOW — correction — The list does not say what happens to dates that have passed

- **Evidence:** D5 refuses a date before today, and D4 applies a yearly date from its first date on. On 2026-12-27, a manager who adds Christmas as a yearly day off must type 2027-12-25, because 2026-12-25 is refused. The story also does not say whether single dates that have passed stay in the list or can be removed.
- **Fix:** make the message for a past date tell the person to use the next occurrence. Decide whether past single dates are shown.

#### C10 — LOW — correction — It is unclear since when the seeded calendar applies, and how direct inserts get a history

- **Evidence:** D21 says "The seeded calendar and goals count from the start of each month". That works for goals, which belong to a month, but the calendar belongs to the organization. The page also shows November, so Aurora's Saturdays must apply there too. The seed inserts goals directly (`scripts/generate-seed.ts:234-238`), and so does `supabase/tests/dashboard.test.sql:80`. These goals do not go through `set_goal`, and §2 mentions direct inserts only for organizations.
- **Fix:** give the start of the seeded calendar, for example the creation of the organization. State that a goal inserted directly also has a history, or that the seed and the tests insert it.

#### C11 — LOW — correction — A wrong reference in §2

- **Evidence:** §2 cites `requireManager` at `src/server/organizations/service.ts:183-184`. The file has 179 lines, and the function is at lines 54-57.
- **Fix:** correct the reference.

### Technical proposals

None of them hides a decision that must go back to the user before the spec, except the point in C3. These three change what people see, so point them out when the story goes to the user for approval:

- The goal of today does not move during the day (D7). It fits the user's words: "no proximo a meta tem que ser maior".
- Sales on days off count in the totals and reduce the next goals (D9).
- Only days off can repeat every year (D2).

### What is good

- **D7 and D8:** the sum is exact. For 100.00 in 3 days, 33.34 + 33.33 + 33.33 = 100.00. A day below its goal raises the next one: with 100,000 left and 20 days, the goal is 5,000; after a day of 3,000, it is 97,000 / 19 = 5,105.27.
- **D12 and D13:** they give the same result, because the net until yesterday plus the average for each day left equals the average for all working days. The example is right: 163,000 is 93.14% of 175,000.
- **The minimum in D13** also works with a negative net: with -1,000 after 2 days, the forecast stays at the net so far instead of falling further.
- **D5, D6 and D19:** keeping versions by day is enough to calculate every past day again, including two changes on the same day.
- **The finding about `goals`** is correct and important: `set_goal` overwrites the amount, so the user's answer about past days needs a history.
- **The user's rule about sellers and Settings** is in "Roles affected", D18, AC3 and AC13.
- Except for C11, the `file:line` references that I opened say what the story claims.

## Round 2 — 2026-12-27 — story rev. 2

**Verdict:** GO — score 9/10

All eleven findings of round 1 are fixed, and no fix breaks another rule. I recalculated the changed rules with small examples, and they hold. The five new findings are LOW corrections to the text. They can be applied before the spec without another round, and none needs a decision from the user.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | no | AC7 fails after the goal is reached (C15); AC9 refers to a case that D11 does not have (C13) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S4a is merged |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | yes | R2 is now correct |
| 9 | Definition of done | yes | AC17 and the manual test |
| 10 | Aligned with the request and docs | yes | All the user's answers are in the decisions |

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D16 gives the starting point, the falling line and the end after a removal. AC12 says "changes only on working days" and lists the cases. See the examples below. |
| C2 | RESOLVED | D11 and AC9 have "goal reached today", on a working day and on a day off. D15 sets the coming days to zero, and AC6 has the exception. The opposite case is C12. |
| C3 | RESOLVED | The user accepted it with a note. D18, AC13 and a task for `src/lib/permissions.ts` cover it. |
| C4 | RESOLVED | D19: "Clients cannot read the versions of the goals". AC3 tests it. |
| C5 | RESOLVED | R2 now says that the even pace changes. Its numbers are right: 175,000 × 15 / 31 = 84,677.42 and 175,000 × 11 / 23 = 83,695.65. |
| C6 | RESOLVED | AC7 is limited to two working days in a row and allows one cent. One case is left, C15. |
| C7 | RESOLVED | D12 divides the whole net until yesterday, with sales on days off, by the working days passed. |
| C8 | RESOLVED | D2 has the limits (2099, 1 to 80 characters), and AC8 has the time zone case. |
| C9 | RESOLVED | D4 accepts a first date in the past for a yearly date. D5 says that passed single dates leave the list and still count. |
| C10 | RESOLVED | D21 starts the calendar before the first sale and each goal on the first day of its month. D19 covers goals written directly. |
| C11 | RESOLVED | `getSettings` is at `src/server/organizations/service.ts:108-109` and calls `requireManager`. |

### Examples checked

20 working days, no days off:

| Case | Even pace | Result |
| --- | --- | --- |
| Goal of 100,000 set on day 11, net 45,000 | 50,500 on day 11, then 5,500 per day | 100,000 on day 20. The first step equals the daily goal of day 11, 5,500. |
| Goal lowered from 100,000 to 60,000 on day 15 | 70,000 on day 14, 68,333.33 on day 15 | Falls to 60,000 on day 20 |
| Goal raised from 100,000 to 120,000 on day 15 | 70,000 on day 14, 78,333.33 on day 15 | 120,000 on day 20 |
| Goal removed on day 8, set again on day 11 at 100,000, net 40,000 | No line on days 8 to 10, 46,000 on day 11 | 100,000 on day 20 |

- **D8 and AC6:** 100.00 in 3 days gives 33.34 + 33.33 + 33.33. 3,104.68 in 4 days gives 776.17 each. Both sums are exact.
- **AC7:** I tried every amount left from 0.00 to 3.99, with 2 to 6 days and sales from 0.00 to 4.49. The next goal never moves in the wrong direction. It fails to go down only when the goal of the day is already zero (C15).
- **D4 and D5:** Christmas added on 2026-12-27 with the date 2026-12-25 leaves that day as it was, and counts from 2027-12-25.
- **D19:** if "today" goes back from the 10th to the 9th, a change made then wins from the 9th on, also over a version dated the 10th.

### Findings

#### C12 — LOW — correction — A return of today can reopen a goal that was reached before today

- **Evidence:** this is the opposite of C2. Take a goal of 100,000 and a net until yesterday of 100,500, with a return of 2,000 today. The net is now 98,500, so `ProgressCard` says "1,500.00 left" (`src/app/org/[orgId]/dashboard/progress-card.tsx:59-60`). D11 makes the same card say that the goal was reached before today. D10 only says that "the next days have a goal again". It is LOW because it is rarer than C2, D10 already sets the goal of today to zero, and it is right again the next day.
- **Fix:** add the case to D11 and AC9. For example, no daily goal today, and a text that says that returns of today brought the month below the goal and that the next working day has a goal again.

#### C13 — LOW — correction — D11 does not say what the cards show without a goal

- **Evidence:** AC9 says that the cards show "what D11 says in each case", and lists "no goal". D11 has "three cases" without a daily goal, and this is not one of them. D13 only covers the forecast.
- **Fix:** add it to D11. For example, the card keeps "No goal for this month.", and shows the net of today and the working days left.

#### C14 — LOW — correction — After a currency change, past daily goals would appear in the wrong currency

- **Evidence:** `set_currency` is refused only while there are goals or sales (`supabase/migrations/20261227120000_sales_and_permissions.sql:483-488`), and `supabase/tests/settings.test.sql:69` tests that removing the goals unlocks it. With D6 and D19, a removed goal still gives daily goals to past days. In an organization without sales, a goal of 10,000 USD set on the 3rd and removed on the 10th would appear in BRL on days 3 to 9 after a change to BRL.
- **Fix:** add a rule to D19 or a risk to §6.1. Without sales there is no result to compare, so a simple option is that changing the currency also discards the versions of the removed goals.

#### C15 — LOW — correction — AC7 fails when the goal of the day is already zero

- **Evidence:** once the goal is reached, D10 gives a daily goal of zero. A day with any sale is then above its goal, but the next goal is also zero, not lower.
- **Fix:** limit AC7 to days that start with something left of the goal.

#### C16 — LOW — correction — The first date of a yearly date has no lower limit

- **Evidence:** D2 gives only the upper limit, 2099, and D4 lets the first date be in the past. AC2 does not refuse a year such as 0026, an easy typing error in a date field. The month pages and the dashboard function start in 2000 (`src/lib/month.ts`, `supabase/migrations/20261229120100_dashboard.sql:67`).
- **Fix:** accept dates from 2000 to 2099 in D2 and AC2.

### What is good

- **D16** now has one rule for every change: start from the last point, or from the net if there is none, and share the rest equally. It gives the right result in the four examples.
- **D12 and D13** still agree with each other, and the example is right: 163,000 is 93.14% of 175,000.
- **D18** names the one new number that a part shows, and the user decided on it.
- **The user's rule about sellers and Settings** is in "Roles affected", D18 and AC3, for the page and for the API.
- **The sources are honest:** the choices of the analyst are marked "technical proposal", also inside the user's decisions.
- The `file:line` references of §2 that I opened say what the story claims.
