# Story — Themes, side menu and sign-in (V1)

> **Status:** Implemented (2026-12-31), tested by the user, merge pending. [Validation](validacao-v1-look-and-menu.md): APPROVED in round 1. Analysis: GO in round 2, 10/10. [Spec](spec-v1-look-and-menu.md) approved in round 2, score 4.8.
> **Branch:** `feat/v1-look-and-menu`
> **Original request:** "nessa pasta dexei duas pastas para identidade visual, tema escuro e claro, com tons de verde, so seguir as intrucoes [...] coisas que devem ser resolvidas 1. loguin (tela branca chapada com form no meio)". About the prototype: "Login inverte imagem com o form", "Menu - aprovado". About the split in 5 pull requests, of which this is the first ("Temas, menu e login"): "a divisao das pr esta aceita".
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** STANDARD — no change in the database or in access rules, but every page changes its look.

---

## 1. Objective

The app works, but it looks like an unfinished template: default colors and font, a white sign-in page with a form in the middle, and seven text links as a menu. This is a public portfolio, so the first impression matters.

With this story, the app has its own look in green, with a light and a dark theme that each person chooses. A side menu replaces the links on top, and the sign-in and sign-up pages get a two-part layout. Later stories redo the content of each page on top of this.

The user approved the look in a navigable prototype. It stays outside the repository, with the two design guides and the reference images. This story and its spec hold everything that the implementation needs from them.

## 2. Findings

**Look today**
- `src/app/globals.css:51-118` has the neutral colors that shadcn/ui generates, for light and dark. Nothing ever sets the class `dark` that `:5` expects, so the dark theme is unreachable.
- `src/app/layout.tsx:5-13` loads Geist and Geist Mono. No page or component uses `font-mono`, but the browser uses it in `<code>` and `<pre>` through Tailwind.
- No page has a color of its own: outside `src/components/ui/`, a search for color classes and hex values finds nothing. Colors come from the variables, so changing them reaches every page. Charts read `--chart-1` (`dashboard/charts.tsx:24,73,154,236`), and so does the progress bar (`dashboard/progress-bar.tsx:4-6`).
- TV mode uses the same variables: `src/app/tv/celebration.tsx:59` (`bg-primary`), `company.tsx:61` and `ranking.tsx:34`.
- Only card and dialog titles use the font for titles (`src/components/ui/card.tsx:40`, `alert-dialog.tsx:126`). Those in `src/components/month-nav.tsx:35`, `integrations/page.tsx:22`, `settings/calendar-forms.tsx:160` and TV mode do not.
- `src/app/favicon.ico` came with the initial template (`c08497b`).

**Menu today**
- `src/app/org/[orgId]/layout.tsx:18-43` has a header with the organization, "New organization", "Sign out" and the links. `:44` limits the content to `max-w-4xl`.
- `organization-nav.tsx:24-34` builds the links from flags: Sales for everyone, Dashboard with any permission of the dashboard, Goals and Members with their permission, Settings and Audit for owners and managers, Integrations for owners. The flags only hide links. Each page checks access again on the server.
- `organization-nav.tsx:42` marks a link only when the address is exactly the same, so a sale (`/sales/312`) or the permissions of a seller mark nothing.
- `organization-switcher.tsx` is a native select, shown only to people with more than one organization (`layout.tsx:20-24`).
- `listMyOrganizations` (`src/server/organizations/service.ts:20-36`) does not read the name of the person. `memberships.display_name` exists (`supabase/migrations/20261224120000_accounts_and_organizations.sql:24`) and members can select it (`:187`), limited by RLS.
- The notice of blocked attempts is the last item of a page in a column and sticks to the bottom (`src/components/attempt-notices-client.tsx:90`). The new layout has to keep that column.

**Pages outside an organization**
- `CenteredCard` (`src/components/centered-card.tsx`) is the whole page for sign-in, sign-up, onboarding, invitation, error and 404, and for TV mode without numbers (`src/app/tv/tv-screen.tsx:70-87`).
- `src/proxy.ts:10` runs on every path except static files, `favicon.ico` and webhooks. An icon with another address would be sent to the sign-in page (`src/server/supabase/session.ts:44-50`).

**Roles affected:** all, in looks only. Nobody gains or loses access to a page, an action or a value.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | Two themes, light and dark, in green, with the colors of the guides that the user chose | The identity of the product | user, 2026-12-31 |
| D2 | The side menu has a control with three options: light, dark and the one of the system | It is in the approved menu | user, 2026-12-31 (approved prototype) |
| D2a | Without a choice, the app follows the system | It is what the person already chose for everything else. The prototype started on light | technical proposal |
| D3 | The choice is saved in the browser, not in the account. Every page uses it, also those without the menu: sign-in, sign-up, onboarding, invitation, error, 404 and TV mode | A person may want dark at home and light at work, and it needs no request and no table | technical proposal |
| D4 | The page opens in the right theme, without showing the other one first | A white flash in the dark theme looks like a defect | technical proposal |
| D5 | Outfit for titles, never heavier than 500, and Inter for text, in both themes. Code keeps Geist Mono | One family for one product. The dark guide asks for both. The light one accepts Inter but names other fonts for titles, so Outfit there is a deviation, seen by the user in the prototype | technical proposal, shown to the user on 2026-12-31 |
| D6 | The green of charts and progress bars is darker than the one of buttons in the light theme | The green of the buttons is too light for thin marks on white | technical proposal, shown to the user on 2026-12-31 |
| D6a | The borders of fields are stronger than in the guides and in the prototype, in both themes. Lines that only separate things stay light | Theirs have a contrast below 2:1, and a field is hard to find without its border | technical proposal |
| D6b | The keyboard focus is a solid outline in the green of the charts | Today's ring is half transparent and hard to see | technical proposal |
| D7 | On wide screens the menu is on the left, always visible: brand, organization, links with icons, theme, name and role of the person, and sign out. On narrow screens a button opens the same menu over the page | Approved | user, 2026-12-31 ("Menu - aprovado") |
| D7a | "Wide" starts at 1024 px, for the menu and for D11 | With the menu open, a narrower screen leaves less than 800 px for tables. It is a standard width of Tailwind. The prototype used 820 px | technical proposal |
| D8 | The menu keeps the links that exist today, with the same rules, in this order: Dashboard, Sales, Goals, Members, Integrations, Audit, Settings | The approved menu has only Dashboard, Sales, Audit and Settings, because the other pages move into those in V4. Removing a link before that would leave a page out of reach | technical proposal |
| D9 | The organization in the menu opens a list with the organizations of the person and "New organization" | Both exist today in the header, and this is how the prototype shows them | user, 2026-12-31 (approved prototype) |
| D10 | A page inside a section, such as one sale, marks the link of the section | The person knows where they are | technical proposal |
| D11 | Sign-in and sign-up have two parts: a dark panel on the left, the form on the right. On narrow screens only the form shows | Request 1, and the correction of the user to the prototype | user, 2026-12-31 |
| D11a | The panel is dark in both themes. It has rising green bars, a dashed line for the goal and the sentence "Every sale, closer to the goal." Above the form is the brand. The titles are "Welcome back" and "Create an account" | As in the approved prototype, which had no sign-up. The drawing says nothing that a screen reader needs | user, 2026-12-31 (approved prototype); sign-up: technical proposal |
| D12 | Onboarding, invitation, error and 404 keep the card in the middle, with the brand above it. TV mode without numbers uses the same card, without the brand | They are one short message or form. On a TV the brand adds nothing | technical proposal |
| D13 | The content of the pages inside an organization only gets the new colors, fonts and components. Its organization and its width change in V2 to V4 | The accepted split in 5 pull requests | user, 2026-12-31 |
| D14 | TV mode gets the new colors and follows D3. Its layout changes in V3 | It uses the same variables. It has no menu, so no control of the theme | technical proposal |
| D15 | The icon of the browser tab is the one of the brand | The current one belongs to the template | technical proposal |
| D16 | No new runtime dependency | `radix-ui` and `lucide-react` are already installed | project rule |

## 4. Acceptance criteria

- [ ] **AC1** Every page uses the colors of the chosen theme, Outfit in titles, never heavier than 500, Inter in text and Geist Mono in code. Colors only come from the variables, also the shade behind a dialog or an open menu.
- [ ] **AC2** With the control in the menu, the person changes between light, dark and system at once, without reloading. The choice remains after reloading, after signing out, and in other open tabs of the same browser.
- [ ] **AC3** On "system", the app follows the browser, also when it changes while the page is open.
- [ ] **AC4** Opening or reloading any page, with or without the menu, in the dark theme never shows the light one first, and causes no error in the console. If the browser refuses to save data, the app works and follows the system.
- [ ] **AC5** From 1024 px of width, the menu stays on the left while the content scrolls. The menu scrolls by itself if it does not fit the height.
- [ ] **AC6** Below 1024 px, a bar on top has a button that opens the menu over the page. Choosing a link, Escape and a click outside close it. While it is open, the keyboard focus stays in it, and closing returns the focus to the button.
- [ ] **AC7** Each role and permission sees exactly the links that it sees today, in the order of D8. The current section is marked, also on a page inside it, and screen readers know it.
- [ ] **AC8** The menu shows the name of the person in that organization, and their role. "Sign out" works as today.
- [ ] **AC9** The organization in the menu lists the organizations of the person, marks the current one, opens the others, and leads to "New organization". It works with the keyboard.
- [ ] **AC10** Sign-in and sign-up show the panel on the left and the form on the right from 1024 px, and only the form below it, with the content of D11a. The forms do what they do today: errors, the message of the confirmation link, the destination after signing in, and the links between the two pages.
- [ ] **AC11** Onboarding, invitation, error and 404 show the brand above the card. TV mode without numbers does not.
- [ ] **AC12** The notice of blocked attempts still appears at the bottom right, above the page and below an open menu, and does not cover the last content of a page.
- [ ] **AC13** Text has a contrast of at least 4.5:1 with its background in both themes, and at least 3:1 for marks of charts, progress bars on their track, borders of fields, and the outline of the keyboard focus, which is always visible.
- [ ] **AC14** No page scrolls sideways at 360, 1024 and 1440 px, in both themes.
- [ ] **AC15** The tab of the browser shows the icon of the brand, also signed out.
- [ ] **AC16** Lint, typecheck, build and tests are green, with new tests for the links of the menu by role and permission, the marking of the section, the name of the person, the choice of theme, the contrast of the colors, and the icon without a session.

## 5. Tasks

- [x] `src/app/globals.css`, `src/app/layout.tsx` — colors, fonts and corners of both themes; a base rule for titles; the theme before the first paint
- [x] `src/components/ui/` — sizes and states of the existing components; new `dropdown-menu` and `sheet`
- [x] Titles outside cards, also in TV mode
- [x] Theme control
- [x] `src/app/org/[orgId]/layout.tsx` and menu components; `src/lib/` for the links
- [x] `src/server/organizations/service.ts` — the name of the person
- [x] `src/app/(auth)/` — layout in two parts
- [x] `src/components/centered-card.tsx` and its pages; brand; icon and `src/proxy.ts`
- [x] Tests (Vitest)
- [x] Documentation — README (features), `docs/PROJECT_BRIEF.md` (stories V1 to V5), `docs/specs/README.md`
- [x] Manual test (spec §5)

**File List:**

- New: `src/lib/theme.ts`, `src/components/theme.tsx`, `src/components/brand.tsx`, `src/components/ui/{dropdown-menu,sheet}.tsx`, `src/app/icon.svg`, `src/app/(auth)/{layout,auth-page}.tsx`, `src/app/org/[orgId]/{menu,menu-bar}.tsx`, `src/server/organizations/menu.ts`, `tests/colors.test.ts`, `tests/lib/theme.test.ts`, `tests/server/organizations/menu.test.ts`
- Changed: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(auth)/{sign-in,sign-up}/page.tsx`, `src/app/org/[orgId]/{layout,organization-switcher}.tsx`, `src/app/org/[orgId]/dashboard/{charts,progress-bar}.tsx`, `src/app/org/[orgId]/members/[sellerId]/permissions/permissions-form.tsx`, `src/app/org/[orgId]/settings/{calendar-forms,tv-forms}.tsx`, `src/app/tv/tv-screen.tsx`, `src/components/{centered-card,sign-out-button}.tsx`, `src/components/ui/{alert,alert-dialog,badge,button,card,input,native-select,table}.tsx`, `src/lib/paths.ts`, `src/proxy.ts`, `src/server/organizations/service.ts`, `tests/lib/paths.test.ts`, `tests/proxy.test.ts`, `tests/server/organizations/service.test.ts`, `tests/server/{goals,sales}/service.test.ts` (only the name in the fixture)
- Deleted: `src/app/favicon.ico`, `src/app/org/[orgId]/organization-nav.tsx`
- Documentation: `README.md`, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md`, this story

## 6. Out of scope

The other four pull requests. The user accepted the split and these decisions on 2026-12-31; each one gets its own story:

- **V2, Products and new sale:** a list of products and services in Settings, with a name and a price, without stock. A sale has one or more products, and their prices fill in but can change. A seller records only for themselves; owners and managers choose the seller. The webhook also requires the products.
- **V3, Dashboard, list of sales and TV mode:** the goals of the sellers and the best-selling products on the dashboard. The page Goals keeps its link until V4, because goals are still set there. Recording a sale happens in a dialog.
- **V4, Settings, members, integrations and audit:** Settings in tabs. Company has its details, the region, and the working days and days off. Goals are a list that opens for editing with a click and shows the share of the company goal of each seller. Saving is blocked while the goals of the sellers add up to less than the one of the company, and says how much is missing; more is allowed. Permissions in a dialog. Integrations as cards. A free period in the audit. Goals, Members and Integrations leave the menu.
- **V5, Portuguese and English:** a page for the profile of the person, where each one chooses their language.

Also out: business hours (user, 2026-12-31: "ignora o horario, fica de fora"), and the three known details of the notice of S5b, which belong with the audit in V4.

## 6.1 Dependencies and risks

- Depends on S5b, merged in pull request #7.
- **R1** Between V1 and V4, pages with the old organization live inside the new menu → accepted with the split. AC14 keeps them usable.
- **R2** Changing the shared components can break a page nobody looks at → the manual test goes through every page in both themes and at the three widths of AC14.
- **R3** A TV whose browser prefers dark changes to the dark theme → expected (D2a, D14).

## 7. Analysis resolution

**Round 1 (NO-GO, 8/10)**
- C1 → fixed: the default is now D2a, a technical proposal.
- C2 → fixed in D5, which states the deviation from the light guide.
- C3 → fixed with D6a.
- C4 → fixed in §6: Goals leaves the menu in V4, together with its editing, and V4 lists what was missing. D3 no longer describes the profile.
- C5 → fixed with D7a.
- C6 → fixed with D11a and AC10.
- C7 → fixed in §2, D5 and §5.
- C8 → fixed in D3, D14 and AC4.
- C9 → fixed in AC1, AC14 and AC16.
- C10 → fixed in §2 and in the README of the specs.

**Round 2 (GO, 10/10)**
- C11 → fixed with D6b and AC13.
- C12 → fixed in AC1.
- C13 → fixed in R2.
- C14 → fixed in AC13; the spec changes the track (§3.4).
