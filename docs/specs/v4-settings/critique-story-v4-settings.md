# Critique — Story V4 (Settings, goals, members, integrations and audit)

## Round 1 — 2026-12-31 — story rev. 1

**Verdict:** NO-GO — score 8/10
The scope matches the request, the four answers of the user are in D3, D4a and D6a, and most of the reading of the code holds. Five MEDIUM corrections are open: one finding about the TV is wrong (C1), D2 contradicts what a seller needs to record a sale (C2), Company does not say that its three parts are separate screens (C3), the percentage fields have no precision or limits (C4), and some decisions have no acceptance criterion (C5). None needs the user. The only question for the user is LOW (C6).

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | No | AC7 cannot be followed as written (C4); decisions without an AC (C5) |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | V3, merged at `eef5e00` |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | R1 leaves out the audit and the data that the rollback cannot bring back (C7) |
| 9 | Definition of done | Yes | AC23 and the manual test |
| 10 | Aligned with the request and docs | Yes | C3 makes explicit what the request already says |

### Findings

#### C1 — MEDIUM — correction — The name of the company does appear on the TV
- **Problem:** §2 says that the name appears in some places and "Not on the TV". It is the title of TV mode, signed in and with the secret link. Now that the name can change, the story has to say when an open TV shows the new one. Nothing announces it today: the trigger of `organizations` only fires for the time zone. The TV would find out within a minute, when it asks again.
- **Evidence:** `src/app/tv/tv-screen.tsx:113` (`{tv.organization}`); `20261231120000_tv_mode.sql:308` and `:359` (`'organization', o.name`); `:466-470` (the trigger, "Only the time zone"); `src/lib/live.ts:6` (every minute).
- **Correction:** fix the finding and D4c. Choose one: the change of name is announced like the one of the time zone, or the TV shows it within a minute. Add it to AC4. The page Members also shows the name today (`members/page.tsx:25`).

#### C2 — MEDIUM — correction — D2 says that a seller gets nothing of Settings from the database, but they need the products
- **Problem:** D2 promises that "the database gives them nothing of what is there". Products is one of the tabs, and a seller with "Record own sales" reads the products to record a sale. They also read the currency and the name of the company. Taken literally, D2 breaks the new sale. AC3 has the right list, so the two disagree.
- **Evidence:** `20270102120000_products.sql:742-744` (policy "Members who can record sales read products"); `src/server/products/service.ts:64`; `docs/PROJECT_BRIEF.md:73`.
- **Correction:** in D2, say that a seller cannot open or change anything of Settings, and that the only data of it that they read is what other pages need: name, currency and, with "Record own sales", the products. Add to AC3 that recording a sale still works, and that a seller still cannot change products, the region, the calendar or TV mode.

#### C3 — MEDIUM — correction — Company does not say that its parts are separate screens
- **Problem:** D4 says that Company "has three parts". It does not say if they are three cards on one page or three screens. The user complained about "uma lista de coisas com rolagem" and asked for the calendar in "uma tela propria", inside Company. The approved prototype shows one part at a time, with a second navigation. D4 as written allows the long page again. D1a and AC2 give an address to each tab, but say nothing about the parts.
- **Evidence:** header of the story (both quotes); D1a, D4, AC2, AC5.
- **Correction:** say that one part is open at a time, chosen in a second navigation; that Company opens on the details; and that each part has its own address, like the tabs. Add it to AC2.

#### C4 — MEDIUM — correction — The percentage fields have no precision, no rounding and no limits
- **Three equal sellers cannot save:** with a goal of 100,000.00, typing 33.33 three times gives 99,990.00, and D6 blocks it with 10.00 missing. This follows the rule, but the story should show that it is expected, and how the person finishes: by typing the amount.
- **Precision:** D5b does not say how many decimals the field accepts and shows, or how the amount is rounded to cents. The app shows percentages with two decimals (`src/lib/money.ts:20-28`). With 99,999.99 of 100,000.00, two decimals show "100.00%" next to a blocked button.
- **Zero:** 0% gives an amount of zero, which the database refuses (`20261226120000_goals_and_settings.sql:25`, `target_amount > 0`). D6b only says that an empty field means no goal.
- **Invalid text:** nothing says what the total and "Save goals" do while a field has invalid text.
- **AC7 and AC8:** typing "30,000.00" is refused today, because amounts have no commas (`src/server/amount.ts:3` and `:12`). A tester who follows AC7 gets an error.
- **Correction:** proposal: up to two decimals; the amount is rounded to cents; filling in one field never rewrites the one being typed; 0 or empty in the percentage means no goal; with an invalid field the button is off and the field says why; a share below 100% never shows as 100%. Write the typed values of AC7 without commas, and add the case of the three sellers.

#### C5 — MEDIUM — correction — Decisions that no acceptance criterion tests
- **D6c:** no AC says that the migration changes no goal, that an open month below the rule stays and says how much is missing, or that it is refused when saved while still below. This is R4, the case of the hosted organizations.
- **D8:** no AC for the tab Products (creating, editing, archiving and restoring inside the tab, and the links that lead to it).
- **D12d:** no AC for the groups by day, "Today" and "Yesterday" in the time zone of the organization, the icons, and the blocked attempts told apart by text too.
- **D12e:** no AC for the card of the TV link. Its link says "Create one in Settings" and goes to `/settings` (`src/app/org/[orgId]/audit/page.tsx:149-150`), which now opens on Company. It has to lead to Integrations.
- **Correction:** add these ACs. In AC4, also say that the entry of the company details is under the subject "Settings" of the audit: an action outside `ACTIONS_BY_SUBJECT` appears with its technical name and in no subject (`src/server/audit/schema.ts:6-22`, `view.ts`, `toEntry`).

#### C6 — LOW — user decision — The reference for the period never arrived
- **Problem:** the request says "adicionei uma referencia para periodo tbm", but the image was not among the references, and the period of the prototype was made without it. D12 and D12b cite the prototype as if it followed the reference. The story does not say this.
- **Evidence:** header of the story; D12, D12b.
- **Question for the user:** "The picture that you added as a reference for the period never arrived. The period of the prototype was made without it. What do we do?"
  - (a) Keep the one of the prototype: ready options on one side, a month and two fields on the other.
  - (b) You send the picture again, and the period follows it.
- **Until then:** record it in §6.1. It only changes the look of the panel, so it does not stop the spec.

#### C7 — LOW — correction — R1 and the rollback are incomplete
- **Audit:** R1 lists what stops between the migration and the deploy, and does not name the audit. The app of before calls `audit_entries` with `month` (`src/server/audit/service.ts:34-42`). If the period replaces that parameter, the page Audit fails until the deploy, and the notice leads to it.
- **Rollback:** the migration deletes the rows of the two permissions. A rollback cannot know who had them.
- **Correction:** add the audit to R1, or keep the old parameter until a later migration. Say in R1 or R3 what the rollback does with the two permissions, for example that it gives them to every seller or to nobody.

#### C8 — LOW — correction — The period in the address, its limits, and the old addresses of the audit
- **Ready options:** a saved link with "Last 30 days" can mean the last 30 days of today or of the day it was saved. D12c does not say. Proposal: the address keeps the option, not its days.
- **Limits:** say that "last 7 days" and "last 30 days" include today, as in the prototype.
- **Old addresses:** the audit has `?month=2026-12` and `?month=all` in its address today (`audit/service.ts:62-65`; `attempt-notices-client.tsx:105`). D1b keeps the old addresses of the pages that moved, but not these. By D12c they would silently become the last 30 days. Say so, or translate them.
- **Panel:** say how a choice is confirmed. The prototype applies a ready option at once and has "Cancel" and "Apply" for the days. AC18 only covers Escape.

#### C9 — LOW — correction — Editing goals: leaving, conflicts and refusals
- **Leaving:** nothing says what happens to typed goals when the person changes the month or the tab. The prototype hides the months while editing. Proposal: the same, and "Cancel" is the way out.
- **Same goal, two people:** D6d covers a goal that this person did not touch. If both change the same goal, the last one wins today. Say it.
- **Refusal of AC10:** the second person sees a total that the page considered enough, and the server says how much is missing. Say if the page then shows the current goals and keeps what was typed. Otherwise the numbers on the page do not explain the message.

#### C10 — LOW — correction — What the dialogs lose from the pages of today
- **Permissions from the webhook:** a seller who cannot record sales has a link to their permissions in the list of codes (`integrations/page.tsx:142-153`). That page becomes a dialog of another tab. Say where the link leads. The same goes for the old address of the permissions of a seller in D1b: the tab Members, or the dialog already open.
- **Access of owners and managers:** D9 only gives the summary of sellers. The approved prototype has "Everything" and "Everything, except the webhook". A manager also cannot invite, so the second text needs a change.
- **D10a:** "in use" can mean "that received a sale". Say "not revoked".

#### C11 — LOW — correction — Weight of the pages, tests and docs
- **Weight:** performance is a later stage, but pages must not get heavier than needed. The story has no rule for it, and dialogs make it easy to load everything of the webhook, of TV mode and of each seller with the page. Proposal: each tab, and each part of Company, reads only its own data.
- **Demo and its test:** D7 changes the sums that `supabase/tests/dashboard_seed.test.sql:57-58` has as fixed values. Name it in the tasks.
- **Tests that use the old functions:** `set_goal` is in the tests of goals, calendar, settings, TV and tenant isolation, and `view_goals` and `view_members` in the ones of permissions, dashboard, TV and webhook. The task "Tests: Vitest and pgTAP" hides this work.
- **Docs:** the brief also needs its data model (`organizations` at line 45 and `seller_permissions` at line 56), not only the roles. The README names the page Integrations (lines 112 and 135), Settings for the TV link (line 95), the filter by month (line 24) and the default permissions (line 62).

### What is good
- D6 to D6e close the rule in the page and in the database, and end the functions that would be a way around it.
- D6c separates the past from the next change: an update never touches a goal of a customer.
- D6d and AC10 think of two people on the same month, and check the rule with what is in the database.
- D3a keeps the old entries of the audit readable. Without it, `z.enum(ALL_PERMISSIONS)` would refuse them.
- §2 is right about the demo: in the local database, 43 of the 48 months are below the company goal, 21 in Aurora and 22 in Harbor.
- AC8 has the exact cent on both sides of the limit.

## Round 2 — 2026-12-31 — story rev. 2

**Verdict:** GO — score 10/10
The five MEDIUM findings of round 1 are resolved, and the corrections agree with the code, the migrations and the policies of the local database. Decisions, criteria and risks agree with each other, except for four LOW details of wording (C12 to C15), which can be fixed in the story or in the spec. C6 is still a question for the user, but only changes the look of one panel.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC7 and AC8 have exact values. C13 asks for one more detail |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | V3, merged |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 to R7. One sentence of R1 is not exact (C14) |
| 9 | Definition of done | Yes | AC23 and the manual test |
| 10 | Aligned with the request and docs | Yes | The four answers of the user are in D3, D4a and D6a |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 — name on the TV | RESOLVED | §2, D4c and AC4. `tv-screen.tsx:113` shows the name; the trigger of `20261231120000_tv_mode.sql:466-470` is still only for the time zone, so the migration has to announce the name too |
| C2 — what sellers read | RESOLVED | D2 and AC3 now agree with the policy of `products` (`20270102120000_products.sql:742-744`) and with the columns of `organizations` that clients can read. Sales keep the name of the seller, because the policy of `memberships` always gives a person their own row |
| C3 — parts of Company | RESOLVED | D4: one open at a time, each with its address, opens on the details. AC2 tests it |
| C4 — percentage fields | RESOLVED | D5b, D5d, AC7. The case of 33.33 three times is explained. One part is only in §7 (C12) |
| C5 — decisions without an AC | RESOLVED | AC11a, AC12a, AC19, AC19a, the subject Settings in AC4, and D12e leads to Integrations |
| C6 — reference for the period | NOT RESOLVED, LOW, user decision | Recorded in R6. The user was asked and has not answered. Does not block |
| C7 — R1 and the rollback | RESOLVED | R1 names the audit, and R1a leaves the two permissions off, which is the safe side |
| C8 — period in the address | RESOLVED | D12b, D12f, AC17. A detail of the current month is in C15 |
| C9 — leaving, conflicts, refusals | RESOLVED | D5d, D6g, AC7, AC10. Which ways of leaving ask is in C13 |
| C10 — what the dialogs lose | RESOLVED | D1b, D9, D10, D10a |
| C11 — weight, tests and docs | RESOLVED | D1a, R7, §5. The spec has to list the places of the README named in round 1 |

### Findings

#### C12 — LOW — correction — The rule that the total has no percentage is only in §7
- **Problem:** §7 answers C4 with "The total shows amounts and not a percentage", but D5 and AC6 do not say it. The prototype, which D5 cites, shows a percentage next to the total, so whoever follows it brings back "100.00%" beside a blocked button. The share of a single seller can also read 100.00% with 99,999.99 of 100,000.00. That is acceptable, because the page says that 0.01 is missing.
- **Evidence:** §7, C4; D5; AC6; `src/lib/money.ts:20-28` (two decimals).
- **Correction:** move the sentence to D5. In AC7, say that a percentage with a comma or with three decimals is not valid either: today it only names the amount.

#### C13 — LOW — correction — "Leaving asks first" does not say which ways of leaving
- **Problem:** D5d names changing the month and leaving the tab; AC7 only says "Leaving". The page can ask on the links of the app, and the browser can ask on a reload or when closing. The back button inside the app has no reliable way to ask, and AC2 makes it one of the ways to move between tabs. A tester could fail AC7 because of it.
- **Evidence:** D5d, AC2, AC7. Nothing in `src/` asks before leaving today, so there is no pattern to follow.
- **Correction:** list them in D5d: the months, the tabs, the menu, a reload and closing the page. Say what happens with the back button. Hiding the months while editing, as the prototype does, removes one case.

#### C14 — LOW — correction — One sentence of R1 describes a case that the migration ends
- **Problem:** R1 says that the app of before cannot save "the permissions of a seller that still have the two". By D3a, no seller has them after the migration. What fails is saving with one of the two turned on: from a page opened before the migration, or when someone turns it on again, which the warning of the old form suggests. Other changes of permissions are saved.
- **Evidence:** D3a, R1, R2; `src/lib/permissions.ts:26-58` (`shows`); `src/server/permissions/service.ts` (any error but `SG004` is thrown, which gives the error page).
- **Correction:** "nor permissions with one of the two turned on".

#### C15 — LOW — correction — An old address with the current month ends after today
- **Problem:** D12f shows the month of an old address as two days. For the current month, the second one is after today, and D12b says that such days cannot be chosen. The current month is the default of the audit of today, so it is a common saved link.
- **Evidence:** D12b, D12f; `src/server/audit/service.ts:62-65`.
- **Correction:** the current month becomes "This month", or ends today. Say also that a typed or edited address with a day after today ends today.

### What is good
- D6d, D6g and AC10 agree: the rule is checked with what is in the database, and the person who is refused understands why.
- Saving a month announces it to the TV once, however many goals change, because `private.announce` sends one message per transaction. The new function gets this for free.
- D2 and D3 close the reading of goals and members in the policies, not only on the pages. The dashboard and the TV do not depend on the two permissions that end, as §2 says.
- D7 is enough: rounding down fixes the 43 months, and does not change the random values that come after it in the generator.
- The eight permissions of AC13 match the list of the app without the group "View".
