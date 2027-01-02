# Story — Portuguese, English and the profile page (V5)

> **Status:** Implemented and tested by the user (2027-01-02). Rev. 4, accepted by the user. Analysis: GO in round 3, 10/10. [Spec](spec-v5-language-and-profile.md) approved in round 3, score 4.4
> **Branch (proposed):** `feat/v5-language-and-profile`
> **Original request:** "fiz o merge, pode iniciar-demanda V5 na branch nova". Brief, §6: "**V5 — Portuguese and English** (after V4) — A page for the profile of the person, where each one chooses their language." User, 2026-12-31: "idioma por usuario … perfil". Approved prototype, page Profile: name, email (read only) and language, with the texts "Only yours. It follows you in every company." and "Texts, dates and numbers. The currency stays the one of the company."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — one small migration, but the texts of every page, form and message change place

---

## 1. Objective

Each person uses the app in Portuguese or in English, and two people of the same company can use different languages. A new profile page is where they choose it, and where they correct their own name, which today nobody can change after joining. It is the last of the five PRs of the visual identity.

## 2. Findings

**Texts**
- Everything is in English and fixed in the code: about 250 texts in the `.tsx` files of `src/app` and `src/components`, and more in constants, such as the permissions (`src/lib/permissions.ts:6`), the periods (`src/lib/period.ts:6`), the messages of an amount (`src/lib/amount.ts:3`), the weekdays (`src/lib/weekdays.ts:2`), the orders of the TV (`src/lib/tv-orders.ts:3`) and the tabs (`src/app/org/[orgId]/settings/tabs.tsx:10`).
- The server also writes texts: validation messages in every `schema.ts`, errors in every `service.ts` (for example `src/server/sales/service.ts:56`), success messages in the actions, the links of the menu (`src/server/organizations/menu.ts:12`), and the sentences of the audit (`src/server/audit/view.ts:102`). The audit stores data and not sentences, so old entries can be shown in any language.
- The database answers with codes (`SG001` to `SG043`), which the services translate. No text of the database reaches the page.
- Dates, amounts, percentages and counts use `en-US`, fixed (`src/lib/day.ts:3`, `src/lib/money.ts:6`, `src/lib/month.ts:3`, `src/lib/count.ts:3`, `audit/period-field.tsx:39`, `members/invitation-list.tsx:6`). A list of names uses `en-GB` (`members/permissions-form.tsx:39`). Names are sorted with English rules in four places, such as `src/server/dashboard/view.ts:83`.
- Many sentences are built from pieces that only work in English: `countText` adds an "s" (`src/lib/count.ts:3`), and the audit joins a verb, an owner and a preposition (`src/server/audit/view.ts:74`).
- The browser itself writes some texts: the message of an empty required field or of a wrong email, the field of a date (`calendar-forms.tsx:235`), and the buttons of `window.confirm` and of the warning when leaving.
- `<html lang="en">` is fixed (`src/app/layout.tsx:31`), and the titles of the pages are constants.
- The webhook shares validation and messages with the forms (`src/server/webhooks/schema.ts:4`, `handler.ts:3`). Its answers are for developers.
- The email that confirms an account is in English (`supabase/templates/confirmation.html`, `supabase/config.jsonc:286`). It is the only email: an invitation is a link that the owner copies.

**The person**
- There is no table of people. The name is `memberships.display_name`, one in each organization, from 2 to 80 characters, chosen when creating an organization or accepting an invitation. Clients can only read `memberships`, and no function changes the name.
- The name appears in the menu, ranking, TV, sales, goals, members and audit. The audit shows the current name of the author and of the seller, not the one of that time (`supabase/migrations/20270104120000_settings.sql:327`).
- A change in `memberships` already tells the open TVs (`supabase/migrations/20261231120000_tv_mode.sql:446`).
- The app reads the signed-in person from the claims of the session on every page (`src/server/auth/service.ts:12`), without a query. Supabase Auth keeps data of each user there, which the user can change. Changing it does not change the token of the session that is already open.
- The bottom of the menu shows name and role, without a link (`src/app/org/[orgId]/menu.tsx:78`). In the prototype it opens the profile.

**TV mode**
- The TV of the secret link does not look at the session (`src/app/tv/page.tsx:25`), although the browser that opens it can have one. TV mode inside the app belongs to a member.

**Project rules that apply:** rules in `src/server/`, Zod on every input, schema changes only in migrations, no new runtime dependency, repository in English, block on the page and in the database.

**Roles affected:** owner, manager and seller all get the profile page, each only with their own data. A non-member gets the 404 page, as in the other pages of an organization.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | A person can change their own name, in all their organizations at once. Each organization where it changes records it in its audit, with the old and the new name | As in the prototype. The record stops anyone from changing names without the owner knowing | user, 2027-01-01 |
| D2 | Without a choice, signed in or not, the language is the one of the browser. Pages before signing in have no selector | — | user, 2027-01-01 |
| D3 | The TV of the secret link follows its browser, always: also when the browser has someone signed in | A TV has nobody signed in, and the link shows the same to everyone | user, 2027-01-01; "always" is a technical proposal |
| D4 | Amounts and percentages are typed like today in both languages: `50000.00`. Messages and hints in Portuguese say so | One format to validate. Shown amounts follow the language | user, 2027-01-01 |
| D5 | The languages are English and Brazilian Portuguese. Of the languages that the browser prefers, in order, the first one that the app has counts: any Portuguese is `pt-BR`, any English is `en`. Without either, English | How browsers and sites agree on a language | technical proposal |
| D6 | The language is of the person, and not of the organization, and is saved in their user of Supabase Auth, which is already read on every page | No new table, and no extra query on each page; the user finds the app slow | technical proposal |
| D7 | The profile offers English and Português (Brasil), with the current language selected. Saving records the selected one, also when only the name changed. From then on the browser does not count anymore, and there is no option to go back to it | One rule, and it lets a person confirm the language that they see | prototype, technical proposal |
| D8 | The profile is a page of the organization, with the menu, opened from the name at the bottom of the menu. Name, email (read only), language and one button, "Save" | Prototype | prototype |
| D9 | If the names of the person differ between organizations, the field has the one of the open organization. "Without touching it" means equal to the name that the page showed when it opened, or to the last one that it saved, also if the name changed meanwhile in another tab: saving then changes no name. A new name replaces all, and a hint under the field says so | Choosing a language must not rename anyone | technical proposal |
| D10 | Saving also renews the session of this browser, so the page is already in the new language. Other tabs of the same browser change when they are reloaded. Another browser or device where the person is already signed in changes after its own session renews (up to one hour with the local settings): until then, its pages stay in the old language, new ones included. A page that was open while the session changed can mix the two languages until it is reloaded | Consequence of D6. Only after a change of language, which is rare | technical proposal |
| D11 | Everything that the app writes is translated: pages, titles, forms, messages, the questions of the confirmations, names read by screen readers, audit (old entries too), both TV modes, error and 404 pages. Dates, amounts, percentages, counts and lists follow the language. The currency and the order of names do not change | The request | technical proposal |
| D12 | What people wrote stays as it is: names of companies, people, products, calendar dates and tokens, and the demo data | It is data | technical proposal |
| D13 | The answers of the webhook, and the logs, stay in English | They are an interface for other systems, and a language in them would break who reads them | technical proposal |
| D14 | The confirmation email, with its subject, goes in the language that the sign-up page had. That language is kept apart and is not a choice: D2 still holds for the new person | It is part of signing up; otherwise a Portuguese page sends an English email | technical proposal |
| D15 | No new dependency. The texts are in files of the repository, grouped by area, with the whole sentence in each language and never pieces to join. One has its own form and everything else, zero included, is plural ("0 vendas"). Typescript refuses a text that lacks a language, and a test refuses a text fixed in `src/app`, `src/components`, `src/lib` or `src/server`, except the webhook, the logs, errors for developers, and proper names such as the one of the app | Two languages do not need a library, and rare messages of the server are the ones that nobody sees in the browser | technical proposal |
| D16 | The browser gets the texts of the components of the page, in both languages, and not the ones of the whole app. The JavaScript of a page grows at most 15 KB, compressed | Performance is the next stage; pages must not get much heavier | technical proposal |
| D17 | In the audit, the change of name is of a new subject, "Members" | None of the existing subjects is about people. "Done by" filters the author, not what was done | technical proposal |
| D19 | One "Save" writes the name first, in all organizations or in none, and then the language. If the language fails, the message says that the name was saved and the language was not, the form keeps what was typed, and saving again finishes without a second audit entry | They are in two places, which cannot be saved as one operation | technical proposal |
| D20 | What the browser writes by itself follows the browser: messages of required fields, the field of a date, the buttons of a confirmation | The app cannot translate them, and for most people both languages are the same | technical proposal |
| D18 | The code, its comments and the docs stay in English. The Portuguese texts of the app are the exception, and the brief says so | Rule of the brief, §2 | technical proposal |

## 4. Acceptance criteria

**Language**
- [ ] **AC1** Given someone without a choice, the app follows the browser: with Portuguese first, or French, Portuguese and English in this order, it is in Portuguese; with English first, only other languages, or no preference at all, in English. This holds for sign-in, sign-up, invitation, creation of an organization, and inside the app.
- [ ] **AC2** Given a saved choice, whoever signs in gets it in any browser, on every page except the TV of the secret link. Browsers that were already signed in follow D10. Another person of the same organization keeps theirs. After signing out, the sign-in page follows the browser again.
- [ ] **AC3** After "Save", the page, the menu, the title and `<html lang>` are in the new language without a reload, and so are the pages opened next.
- [ ] **AC4** No page that was opened after the choice shows a text of the app in the other language: pages, dialogs, validation and error messages, success messages, titles, texts for screen readers, notices, 404 and error pages. Exceptions: D10, D12, D13 and D20.
- [ ] **AC5** In Portuguese, dates, months, weekdays, amounts, percentages, counts and lists are in the Brazilian format: `R$ 50.000,00`, `US$ 50.000,00`, `75,20%`, `1.042 vendas`, `26 de dez. de 2026`, `dezembro de 2026`. In English they are as today. The currency is always the one of the organization.
- [ ] **AC6** In both languages, `50000.00` is accepted, and `50000,00`, `50.000,00` and `50.000` are refused, with a message in the language of the person that explains the format. The same for the percentage of a goal.
- [ ] **AC7** The audit shows every entry, also the ones from before this story, in the language of who reads it.
- [ ] **AC8** The TV of the secret link uses the language of its browser, also when someone with another choice is signed in there. TV mode inside the app uses the one of the person.
- [ ] **AC9** The webhook answers exactly as before, whatever the `Accept-Language` of the request.
- [ ] **AC10** Who signs up on a page in Portuguese gets the email and its subject in Portuguese, with a link that works; in English, in English. The new person has no choice yet, and follows the browser.

**Profile**
- [ ] **AC11** Owner, manager and seller open their profile from the name in the menu, on wide and narrow screens. It has the name, with the hint of D9, the email (read only) and the language. Another organization's address gives the 404 page; signed out, the sign-in page.
- [ ] **AC12** A new name appears in every organization of the person, in the menu, members, sales and ranking, and an open TV changes by itself.
- [ ] **AC13** Each organization where the name changed has one audit entry, with the old and the new name, that only its owners and managers can read, and that the subject "Members" finds. Saving without changing the name writes none, and keeps names that differ between organizations, also when the name changed in another tab after the page was opened.
- [ ] **AC14** A name with fewer than 2 or more than 80 characters is refused on the page and in the database. Nobody can change the name of another person, on the page or calling the database directly.
- [ ] **AC15** A language other than the two is refused by the server. An unknown one in the data of the user counts as no choice.

- [ ] **AC15a** Who never chose sees the current language selected. Opening the page saves nothing, and saving makes it a choice.
- [ ] **AC15b** If the language cannot be saved after the name was, the message says it, the form keeps the values, and saving again writes no second audit entry. The name changes in all organizations or in none.

**Quality**
- [ ] **AC16** At 360, 1024 and 1440 px, in both themes and both languages, no page scrolls sideways and no text is cut without a way to read it. Contrast and keyboard as today.
- [ ] **AC17** No page logs a hydration error in either language.
- [ ] **AC17a** The JavaScript of sign-in, dashboard, sales, settings and TV mode grows at most 15 KB each, compressed, in the production build.
- [ ] **AC18** Lint, typecheck, build, `npm test`, `test:db` and `test:parity` are green, with new tests for the choice of language, the formats in both languages, the texts (none missing, none fixed in the code of D15), the change of name and its access.

## 5. Tasks

- [x] Measure the JavaScript of the pages of AC17a, before any change
- [x] Language — choice, provider, formats, texts by area, test against fixed texts
- [x] Pages, components and server messages — use the texts and formats
- [x] Migration, with the rollback SQL in the spec — function that changes the name, applied locally by the agent, remotely by the user
- [x] Generated types (`npm run db:types`)
- [x] Profile page, its action and service, link in the menu, audit entry
- [x] Confirmation email in two languages
- [x] Tests (Vitest and pgTAP)
- [x] Documentation — README, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md`
- [x] Manual test (spec §5)

**File List:**

New:
- `src/app/org/[orgId]/profile/page.tsx`
- `src/app/org/[orgId]/profile/profile-form.tsx`
- `src/components/language.tsx`
- `src/lib/format.ts`
- `src/lib/language.ts`
- `src/lib/say.ts`
- `src/lib/texts.ts`
- `src/server/language.ts`
- `src/server/profile/actions.ts`
- `src/server/profile/schema.ts`
- `src/server/profile/service.ts`
- `src/texts/amounts.ts`
- `src/texts/audit.ts`
- `src/texts/auth.tsx`
- `src/texts/calendar.ts`
- `src/texts/common.ts`
- `src/texts/dashboard.tsx`
- `src/texts/goals.ts`
- `src/texts/integrations.tsx`
- `src/texts/members.ts`
- `src/texts/messages.ts`
- `src/texts/notices.tsx`
- `src/texts/organization.tsx`
- `src/texts/period.ts`
- `src/texts/permissions.ts`
- `src/texts/products.ts`
- `src/texts/profile.ts`
- `src/texts/sales.tsx`
- `src/texts/settings.ts`
- `src/texts/tv.ts`
- `supabase/migrations/20270105120000_my_name.sql`
- `supabase/tests/profile.test.sql`
- `tests/lib/format.test.ts`
- `tests/lib/language.test.ts`
- `tests/server/language.test.ts`
- `tests/server/problems.ts`
- `tests/server/profile/schema.test.ts`
- `tests/server/profile/service.test.ts`
- `tests/texts.test.ts`

Changed:
- `README.md`
- `docs/PROJECT_BRIEF.md`
- `src/app/(auth)/layout.tsx`
- `src/app/(auth)/sign-in/page.tsx`
- `src/app/(auth)/sign-in/sign-in-form.tsx`
- `src/app/(auth)/sign-up/page.tsx`
- `src/app/(auth)/sign-up/sign-up-form.tsx`
- `src/app/error.tsx`
- `src/app/invite/[token]/accept-invitation-form.tsx`
- `src/app/invite/[token]/page.tsx`
- `src/app/layout.tsx`
- `src/app/not-found.tsx`
- `src/app/onboarding/create-organization-form.tsx`
- `src/app/onboarding/page.tsx`
- `src/app/org/[orgId]/audit/page.tsx`
- `src/app/org/[orgId]/audit/period-field.tsx`
- `src/app/org/[orgId]/dashboard/chart-card.tsx`
- `src/app/org/[orgId]/dashboard/charts.tsx`
- `src/app/org/[orgId]/dashboard/month-strip.tsx`
- `src/app/org/[orgId]/dashboard/page.tsx`
- `src/app/org/[orgId]/dashboard/seller-details.tsx`
- `src/app/org/[orgId]/dashboard/team-goals.tsx`
- `src/app/org/[orgId]/dashboard/top-products.tsx`
- `src/app/org/[orgId]/layout.tsx`
- `src/app/org/[orgId]/menu-bar.tsx`
- `src/app/org/[orgId]/menu.tsx`
- `src/app/org/[orgId]/organization-switcher.tsx`
- `src/app/org/[orgId]/sales/@modal/(.)[number]/not-found.tsx`
- `src/app/org/[orgId]/sales/[number]/page.tsx`
- `src/app/org/[orgId]/sales/[number]/sale-content.tsx`
- `src/app/org/[orgId]/sales/[number]/sale-forms.tsx`
- `src/app/org/[orgId]/sales/new-sale-dialog.tsx`
- `src/app/org/[orgId]/sales/page.tsx`
- `src/app/org/[orgId]/sales/sales-forms.tsx`
- `src/app/org/[orgId]/settings/company/calendar/calendar-forms.tsx`
- `src/app/org/[orgId]/settings/company/calendar/page.tsx`
- `src/app/org/[orgId]/settings/company/details-form.tsx`
- `src/app/org/[orgId]/settings/company/page.tsx`
- `src/app/org/[orgId]/settings/company/region/page.tsx`
- `src/app/org/[orgId]/settings/company/region/settings-forms.tsx`
- `src/app/org/[orgId]/settings/goals/goals-card.tsx`
- `src/app/org/[orgId]/settings/goals/goals-editor.tsx`
- `src/app/org/[orgId]/settings/goals/page.tsx`
- `src/app/org/[orgId]/settings/integrations/integration-card.tsx`
- `src/app/org/[orgId]/settings/integrations/page.tsx`
- `src/app/org/[orgId]/settings/integrations/token-forms.tsx`
- `src/app/org/[orgId]/settings/integrations/tv-dialog.tsx`
- `src/app/org/[orgId]/settings/integrations/tv-forms.tsx`
- `src/app/org/[orgId]/settings/integrations/webhook-dialog.tsx`
- `src/app/org/[orgId]/settings/layout.tsx`
- `src/app/org/[orgId]/settings/members/invitation-list.tsx`
- `src/app/org/[orgId]/settings/members/invite-dialog.tsx`
- `src/app/org/[orgId]/settings/members/invite-form.tsx`
- `src/app/org/[orgId]/settings/members/member-list.tsx`
- `src/app/org/[orgId]/settings/members/page.tsx`
- `src/app/org/[orgId]/settings/members/permissions-form.tsx`
- `src/app/org/[orgId]/settings/products/page.tsx`
- `src/app/org/[orgId]/settings/products/product-forms.tsx`
- `src/app/org/[orgId]/settings/tabs.tsx`
- `src/app/tv/[orgId]/page.tsx`
- `src/app/tv/celebration.tsx`
- `src/app/tv/company.tsx`
- `src/app/tv/controls.tsx`
- `src/app/tv/page.tsx`
- `src/app/tv/ranking.tsx`
- `src/app/tv/tv-screen.tsx`
- `src/components/attempt-notices-client.tsx`
- `src/components/copy-field.tsx`
- `src/components/end-tv-link-form.tsx`
- `src/components/form.tsx`
- `src/components/month-nav.tsx`
- `src/components/sign-out-button.tsx`
- `src/components/theme.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/sheet.tsx`
- `src/lib/amount.ts`
- `src/lib/form-state.ts`
- `src/lib/goal-shares.ts`
- `src/lib/money.ts`
- `src/lib/month.ts`
- `src/lib/period.ts`
- `src/lib/permissions.ts`
- `src/lib/podium.ts`
- `src/lib/tv-orders.ts`
- `src/lib/use-leave-warning.ts`
- `src/lib/weekdays.ts`
- `src/server/audit/schema.ts`
- `src/server/audit/service.ts`
- `src/server/audit/view.ts`
- `src/server/auth/actions.ts`
- `src/server/auth/schema.ts`
- `src/server/auth/service.ts`
- `src/server/calendar/actions.ts`
- `src/server/calendar/schema.ts`
- `src/server/calendar/service.ts`
- `src/server/form.ts`
- `src/server/goals/actions.ts`
- `src/server/goals/schema.ts`
- `src/server/goals/service.ts`
- `src/server/integrations/actions.ts`
- `src/server/integrations/schema.ts`
- `src/server/integrations/service.ts`
- `src/server/invitations/actions.ts`
- `src/server/invitations/schema.ts`
- `src/server/organizations/actions.ts`
- `src/server/organizations/menu.ts`
- `src/server/organizations/schema.ts`
- `src/server/organizations/service.ts`
- `src/server/permissions/actions.ts`
- `src/server/permissions/service.ts`
- `src/server/products/actions.ts`
- `src/server/products/schema.ts`
- `src/server/products/service.ts`
- `src/server/sales/actions.ts`
- `src/server/sales/schema.ts`
- `src/server/sales/service.ts`
- `src/server/tv/actions.ts`
- `src/server/tv/schema.ts`
- `src/server/tv/service.ts`
- `src/types/database.ts`
- `supabase/config.jsonc`
- `supabase/templates/confirmation.html`
- `tests/lib/goal-shares.test.ts`
- `tests/lib/money.test.ts`
- `tests/lib/month.test.ts`
- `tests/lib/period.test.ts`
- `tests/lib/permissions.test.ts`
- `tests/lib/podium.test.ts`
- `tests/server/actions.test.ts`
- `tests/server/audit/schema.test.ts`
- `tests/server/audit/service.test.ts`
- `tests/server/audit/view.test.ts`
- `tests/server/auth/auth.test.ts`
- `tests/server/calendar/service.test.ts`
- `tests/server/form.test.ts`
- `tests/server/goals/service.test.ts`
- `tests/server/integrations/service.test.ts`
- `tests/server/notices/route.test.ts`
- `tests/server/organizations/menu.test.ts`
- `tests/server/organizations/service.test.ts`
- `tests/server/permissions/service.test.ts`
- `tests/server/products/service.test.ts`
- `tests/server/sales/service.test.ts`
- `tests/server/tv/actions.test.ts`
- `tests/server/tv/routes.test.ts`
- `tests/server/tv/service.test.ts`

Deleted:
- `src/lib/count.ts`
- `src/lib/day.ts`
- `tests/lib/day.test.ts`

Outside Git: none.

## 6. Out of scope

- Selector of language before signing in (D2), and a language for the TV link (D3).
- Typing amounts with a comma (D4).
- Changing the email or the password, a photo, and changing the name of another person.
- Translating what the browser writes (D20), and refreshing by itself a page that was open before the choice (D10).
- Choosing a language before having an organization, because the profile is a page of one. Making the name of the open organization the one of the others without typing a new one.
- A language for the organization, other languages, and addresses by language.
- Translating the demo data, the answers of the webhook and the documentation.
- Making pages faster: the next stage. Notices of every blocked attempt: its own story.

## 6.1 Dependencies and risks

- V4 is merged (PR #12).
- The remote project needs the migration, and the new template and subject of the email, which the user applies.
- **R1** Portuguese texts are longer and can break the narrow layouts → AC16 checks both languages.
- **R2** Someone takes the name of another person → already possible when joining; the audit keeps both names (D1).
- **R3** A missed text stays in English → the test of D15, and AC4 in the browser.
- **R4** The server and the browser format the same value differently → AC17.
- **R6** The name is saved and the language is not → D19, AC15b.
- **R5** A large diff → little logic changes: texts move, and the tests that read texts keep English.

## 7. Analysis resolution

**Round 1 (NO-GO, 8/10) → rev. 2**
- C1 → D3, AC2 and AC8: the link always follows its browser; the sign-in page after signing out follows the browser.
- C2 → D14 and AC10. What the email says when someone signs up again before confirming is settled in the spec.
- C3 → D10 and AC4, with the recommended limit.
- C4 → D7 and AC15a.
- C5 → D19, AC15b and R6.
- C6 → D20, §6 and AC4, as recommended.
- C7 → D15, AC18.
- C8 → D16 and AC17a, with a number.
- C9 → D17 and AC13: the subject is "Members".
- C10 → D9 (hint) and §6.
- C11 → §2, D11 and D15.
- C12 → AC1, AC5 and AC6.

**Round 2 (NO-GO, 9/10) → rev. 3**
- C13 → D10 separates tabs from other browsers; AC2 and AC4 follow it.
- C14 → D9, AC11 and AC13.
- C15 → D15 and §5.

**Round 3 (GO, 10/10) → rev. 4**
- C16 → D9: also the last name that the page saved.
