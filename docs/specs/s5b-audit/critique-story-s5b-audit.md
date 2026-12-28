# Critique — Story S5b (Notice of blocked attempts and audit page)

## Round 1 — 2026-12-28 — story rev. 1

**Verdict:** NO-GO — score 8/10
The story follows the user's answers, and its reading of the code holds: the actions, their payloads and the cited lines are right. Four corrections are needed before the spec. The notice can dismiss attempts that the audit then does not show (C1), the database gives managers what D12 hides (C2), AC3 cannot be true within a minute (C3), and the notice is missing on some pages where the user asked for it (C4). None needs a new decision from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | No | AC3 is false within a minute (C3), AC5 fails across months (C1), some decisions have no AC (C5) |
| 4 | Scope IN and OUT | Yes | §6 |
| 5 | Dependencies | Yes | S5a, merged |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 to R5; C6 adds one assumption |
| 9 | Definition of done | Yes | ACs and the manual test |
| 10 | Aligned with the request and docs | No | "independente de onde eles estiverem" is narrowed (C4) |

### Actions and payloads, counted in the migrations
19 actions: the 18 that §2 lists, and `tv.amounts_refused`. Managers can explain all of them with what they can read.

| Actions | What the payload needs | Can managers read it? |
| --- | --- | --- |
| `goal.*` (3) | `seller_id`, period, currency, old and new amounts | Yes, names come from `memberships` |
| `sale.*`, `return.*` (4) | number, `seller_id`, day, currency, amount; the webhook adds `external_id` and `token_id` | Yes; the label comes from the entry `token.created` |
| `permissions.changed` (1) | old and new lists; the seller is only in `entity_id` | Yes |
| `organization.*` (3) | old and new | Yes |
| `calendar_date.*` (2) | day, name, kind, repeats | Yes |
| `token.*` (2) | label | Yes, although `webhook_tokens` is for owners only |
| `tv.*` (3) | old and new settings; `replaced`; nothing for `tv.link_ended` | Yes |
| `tv.amounts_refused` (1) | nothing | Yes, except the name of an outsider (D12) |

### Findings

#### C1 — MEDIUM — correction — "See the audit" can dismiss attempts that it does not show
- **Problem:** D6 opens the audit "in the month of the last attempt and dismisses the notice". D1 and D5 make one notice of every attempt since the last dismissal, and D16 includes the ones from before this story. If they fall in two months, for example on December 31 and January 1, the page shows one month and the others are dismissed unseen. AC5 ("the page opens with the attempts in the list") is then false.
- **Correction:** define it. For example, the notice says since when the attempts are, and the audit page opened from it says that there are earlier ones, with a link to their month. Add the case of two months to AC5.

#### C2 — MEDIUM — correction — The database gives managers the id of the outsider that the page hides
- **Problem:** D12 shows "Someone outside the organization" because "the log must not reveal who other users are". But `authenticated` has `select` on every column of `audit_log` (`20261226120000_goals_and_settings.sql:346`), and the policy gives managers every row of their organization (`:380-382`). A direct call returns `actor_id`. If the manager shares another organization with that person, `memberships` turns the id into a name (`20261224120000_accounts_and_organizations.sql`, "Members read memberships of their organization").
- **Why it matters:** the user's rule is that a block is "sempre em ambos os lugares", page and database, and §2 lists it as a project rule. No AC covers this case.
- **Correction:** add a decision and an AC. Two ways: record an outsider's attempt without an author, and clear the author of the ones already recorded; or stop granting `actor_id` and read the log through a function. The second one affects any direct read of that column, so check the existing pgTAP tests.

#### C3 — MEDIUM — correction — A new attempt within a minute does not bring the notice back
- **Problem:** AC3 says "A new attempt brings it back", and D4 says the same. An attempt less than a minute after the last recorded one is refused but not recorded (`20261231120000_tv_mode.sql:340-351`). If a manager dismisses the notice after 5 seconds and someone tries again at 30 seconds, there is nothing to tell. §2 knows about the limit, but the decisions and ACs do not use it.
- **Correction:** say "a new recorded attempt" in D4, AC3 and AC4, and state the limit in D5 or as a risk. The number in the notice counts records, not requests, so its text must not say "3 attempts" as if it were exact.

#### C4 — MEDIUM — correction — The notice is missing on some pages where a manager can be
- **Problem:** D3 shows it "on the pages of any of them", meaning the organizations that the person manages. Someone who manages B and is a seller in A gets nothing while on the pages of A. Roles are per membership (`listMyOrganizations`, `src/server/organizations/service.ts`), so this can happen. AC6 adds to the doubt, because "a seller never" sees it. The user asked for "independente de onde eles estiverem".
- **Also:** `/onboarding` is open to someone who already has organizations (the "New organization" link in `src/app/org/[orgId]/layout.tsx`) and is outside that layout. The story does not mention it.
- **Correction:** decide by the role in the organization of the attempt, not in the open one, and say so in D3, AC6 and AC7. For `/onboarding`, include it or list it in §6 with the reason.

#### C5 — LOW — correction — Decisions without an AC
- D5: the number, the time of the last attempt, and not counting attempts from before the person joined.
- D13: the page says that there is no link, and links to Settings.
- D14: nobody can change or delete entries through the API. Tests exist (`supabase/tests/goals.test.sql:146-149`); the AC can point to them.
- D16: attempts recorded before this story.
- R4: "Said on the page" is a promise that no AC checks.

#### C6 — LOW — correction — People who left or changed role
- **Problem:** no function removes a member or changes a role, so today every author and seller has a name. §2 does not say it; R5 only covers names. D12 defines a non-member author only for attempts. A membership deleted by hand in the database would leave other entries without a name.
- **Correction:** state the assumption in §2 or as a risk, and define the text for an author or seller that is not found, so that the entry still appears (D14).

#### C7 — LOW — correction — What "Person" and the subject filter match
- **Problem:** a manager records a sale for Ana. D12 suggests that "Person" is the author ("for what no person did"), but does not say whether filtering by Ana finds that sale. It is also not said under which subject an unknown action (D14) is found.
- **Correction:** say that "Person" is who did it, and label the filter that way. Say that an unknown action appears only with all subjects.

#### C8 — LOW — correction — Details for the spec
- **Dismissal (AC4):** `created_at` has microseconds and a JavaScript `Date` has milliseconds. If the time of the last attempt shown goes through a `Date`, the dismissal is earlier than the attempt and the notice never leaves. Keep the original value, or identify the attempt by its id.
- **Pages (AC11):** the log grows while someone reads it. With pages by number, as in Sales, a new entry pushes one row to the next page, where it appears again. Limit AC11 to a log that does not change, or page from the last entry.
- **Turning the link off (AC5):** `endTvLinkAction` only revalidates the Settings page (`src/server/tv/actions.ts`). The audit page needs it too, for the state of the link and the new entry.
- **External id (AC9):** "without ids" should say whether the `external_id` of a webhook sale is shown. It is the number of the sale in the other system, and may be useful.

### What is good
- The citations match the code, and the list of actions is complete.
- The separate channel (D8) keeps the TV of the link from learning that an attempt was noticed, and D7 keeps the notice working without Realtime.
- AC4 already covers the race between showing and dismissing.
- §2 noticed that the layout does not run again between pages, and D7 answers it by asking every minute.
- Months follow the time zone of the organization, which managers can get through `get_time_zone`.
- AC8 requires the block for sellers in the database too, not only on the page.
- Technical proposals are marked apart from the user's decisions.

## Round 2 — 2026-12-28 — story rev. 2

**Verdict:** GO — score 9/10
The four MEDIUM findings of round 1 are resolved, and the corrections agree with the code and with the user's answers. What remains is three LOW corrections, which the spec can apply. None needs a decision from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | No | Almost all; the promise in R4 has no decision or AC (C9) |
| 4 | Scope IN and OUT | Yes | §6; C11 asks for one reason |
| 5 | Dependencies | Yes | S5a, merged |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 to R5 |
| 9 | Definition of done | Yes | ACs and the manual test |
| 10 | Aligned with the request and docs | Yes | The six answers of the user are in D1, D2, D4, D6, D10, D11 and D13 |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D6 and D11 open TV with all months, and AC5 has attempts in two months |
| C2 | RESOLVED | D17 and AC12: `actor_id` is no longer readable through the API, and the database applies the rule of D12. The effect on the existing tests is C10 |
| C3 | RESOLVED | "Recorded" in D4, AC1, AC3 and AC4; D5 states the limit and does not present the number as exact |
| C4 | RESOLVED | D3 and AC7 use the role in the organization of the attempt; D2 includes the page that creates an organization. The invitation page is C11 |
| C5 | RESOLVED | AC2 (D5, D16), AC5 (D13), AC12 (D14). R4 went to the manual test, see C9 |
| C6 | RESOLVED | §2 states that no function removes a member or changes a role; D14 has "Unknown person" |
| C7 | RESOLVED | D12 ("Done by") and D14 (an unknown action appears when no subject is chosen) |
| C8 | RESOLVED | AC9 shows the external number and AC11 covers a log that grows. The precision of the time and the refresh after turning the link off are left to the spec, which is the right place |

### Findings

#### C9 — LOW — correction — "Since when" the log records has no definition
- **Problem:** R4 says "The page says since when and what it records (manual test)". No decision says which date that is, and no AC checks it. The log exists since S2 (`20261226120000_goals_and_settings.sql:34`), and other actions came with later migrations, so the date is not the creation of the organization, nor the same for every action.
- **Correction:** make the text a decision, with an AC. The simplest is to say what is recorded and what is not (invitations, new members), and drop "since when".

#### C10 — LOW — correction — D17 breaks existing tests, and the tasks do not mention it
- **Problem:** some pgTAP tests read `actor_id` as a signed-in user, for example `supabase/tests/calendar.test.sql:139-151`, `settings.test.sql:40-46` and `permissions.test.sql:52-58`. `act_as` sets the role `authenticated` (`calendar.test.sql:6-9`), so they fail once the column is not granted. The migration task in §5 does not list the change of the grant either.
- **Correction:** add the grant to the migration task, with its rollback, and add adapting these tests to the test task. They must still check the author, reading as the table owner, and not lose the check.

#### C11 — LOW — correction — The invitation page is excluded without a reason
- **Problem:** D2 leaves out "the pages to sign in, sign up and accept an invitation". The first two redirect someone signed in (`src/app/(auth)/sign-in/page.tsx:15`, `sign-up/page.tsx:13`), but the invitation page requires a signed-in person (`requireUser` in `src/app/invite/[token]/page.tsx`), who may already manage another organization. The user asked for "independente de onde eles estiverem".
- **Correction:** include it, or give the reason in D2, for example that the visit is short and the notice appears on the next page.

### For the spec
- In TV mode with one's own account, the page already has a Realtime connection (`src/app/tv/use-tv-data.ts`). The notice should not open a second one without need (R2).
- Keep the time of the last attempt shown without going through a JavaScript `Date`, or use the id of the entry (C8).
- `endTvLinkAction` only revalidates Settings (`src/server/tv/actions.ts`); the audit page needs it too (AC5).

### What is good
- D17 follows the user's rule of blocking in both places, and AC12 tests it with a direct call.
- "All months" is a simple answer to C1, and it is also useful as a filter.
- D3 is precise: the role that counts is the one in the organization of the attempt, and AC7 tests both directions.
- The 18 actions and the attempts are still complete against the migrations.
