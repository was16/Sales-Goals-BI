# Critique — Story V5 (Portuguese, English and the profile page)

## Round 1 — 2027-01-01 — story rev. 1

**Verdict:** NO-GO — score 8/10
The scope matches the request, and the four answers of the user are in D1 to D4. Most of the findings hold in the code. Seven MEDIUM corrections are open: some decisions contradict each other when someone is signed in (C1) or signs up (C2), and the story leaves out cases that change what the person sees: two languages on one page (C3), a save that half fails (C5) and texts that the browser writes (C6). None needs a new answer from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | No | AC2 and AC8 contradict each other (C1); AC4 and AC5 cannot pass as written (C3, C6) |
| 4 | Scope IN and OUT | Yes | C6 and C10 add two limits to it |
| 5 | Dependencies | Yes | V4, merged at `6d7a25c`; the remote template is listed |
| 6 | Complexity | Yes | COMPLEX, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | No | Missing: two places to save (C5), and texts that the test of D15 does not see (C7) |
| 9 | Definition of done | Yes | AC18 and the manual test |
| 10 | Aligned with the request and docs | Yes | |

### Findings

#### C1 — MEDIUM — correction — A signed-in person who opens the TV link gets two different answers
- **Problem:** D3 and AC8 give the secret link the language of the browser. AC2 says that a saved choice is used "in any browser, whatever the browser prefers". D3 and §2 justify it with "Nobody is signed in there", which is not always true: an owner who creates the link and opens it in the same browser still has a session. With the language read in one place for every page, as D6 suggests, the choice of that person would win and AC8 would fail.
- **The same gap after signing out:** D2 only covers people "without a choice". Someone who chose Portuguese in an English browser sees the sign-in page in English after signing out. This follows the answer of the user, but AC2 says otherwise.
- **Evidence:** D2, D3, AC2, AC8; `src/app/tv/page.tsx:25-43` (reads only the cookie of the link, and never looks at the session); `src/server/supabase/session.ts:9` (`/tv` is public, not only for signed-out people).
- **Correction:** D3: the link always follows the browser, also when the person is signed in. AC2: "while signed in, on every page except the TV of the secret link". Add both cases to the ACs: the link opened by a member with the other language, and the sign-in page after signing out.

#### C2 — MEDIUM — correction — The language of the confirmation email can become a choice that nobody made
- **Problem:** Supabase Auth writes the email, and today the app gives it nothing but the address, the password and the return link. For D14, the language of the sign-up page has to travel with the sign-up. The natural place is the data of the user, which is where D6 keeps the choice. If it is the same value, everyone who signs up has a "choice" from the first day, against D2 and D7.
- **Evidence:** D2, D6, D7, D14; `src/server/auth/service.ts:36-40`; `supabase/templates/confirmation.html`; `supabase/config.jsonc:286-291` (one subject and one file for everybody).
- **Correction:** D14: the language of the sign-up is only for the email, and does not count as a choice. Add to AC10 that the person then follows the browser until they choose, and that the subject is translated too. The spec must check what the email says when someone signs up again, in the other language, before confirming.

#### C3 — MEDIUM — correction — D10 does not say when this session changes, and an open page can mix the two languages
- **This session:** the app reads the person from the token of the session. Changing the data of the user in Supabase Auth does not change the token that is already in the cookie. Without renewing the session as part of "Save", the page stays in the old language for up to one hour and AC3 fails. D10 speaks of renewal only for "another device".
- **Other tabs and devices:** following a link keeps the layout that is already open. After the session changes, the menu, `<html lang>` and the texts already loaded stay in the old language, and the new page comes in the new one. D10 says "opened again or reloaded", which does not tell if following a link counts. AC4 promises that no page has a text in the other language.
- **Evidence:** D6, D10, AC3, AC4; `src/server/auth/service.ts:12-16` (`getClaims`); `node_modules/@supabase/auth-js/src/GoTrueClient.ts:3459-3460` (`updateUser` saves the same session with only `user` replaced); `src/app/org/[orgId]/layout.tsx:8-26` (the menu is in the layout); `supabase/config.jsonc:196` (one hour, only in the local configuration).
- **Correction:** D10: saving renews the session. Choose for the others: either a page that was already open changes as a whole only with a reload, and until then can mix languages, as an accepted limit written in AC4; or the app notices the difference and reloads the texts. The first is enough for this story. Say also that an open TV of a member changes only with a reload, and that the hour depends on the setting of the remote project.

#### C4 — MEDIUM — correction — D7 gives two different moments for the choice, and has no AC
- **Problem:** "it only becomes a choice when they pick another or save the form". Picking an option in a form with a "Save" button does nothing until it is saved (D8). And "save the form" means that someone who only corrects their name also fixes the language that the browser had that day, without noticing. D9 protects the opposite case: "Choosing a language must not rename anyone". Nothing says that there is no way back to following the browser.
- **Evidence:** D7, D8, D9; no AC mentions D7.
- **Correction:** write one rule. The simplest one that lets a person confirm the language that they see: saving records the selected language, also when only the name changed. Say that, after that, the browser does not count anymore and there is no option to return to it, as in the approved prototype. Add an AC for who never chose: the current language is selected, opening the page saves nothing, and saving makes it a choice.

#### C5 — MEDIUM — correction — One "Save" writes in two places, and the story does not say what happens if one fails
- **Problem:** the name is in the database and the language in Supabase Auth. They cannot be saved as one operation. If the second fails, the person sees an error with half of the form saved, and the audit may already have the new name.
- **Evidence:** D1, D6, D8; `src/server/form.ts:6` (the only general message is "Something went wrong. Please try again.").
- **Correction:** add a decision and an AC. The name in all organizations is all or nothing, in one function of the database. If only one part is saved, the message says which one, the form keeps what was typed, and saving again finishes without a second audit entry. Add it to the risks.

#### C6 — MEDIUM — correction — The browser writes some texts and one date, and the app cannot translate them
- **Problem:** with Portuguese chosen in an English browser, which is the case that AC2 exists for, these stay in English:
  - the message of an empty required field, or of an email in a wrong format. Almost every form depends on it;
  - the field of the date in the calendar, which shows month, day and year in the order of the browser. AC5 asks for the Brazilian format;
  - the buttons of the confirmation questions, and the warning when leaving the page.
- **Evidence:** `src/components/form.tsx:38` and `:78` (`required`); `src/app/(auth)/sign-up/sign-up-form.tsx:36` (`minLength`); `src/app/org/[orgId]/settings/company/calendar/calendar-forms.tsx:235` (`type="date"`); `window.confirm` in `sale-forms.tsx:13`, `token-forms.tsx:80`, `tv-forms.tsx:141` and `end-tv-link-form.tsx:23`; `src/lib/use-leave-warning.ts:26-32`.
- **Correction:** add a decision. Recommended: what the browser writes follows the browser, is listed in §6, and AC4 and AC5 except it. The alternative, messages and a date field of the app, makes the story larger. The question inside each confirmation is a text of the app and is translated.

#### C7 — MEDIUM — correction — The test against missed texts does not look at the texts of the server
- **Problem:** D15 and AC18 refuse "a text fixed in a component". R3 depends on this test. But §2 itself says that the server writes texts, and `src/lib` has more. Typescript only sees a text that is already in the files of D15. A message left in a service or in a schema passes both, and many of them only appear in rare refusals that nobody reaches in the browser.
- **Evidence:** D15, R3, AC18; more than 20 files of `src/server`, without the webhook, have fixed sentences, for example `src/server/auth/service.ts:55-80`, `src/server/goals/service.ts` and `src/server/calendar/schema.ts`; also `src/lib/amount.ts:3-5`, which §2 does not list.
- **Correction:** the test covers `src/app`, `src/components`, `src/lib` and `src/server`, with an explicit list of exceptions: the webhook (D13) and the logs. Say the same in D15, R3 and AC18.

#### C8 — LOW — correction — D15 and D16 can be read against each other, and D16 has no AC
- **Problem:** D15 keeps both languages together in each file. A component of the browser that imports such a file sends both. D16 says that a page does not send "both languages of the whole app, only the texts of the components that it uses": it is not clear if those texts go in one language or in two. Nothing checks it, and the next stage is performance.
- **Evidence:** D15, D16, AC1 to AC18.
- **Correction:** say which one. Add a check with a number, for example the size of the JavaScript of the dashboard and of TV mode in the production build, before and after, with a limit.

#### C9 — LOW — correction — The reason of D17 is not exact
- **Problem:** "None of the existing filters is about people". The audit already has the filter "Done by", with the names of the people, whose parameter is `person`. What is missing is a subject. An option "People" in "Subject", next to a list of people, can confuse. No AC checks the new option.
- **Evidence:** D17; `src/app/org/[orgId]/audit/page.tsx:72-92`; `src/server/audit/schema.ts:6-21`.
- **Correction:** "None of the existing subjects". Prefer a name that says what it has, such as "Members" or "Names". Add to AC13 that the filter finds the entry.

#### C10 — LOW — correction — Two situations of the profile are not written
- **Names that differ:** by D9, someone who is "Ann" here and "Ann Lee" in another company cannot make "Ann" the name of both, because saving "Ann" counts as not touching it. And who types a new name is not told that it replaces the name in the other companies.
- **No organization yet:** the profile is a page of an organization (D8), so a person who has just confirmed the account cannot choose a language while creating their first one.
- **Evidence:** D1, D8, D9; `src/app/onboarding/page.tsx`.
- **Correction:** accept both as limits in §6, and add a hint under the name, such as "In all your companies".

#### C11 — LOW — correction — Findings about formats and sentences are incomplete
- **Formats:** §2 says that `members/permissions-form.tsx:39` uses `en-US`. It is a list format with `en-GB`. Names are also sorted with English rules in four places, and D11 does not mention lists or order.
- **Sentences:** D15 says that one and many are enough. Many texts are built from pieces that only work in English: `countText` adds an "s" to the noun, and the audit joins a verb, "the company" or a name, and "to" or "from". Portuguese needs whole sentences, with gender and agreement. It also has to be decided if zero is "0 vendas", because the plural rules of the browser treat zero as one in Portuguese.
- **Evidence:** `permissions-form.tsx:36-55`; `src/server/audit/service.ts:35`, `src/server/calendar/service.ts:74`, `src/server/dashboard/view.ts:83` and `:268`; `src/lib/count.ts:2-4`; `src/server/audit/view.ts:74-100`.
- **Correction:** fix §2. D11: lists and order too, or say that the order stays. D15: each language has the whole sentence, and not pieces.

#### C12 — LOW — correction — Three ACs need an exact case
- **AC1:** add a browser that prefers French, then Portuguese, then English. By D5 it is Portuguese; "prefers English or only other languages" does not answer it. Add a request without the header: English.
- **AC5:** give values, for example `R$ 50.000,00`, `75,20%` and the date of the audit, as the unit tests will need them.
- **AC6:** add `50.000`, which is how a Brazilian writes fifty thousand. The server already refuses it, because it takes at most two decimals, and it should stay so.
- **Evidence:** D5, AC1, AC5, AC6; `src/server/amount.ts:11`.

### What is good
- The audit stores data and not sentences, so AC7 needs no change to old entries. `src/server/audit/view.ts` confirms it.
- AC12 is right about the open TVs: the trigger on `memberships` announces every update (`20261231120000_tv_mode.sql:446-448`), in each organization.
- D13 and AC9 protect the webhook, which shares `UNEXPECTED_ERROR` and the amount schema with the forms.
- AC15 handles the fact that a person can write anything in their own data of Supabase Auth, without the app.
- D1, D9 and AC13 together avoid both an unrecorded change of name and an accidental one.
- The codes `SG001` to `SG043`, the fixed `lang`, the template and the menu without a link are as §2 describes.

## Round 2 — 2027-01-01 — story rev. 2

**Verdict:** NO-GO — score 9/10
Eleven of the twelve findings are resolved, and the fixes agree with the four answers of the user. C3 is resolved for the session that saves, but not for the others: D10 accepts that another device keeps the old language for up to one hour, while AC2 and AC4 still promise the opposite (C13). It is a correction of two sentences. None of the findings needs an answer from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | |
| 3 | Testable ACs | No | AC2 and AC4 fail with two browsers signed in (C13) |
| 4 | Scope IN and OUT | Yes | §6 has the limits of C6 and C10 |
| 5 | Dependencies | Yes | Migration, template and subject on the remote project |
| 6 | Complexity | Yes | |
| 7 | Business value | Yes | |
| 8 | Risks | Yes | R3 and R6 cover C7 and C5 |
| 9 | Definition of done | Yes | AC17a and AC18 |
| 10 | Aligned with the request and docs | Yes | |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D3 "always"; AC2 excepts the TV of the link and covers signing out; AC8 has the signed-in case |
| C2 | RESOLVED | D14 "kept apart and is not a choice"; AC10 has the subject and "no choice yet"; signing up again goes to the spec |
| C3 | NOT RESOLVED, in part | D10 renews the session that saves and accepts the mix on open pages. AC2 and AC4 do not except the other sessions: see C13 |
| C4 | RESOLVED | D7 has one rule, without a way back; AC15a |
| C5 | RESOLVED | D19, AC15b, R6 |
| C6 | RESOLVED | D20, §6, exception in AC4. The only date field of the browser is `calendar-forms.tsx:235` |
| C7 | RESOLVED | D15 and AC18 cover the four folders. The list of exceptions is short of one case: see C15 |
| C8 | RESOLVED | D16 says both languages, only for the components of the page; AC17a has the limit |
| C9 | RESOLVED | D17 and AC13: "Members" |
| C10 | RESOLVED | Hint in D9; both limits in §6 |
| C11 | RESOLVED | §2 has `en-GB`, the order and the built sentences; D11 and D15 decide them |
| C12 | RESOLVED | Exact cases in AC1, AC5 and AC6 |

### Findings

#### C13 — MEDIUM — correction — AC2 and AC4 promise what D10 says does not happen on another device
- **Problem:** with the same person signed in on two browsers, a choice saved on the first does not reach the second until its session renews, up to one hour later. Until then, even a page opened or reloaded there is in the old language. AC2 says that "every page uses it in any browser", and AC4 speaks of every page "opened after the choice", with the exceptions D12, D13 and D20 but not D10. Testing AC2 with two browsers fails.
- **D10 itself is not exact:** it only speaks of "pages that were already open", and puts "other tabs" with the other devices. Tabs of the same browser share the session, so there a reload is enough, without the hour.
- **Evidence:** D10, AC2, AC4; `src/server/auth/service.ts:12-16` reads the claims, which `getClaims` takes from the saved token (`node_modules/@supabase/auth-js/src/GoTrueClient.ts:6775-6789`), also when it asks the server to check it (`:6810-6823`); `supabase/config.jsonc:196` (one hour).
- **Correction:**
  - D10, two cases. Other tabs of this browser: after a reload. Another device that was already signed in: every page, new ones too, after its session renews.
  - AC2: "in any browser where they sign in after the choice, and in the ones already signed in when their session renews".
  - AC4: add D10 to the exceptions.

#### C14 — LOW — correction — "Without touching it" needs a comparison with what the page showed
- **Problem:** if the name is only compared with the one saved now, an old page undoes a change. With the profile open in two tabs, the person saves a new name in one and only the language in the other: the second sends the old name, which differs from the saved one, and it goes back in every organization, with an audit entry. D9 says "Choosing a language must not rename anyone". The hint of D9, the only notice that the other companies change too, is also in no AC.
- **Evidence:** D9, D19, AC13.
- **Correction:** D9: not touched means equal to the name that the page showed. Add the case of the two tabs to AC13, and the hint to AC11.

#### C15 — LOW — correction — Two details of the checks of D15 and AC17a
- **Exceptions of the test:** D15 excepts only the webhook and the logs. There are also errors for developers that nobody sees, and names that are the same in both languages, such as the one of the app and "Português (Brasil)".
- **Size:** AC17a compares with the size of today, and no task measures it before the change.
- **Evidence:** D15, AC17a, §5; `src/server/invitations/service.ts:25`; `src/app/layout.tsx:24`.
- **Correction:** D15: "except the webhook, the logs, errors for developers and proper names", in an explicit list. §5: measure the five pages of AC17a in the production build before changing them.

### What is good
- D19 and AC15b make a half-saved form safe: saving again finds the name already changed, and only the language is left.
- D14 leaves the new person without a choice, so D2 holds from the first day.
- `50.000` is refused today by the same rule that AC6 keeps (`src/server/amount.ts:11`).
- The size limit in AC17a gives the performance stage a number to start from.

### Notes for the spec
- `<html lang>` is in the root layout, which also serves the TV of the link. It must follow the browser there, even with a session (D3).
- The webhook uses `UNEXPECTED_ERROR` and `amountSchema`, which will have texts in two languages. It needs its own fixed English (AC9).

## Round 3 — 2027-01-01 — story rev. 3

**Verdict:** GO — score 10/10
C13, C14 and C15 are resolved, and with C13 the open part of C3. The fixes agree with each other and with the four answers of the user. One LOW correction is left: read word for word, the new rule of D9 ignores a second change of name made without reloading the page (C16). It can be fixed in one sentence, in the story or in the spec. None of the findings needs an answer from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1, §2 |
| 3 | Testable ACs | Yes | AC2 and AC4 now agree with D10 |
| 4 | Scope IN and OUT | Yes | |
| 5 | Dependencies | Yes | V4, merged at `6d7a25c`; migration, template and subject on the remote project |
| 6 | Complexity | Yes | |
| 7 | Business value | Yes | |
| 8 | Risks | Yes | |
| 9 | Definition of done | Yes | AC17a has a task that measures before the change |
| 10 | Aligned with the request and docs | Yes | D1 to D4 are the answers of the user |

### Status of previous findings
C1, C2 and C4 to C12 were resolved in round 2, and rev. 3 does not reopen them.

| Finding | Status | Evidence |
| --- | --- | --- |
| C3 | RESOLVED | D10 covers this browser, its other tabs, the other browsers and the pages that were open. AC4 excepts D10 |
| C13 | RESOLVED | D10: other tabs change on reload; another browser after its session renews, "new ones included". AC2: "Browsers that were already signed in follow D10". It fits the code, which reads the claims of the session (`src/server/auth/service.ts:12-16`) |
| C14 | RESOLVED | D9 compares with the name that the page showed; AC13 has the case of the other tab; AC11 has the hint. C16 is a side effect of the new text |
| C15 | RESOLVED | D15 excepts errors for developers and proper names; the first task of §5 measures the pages of AC17a |

### Findings

#### C16 — LOW — correction — The rule of D9 ignores who goes back to the first name without reloading
- **Problem:** D9 says that the name is not touched when it is equal to the one "that the page showed when it opened". After "Save" the page stays open, without a reload (AC3). Someone who changes "Ann" to "Anna", saves, and types "Ann" again has typed the name of when the page opened. By the text of D9 nothing changes, and the form still says that it saved. The same happens after the partial save of D19: the name is already the new one, and going back to the old one is ignored.
- **Evidence:** D9, D19, AC3, AC13.
- **Correction:** compare with the name that the page showed when it opened, or with the last one that this page saved, also when only the name was saved. Add a test: two changes in a row on the same page, the second one back to the first name, give two audit entries in each organization.

### What is good
- D10 says what the person sees in each case, and the limit of one hour is tied to the local settings.
- AC13 protects names that differ between organizations, and names changed in another tab.
- D19 and D9 still work together when the save is repeated: the name is already the new one in the database, so there is no second entry.

### Notes for the spec
- The two notes of round 2 still apply: `<html lang>` on the TV of the link, and the fixed English of the webhook.
- In §2, the `en-US` of `src/lib/money.ts` is on lines 6, 11 and 20, and not on line 7. It changes nothing in the story.
