# Story — Settings, goals, members, integrations and audit (V4)

> **Status:** Implemented (2026-12-31), rev. 3, tested by the user, pending merge. [Validation](validacao-v4-settings.md) approved in round 2. Analysis: GO in round 2, 10/10. [Spec](spec-v4-settings.md) approved in round 3, score 4.55
> **Branch (proposed):** `feat/v4-settings`
> **Original request:** "Goals (tela sem identidade)"; "members (ficou confusa, e a unica edicao é a permissao, que deveria abrir um modal n uma pagina separada)"; "settings (todas as configuracoes deveriam estar aqui e de forma muito mais organizada nao uma lista de coisas com rolagem, mas em abas doque é, empresa, metas, membros, integracoes...)"; "audit (n tenho mtoque dizer, fora o filtro de mes anterior e todos os meses, isso n deveria estar ali, qnd vc vai consultar algo ou alditar o filtro é na consulta;)"; "integracoes (ficou muito zoado, uma lista de coisas sem uma ideia doque realmente é)"; "exemplo as integracoes no formato de card para cada integracao, e com o icone dela". About the prototype: "Goals é uma informacao que deveria estar no dash, n deve mais ter uma tela no menu para ela, somente a configuracao"; "audit - ficou bem melhor mas o filtro nesse caso n pode ser preso ao mes, adicionei uma referencia para periodo tbm"; "company, ficou faltando dados da propria empresa, para alteracao, nome e afins"; "Goal - meta do mes ficou melhor onde esta, mas a forma que ficou disposta esta muito ruim, da pra ser lista, mas n pode ficar disponivel assim, precisa clicar e editar, e precisa de uma "validação" no total da meta, e mostrar qual o percentual do total da meta da empresa aquele vendedor representa, com isso os dias da semana, horario e feriados precisa de uma tela propria em settings, da pra ficar junto em company com as outras duas"; "members ficou perfeito, sem alteracoes"; "integrations ficou otimo tbm". Rule of the total: "permitir acima bloquear abaixo mostrando oque falta". Start: "fiz o merge, pode iniciar-demanda V4 na branch nova".
> From the brief: "Settings in tabs. Company has its details, the region, and the working days and days off. Goals are a list that opens for editing with a click and shows the share of the company goal of each seller. Saving is blocked while the goals of the sellers add up to less than the one of the company, and says how much is missing; more is allowed. Permissions in a dialog, integrations as cards, and a free period in the audit. Goals, Members and Integrations leave the menu."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — seven screens move or change, the goals of a month are saved together under a new rule of the database, two permissions end, and the organization gets new data.

---

## 1. Objective

What an owner or a manager configures is spread over four links of the menu and one long page. Goals are always open fields, one form for each person, and nothing says that they do not reach the goal of the company. Integrations is a long text page. The audit only looks at one month or at everything.

With this story, everything that configures the company is in Settings, in five tabs: Company, Goals, Products, Members and Integrations. The goals of a month are a list that opens for editing with a click, and a month can only be saved when the sellers cover the goal of the company. Permissions, invitations and integrations open in dialogs. The audit searches any period. The menu ends with four links.

It is the fourth of the five pull requests of the visual identity.

## 2. Findings

**Menu and pages**
- The menu has seven links (`src/server/organizations/menu.ts:12-34`). Goals and Members also appear for sellers with `view_goals` and `view_members`; Integrations only for the owner; Audit and Settings for owners and managers.
- Settings is one page with four cards: currency and time zone, a link to the products, working days, and TV mode (`src/app/org/[orgId]/settings/page.tsx:29-104`). Products is a page inside it.
- The content of a page is at most 56 rem wide, and up to 90 rem when it asks for it (`src/app/org/[orgId]/layout.tsx:26`).

**Goals**
- Each goal is a form with its own button (`goals/goal-form.tsx`), saved by `public.set_goal` and removed by `public.remove_goal` (`20261226120000_goals_and_settings.sql:122-219`), one at a time. Nothing compares the sellers with the company: the page only shows the difference (`goals/page.tsx:12-16`).
- Both functions refuse a closed month (`SG003`), someone who is not a seller (`SG004`) and an invalid amount (`SG005`), and write one entry of the audit for each change. The dashboard and the TV hear about each change from a trigger, and `goal_versions` keeps what the daily goals of past days need (`20261230120000_working_days.sql:80-128`).
- **The demo breaks the new rule:** its company goals are rounded up from the sum of the sellers, on purpose (`scripts/generate-seed.ts`, "Rounded up, so that the demo shows a difference"). In 43 of its 48 months the sellers are below the company.
- Members cannot be removed and roles cannot change in the app, so the sum of a month only changes with the goals. A new seller starts without a goal.

**Permissions**
- `view_goals` opens the page Goals and the table `goals`; `view_members` opens the page Members and every row of `memberships`; `view_goals` also shows the names of the sellers (`20261227120000_sales_and_permissions.sql:558-573`). Both are on by default. The dashboard and the TV do not read them: each of their parts has its own permission and a function of the database gives its data.
- Turning a part of the dashboard on warns when it shows what `view_goals` or `view_members` hides (`src/lib/permissions.ts`, `shows`).
- Permissions open on a page of their own and go back to Members after saving (`members/[sellerId]/permissions/`).

**Company**
- An organization has a name, a currency and a time zone. Nothing changes the name after it is created. Members can only read some columns (`20261226120000_goals_and_settings.sql:342-343`), and the time zone comes from a function for owners and managers.
- The name appears in the menu, in the list of organizations, on the invitation, in the notice of blocked attempts and on the TV (`src/app/tv/tv-screen.tsx:113`). Open TVs hear about a new time zone (`20261231120000_tv_mode.sql:466-470`), but not about a name, which today cannot change.

**Integrations**
- The webhook (address, example, tokens, seller codes) is only for the owner. TV mode (what it shows, the link) is in Settings, for owners and managers.

**Audit**
- `public.audit_entries` filters by one month or by none (`20270101120000_audit.sql:108-177`). The filters stay in the address, with 50 entries per page.
- Three details of the notice of S5b were left for this story (V1 §6, `validacao-s5b-audit.md`, Notes): the number of a notice that comes back during a slow dismissal includes the dismissed attempts; "See the audit" takes the person to the audit even if they already opened another page; and the focus of the keyboard is lost after "Dismiss".

**Project rules that apply:** a block exists on the page and in the database (user, 2026-12-28); sellers never reach Settings, "nem visual nem pela api" (user, 2026-12-26); every tenant table has RLS; every write goes to `audit_log`; no new runtime dependency.

**Roles affected:** owner and manager configure everything but the webhook and the invitations, which are only for the owner. A seller sees Dashboard and Sales. Someone who is not a member gets the 404 page.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The menu has Dashboard, Sales, Audit and Settings. Goals, Members and Integrations become tabs of Settings | "todas as configuracoes deveriam estar aqui" | user, 2026-12-31 |
| D1a | The tabs are Company, Goals, Products, Members and Integrations, in this order. Settings opens on Company. Each tab has its own address, and loads only its own data | A tab can be linked, reloaded and reached with the back button. The user finds the app slow | user (tabs); addresses and data: technical proposal |
| D1b | The old addresses of Goals, Members, Integrations and the permissions of a seller lead to the new tabs. The one of the permissions leads to Members, without opening the dialog. For a seller, all of them are the 404 page | Saved links keep working | technical proposal |
| D2 | Only owners and managers open Settings. A seller gets the 404 page in every tab, and the database lets them change nothing of what is there. They still read what their own pages need: the name and the currency of the organization, their own permissions, and the products when they can record sales (V2 D21) | "nem visual nem pela api" | user, 2026-12-26 |
| D3 | The permissions "Goals" and "Members" end. A seller sees goals and names only in the parts of the dashboard that they have. Outside those parts, the database no longer gives a seller any goal, nor any member but themselves | The pages that they opened no longer exist for sellers | user, 2026-12-31 |
| D3a | Whoever has them loses them in the migration, and the database refuses to give them again. The audit still explains old changes with their names | The history does not change | technical proposal |
| D3b | The warnings about what these two hid end with them. The ones between parts of the dashboard stay | There is nothing left to compare with | technical proposal |
| D4 | Company has three parts, company details, region and working calendar, with a menu beside them. One is open at a time, each with its own address. Company opens on the details | "precisa de uma tela propria em settings, da pra ficar junto em company com as outras duas"; no long page | user, 2026-12-31 |
| D4a | The details are company name, legal name, tax ID, contact email, phone and website. Only the name is required. Owners and managers change them, and the audit records it with the values before and after | The user chose the six of the prototype and who changes them | user, 2026-12-31 |
| D4b | The rules of the fields: name from 2 to 80 characters, as when creating it; legal name up to 120; tax ID up to 40, in any format; email valid, up to 254; phone up to 30, with digits, spaces and `+ ( ) . -`, and at least one digit; website up to 200, starting with http:// or https:// | Companies of any country; the database checks the same limits | technical proposal |
| D4c | Only the name appears elsewhere: in the menu, in invitations, in the notice and on the TV. Open TVs hear about a new name at once, as they do about the time zone. The other five are read only by owners and managers | Data that sellers have no use for | technical proposal |
| D4d | The region has the time zone and the currency, with the rules of today. The calendar keeps its rules; adding a date happens in a dialog | Only the layout changes | user (prototype); technical proposal |
| D5 | The tab Goals shows one month: the goal of the company, the total of the sellers with a bar, and a list with the share and the goal of each seller. The total has amounts and how much is missing or above, without a percentage, which could round up to 100%. It opens on the current month and goes to others, also future ones | The request, and the prototype | user, 2026-12-31 |
| D5a | "Edit goals" turns the list into fields, all of the month together, with one "Save goals" and one "Cancel". Closed months have no "Edit goals" | "precisa clicar e editar". The rule of the total only makes sense for the whole month | user, 2026-12-31 |
| D5b | The share is the goal of the seller divided by the one of the company. While editing, each seller has a field for the percentage and one for the amount, and each fills in the other. Percentages have two decimals and amounts are rounded to cents. Only the amount is saved. Zero or an empty field means no goal. The share is that of the amount, so typing 33.33 three times leaves a part missing, which D6 shows. Without a company goal there is no share, and the fields of percentage are off | "mostrar qual o percentual do total da meta da empresa"; the fields come from the prototype | user, 2026-12-31 (prototype) |
| D5c | Changing the goal of the company while editing keeps the amounts and changes the percentages | The amount is what is saved | technical proposal |
| D5d | While a field is not valid, it says what is wrong and "Save goals" is off. Amounts are typed as today, without commas. The other months are hidden while editing. With something changed, a link of the tabs or of the menu, a reload and closing the page ask first; the back button does not, and loses it | A month has many fields to lose | technical proposal |
| D6 | A month is only saved when the goals of the sellers add up to at least the goal of the company. Below, the page says how much is missing and the button is off; above is allowed, and the page says by how much. The database refuses it too | "permitir acima bloquear abaixo mostrando oque falta" | user, 2026-12-31 |
| D6a | The rule also applies when no seller has a goal: with sellers in the organization, the company goal has to be distributed. Without any seller, it can be saved alone | The user chose the strict rule | user, 2026-12-31 |
| D6b | Without a company goal, the goals of the sellers have no minimum. An empty field means no goal | There is nothing to compare with; it is how goals are removed today | technical proposal |
| D6c | Months that already are below stay as they are, and say how much is missing. The rule applies when someone saves them. Closed months never change | Nobody can fix the past, and an update must not change goals | technical proposal |
| D6d | The month is saved whole or not at all. Only the goals that changed are sent, so a goal that someone else changed meanwhile and this person did not touch stays. The rule is checked with what is in the database at that moment | Two people can have the page open | technical proposal |
| D6g | When two people change the same goal, the last to save wins, as today. When the database refuses the month, the page keeps what was typed, says how much is missing, and explains that someone may have changed other goals and that "Cancel" shows the current ones | The refusal has to make sense for who sees a total that is enough | technical proposal |
| D6e | The functions that saved and removed one goal end | They would be a way around the rule | technical proposal |
| D6f | The audit keeps one entry for each goal that changed, as today | The entries stay comparable | technical proposal |
| D7 | The goals of the demo change so that every month follows the rule: the goal of the company is rounded down from the sum of the sellers instead of up. Goals of sellers, sales and names stay the same | The demo should not open with a month that cannot be saved | technical proposal |
| D8 | The tab Products is the list of V2, inside the tabs, with "New product" at the top | V2 D19 | technical proposal |
| D9 | The tab Members lists the people with their role and a summary of their access: "6 of 8 permissions" for sellers, "Everything, except invitations and the webhook" for managers, and "Everything" for the owner. "Permissions" opens a dialog, with the options and warnings of today | "members ficou perfeito"; "deveria abrir um modal" | user, 2026-12-31 |
| D9a | "Invite" opens a dialog and pending invitations are a list below, both only for the owner. The link appears in the dialog, once | The prototype and the rules of today | user, 2026-12-31 |
| D10 | The tab Integrations has one card for each integration, with its icon, what it does, its situation and "Configure", which opens everything of it in a dialog. They are the sales webhook, only for the owner, and TV mode. In the list of seller codes, who cannot record sales has a link to Members, where the permissions are | "integracoes no formato de card para cada integracao, e com o icone dela" | user, 2026-12-31 |
| D10a | The webhook is active with at least one token that was not revoked, and TV mode with a link. Otherwise the card says "Not connected" | It is what makes each one work | technical proposal |
| D11 | The dialogs with something typed, or with a link or a token that appears only once, do not close with a click outside. Escape and their buttons do. None closes while it is saving | As in V3 D10a | technical proposal |
| D12 | The audit searches a period: today, yesterday, last 7 days, last 30 days, this month, last month, this year, all time, or any two days. It opens on the last 30 days | "o filtro nesse caso n pode ser preso ao mes"; the options come from the prototype | user, 2026-12-31; default: technical proposal |
| D12f | A ready option stays relative: a link to "last 7 days" always means the 7 days until today, today included. An old address with a month shows that month as two days, or "this month" for the current one, and one with all months shows all time | Saved links and open notices keep working | technical proposal |
| D12a | Choosing the period, the subject or the person does not search yet: "Search" does | "o filtro é na consulta" | user, 2026-12-31 |
| D12b | The period opens a panel with the ready options, two fields for the days, and a month to pick them from. A ready option closes the panel. Two days need "Apply"; "Cancel", Escape and a click outside keep the period of before. Days after today cannot be chosen, and two days in the wrong order are swapped. One day alone is a period of that day | The prototype. The fields serve who does not use the mouse | user (prototype); technical proposal |
| D12c | Days are the ones of the organization, in its time zone. The filters stay in the address, and an invalid one is ignored | As today | technical proposal |
| D12d | Entries are grouped by day, with "Today" and "Yesterday", an icon for each subject, and the values before and after. Blocked attempts stand out with a color and with their text | The prototype | user, 2026-12-31 |
| D12e | The card of the TV link that appears with the subject TV stays, and its link leads to Integrations | It is where the notice leads, to turn the link off (S5b) | technical proposal |
| D13 | The three details of the notice (§2) are fixed | Left for this story in V1 | user, 2026-12-31 (split) |
| D14 | Settings and Audit are up to 64 rem wide | The lists have more columns; the longest line stays readable | technical proposal |
| D15 | No new runtime dependency. The calendar of the period is our own | Project rule | project rule |

## 4. Acceptance criteria

**Menu and tabs**
- [ ] **AC1** Owners and managers see Dashboard, Sales, Audit and Settings; sellers see Sales, and Dashboard with at least one of its parts. Every page of Settings marks Settings in the menu and its tab.
- [ ] **AC2** Settings opens on Company. Each tab opens from its address, after a reload and with the back button. The old addresses lead to the new ones, keeping the month of Goals. Company shows one part at a time, and each one opens from its address.
- [ ] **AC3** A seller, whatever their permissions, gets the 404 page in every tab and in the old addresses. Calling the database directly, they get no goal, no member but themselves, none of the five other details of the company, and cannot change the details, the region, the calendar, the goals, the products, the permissions or the TV. A seller who can record sales still records one, and the sales of a seller still show their own name. A member of another organization gets nothing.

**Company**
- [ ] **AC4** Owners and managers change the six details. The new name appears at once in the menu, and an open TV changes to it by itself. An invalid field keeps everything typed and says what is wrong, and the database refuses it too. An empty optional field clears it. The audit has one entry with only what changed; under the subject Settings; saving without a change writes none.
- [ ] **AC5** Region and working calendar do what they do today, each in its part. A date is added in a dialog.

**Goals**
- [ ] **AC6** The tab shows the goal of the company, the total of the sellers, how much is missing or above, and the share and goal of each seller. Without a company goal, and without a seller goal, it says so. There are no fields before "Edit goals". A closed month says so and has no button.
- [ ] **AC7** Given a company goal of 100000.00, typing 25 in the percentage fills 25000.00 in the amount, and typing 30000 in the amount shows 30.00. Typing 33.33 fills 33330.00. Zero in either one is the same as no goal. An amount or a percentage with a comma or with three decimals says what is wrong and turns "Save goals" off. "Cancel" restores what was saved. Leaving with something changed asks first, as in D5d.
- [ ] **AC8** Given a company goal of 100,000.00 and sellers with 99,999.99, the page says that 0.01 is missing and "Save goals" is off. With exactly 100,000.00 or more it saves. A direct call to the database with less is refused and changes nothing.
- [ ] **AC9** With sellers in the organization and none with a goal, the company goal cannot be saved. Without sellers it can. Without a company goal, any goals of sellers can.
- [ ] **AC10** Given two people editing the same month, the second to save does not undo a goal that only the first changed. If the sum ends below, the second one is refused, with how much is missing and the text of D6g, and nothing typed is lost.
- [ ] **AC11** Saving changes the dashboard, and the TV hears about it. The daily goals of past days do not change. The audit has one entry for each goal that changed.
- [ ] **AC11a** The migration changes no goal. An open month that already is below shows how much is missing, and saving any change in it needs the rule.
- [ ] **AC12** In the demo, no month has the sellers below the company, and the goals of the sellers are the ones of before.

**Products**
- [ ] **AC12a** The tab lists the products, and creates, edits, archives and restores them as today. The links to the list from a new sale and from the webhook lead to it.

**Permissions and members**
- [ ] **AC13** The dialog has the eight permissions in two groups, Sales and Dashboard, with the warnings that still apply. After saving, it closes, the list has the new number, and the page says whose permissions were saved. The database refuses the two that ended. An audit entry from before still names them.
- [ ] **AC14** After the migration, a seller keeps every other permission. New sellers get the default ones without the two.
- [ ] **AC15** Only the owner sees "Invite" and the invitations. The link of an invitation appears in the dialog and can be copied.

**Integrations**
- [ ] **AC16** The owner sees two cards and the manager only TV mode. Each card says its situation as in D10a. Everything that the pages of today do for the webhook and for TV mode works in the dialogs, and a new token or link appears once.

**Audit**
- [ ] **AC17** Each ready period, and any two days, finds the entries of those days in the time zone of the organization, both days included. Around midnight, an entry is in the day that the page shows for it. Subject, person and period work together, survive a reload, and stay when going to older entries. Nothing is searched before "Search". An old address with a month finds that month.
- [ ] **AC18** The period can be chosen with the mouse and with the keyboard only. Escape closes the panel without changing it.
- [ ] **AC19** The notice still opens the audit with every blocked attempt, whatever its date, with the card of the TV link, where it can be turned off.
- [ ] **AC19a** Entries are under the title of their day, with "Today" and "Yesterday" in the time zone of the organization. Blocked attempts stand out, and their text says that they were blocked. Older pages repeat the title of the day where they start.

**Notice**
- [ ] **AC20** After a slow dismissal with a new attempt meanwhile, the number counts only the new ones. Who opened another page while "See the audit" was waiting stays there. After "Dismiss", the focus goes to the next notice, or to the content of the page.

**All**
- [ ] **AC21** Dialogs keep the focus inside, return it to what opened them, and follow D11.
- [ ] **AC22** At 360, 1024 and 1440 px, in both themes, no page scrolls sideways, texts have a contrast of 4.5:1, and nothing is told only by a color.
- [ ] **AC23** Lint, typecheck, build, `npm test`, `test:db` and `test:parity` are green, with new tests for the menu, the details of the company, the rule of the goals, the end of the two permissions, and the period.

## 5. Tasks

- [x] Migration: details of the company, `set_goals`, end of `set_goal` and `remove_goal`, end of the two permissions, period of the audit. The rollback is in the spec. Applied locally by the agent, remotely by the user
- [x] `npm run db:types`; `scripts/generate-seed.ts` and `npm run db:seed` (D7)
- [x] `src/lib/permissions.ts` and what lists permissions; menu; old addresses
- [x] `src/server/{organizations,goals,permissions,audit}/`
- [x] `src/app/org/[orgId]/settings/` with its tabs; removal of the pages that moved
- [x] `src/app/org/[orgId]/audit/` and the period
- [x] `src/components/attempt-notices-client.tsx`
- [x] Tests: Vitest and pgTAP
- [x] Documentation: `README.md`, `docs/PROJECT_BRIEF.md` (data model, table of roles, V4)
- [x] Manual test (spec §5)

**File List:** (all in Git, no file outside it)

- **New, database:** `supabase/migrations/20270104120000_settings.sql`
- **New, shared:** `src/components/ui/popover.tsx`, `src/lib/{amount,created-tokens,goal-shares,period,use-leave-warning}.ts`
- **New, settings (`src/app/org/[orgId]/settings/`):** `layout.tsx`, `tabs.tsx`, `company/{layout,page,details-form}.tsx`, `company/region/page.tsx`, `company/calendar/page.tsx`, `goals/{goals-card,goals-editor}.tsx`, `members/{member-list,invite-dialog}.tsx`, `integrations/{integration-card,webhook-dialog,tv-dialog}.tsx`
- **Moved and changed (to `src/app/org/[orgId]/settings/`):** `settings-forms.tsx` to `company/region/`, `calendar-forms.tsx` to `company/calendar/`, `tv-forms.tsx` to `integrations/`, `goals/page.tsx`, `members/{page,invite-form,invitation-list}.tsx`, `members/[sellerId]/permissions/permissions-form.tsx` to `members/`, `integrations/{page,token-forms}.tsx`
- **New, audit:** `src/app/org/[orgId]/audit/period-field.tsx`
- **New, tests:** `tests/lib/{created-tokens,goal-shares,period}.test.ts`, `tests/next-config.test.ts`, `tests/server/permissions/service.test.ts`
- **Changed, app:** `next.config.ts`, `src/app/org/[orgId]/{layout,menu}.tsx`, `src/app/org/[orgId]/audit/page.tsx`, `src/app/org/[orgId]/settings/page.tsx`, `src/app/org/[orgId]/settings/products/{page,product-forms}.tsx`, `src/app/tv/use-tv-data.ts`
- **Changed, components:** `src/components/{attempt-notices-client,end-tv-link-form,month-nav}.tsx`, `src/components/ui/dialog.tsx`
- **Changed, shared:** `src/lib/{live,notices,permissions}.ts`, `src/types/database.ts`
- **Changed, server (`src/server/`):** `amount.ts`, `audit/{schema,service,view}.ts`, `calendar/actions.ts`, `goals/{actions,schema,service,summary}.ts`, `integrations/{actions,service}.ts`, `invitations/actions.ts`, `organizations/{actions,menu,schema,service}.ts`, `permissions/{actions,service}.ts`, `tv/actions.ts`, `webhooks/schema.ts`
- **Changed, demo:** `scripts/generate-seed.ts`, `supabase/seed.sql`
- **Changed, SQL tests (`supabase/tests/`):** `audit`, `calendar`, `dashboard`, `dashboard_seed`, `goals`, `permissions`, `sales`, `settings`, `tenant_isolation`, `tv` and `webhook` (`.test.sql`)
- **Changed, Vitest (`tests/`):** `lib/{notices,paths,permissions}.test.ts`, `server/actions.test.ts`, `server/audit/{schema,service,view}.test.ts`, `server/goals/{schema,service,summary}.test.ts`, `server/integrations/service.test.ts`, `server/organizations/{menu,schema,service}.test.ts`, `server/permissions/schema.test.ts`, `server/tv/actions.test.ts`, `server/webhooks/schema.test.ts`
- **Changed, docs:** `README.md`, `docs/PROJECT_BRIEF.md`
- **Removed:** `src/app/org/[orgId]/goals/goal-form.tsx`, `src/app/org/[orgId]/members/[sellerId]/permissions/page.tsx`

## 6. Out of scope

- V5: Portuguese, the page of the profile, and changing one's own name.
- Business hours (user, 2026-12-31: "ignora o horario, fica de fora").
- Removing members, changing roles, and copying the goals of another month.
- The number of sales of each product in the list of Settings, which the prototype has.
- Using the legal name, tax ID, email, phone and website anywhere else.
- Exporting the audit.
- Notices of blocked attempts of signed-in members, and performance: their own stories.

## 6.1 Dependencies and risks

- Depends on V3, merged in pull request #11.
- **R1** The migration removes functions and permissions that the app of before uses → between the migration and the deploy, that app cannot save goals, nor permissions with one of the two turned on. The dashboard, sales, the webhook and the TV keep working. The page Audit of before also stops, because the function changes its filters. Migration first, deploy right after.
- **R1a** The rollback cannot tell which sellers had the two permissions → it leaves them off, so that nobody starts to see what a manager hid. Managers turn them on again by hand.
- **R2** Values of an enum cannot be removed → the two permissions stay in the type, and a check of the table refuses them.
- **R3** Sellers who only used the pages Goals and Members lose them → decided by the user (D3).
- **R4** Hosted organizations can have open months below the rule → D6c: they stay, and must be fixed on the next change.
- **R5** The dialog of the webhook is long → it scrolls inside, and the tokens come before the example.
- **R6** The reference image for the period that the user mentioned did not arrive → the period follows the prototype. The user was told on 2026-12-31 and can still send it.
- **R7** Many SQL tests save goals with the functions that end, or use the two permissions, and `dashboard_seed.test.sql` has the sums of the goals of the demo → the spec lists them.

## 7. Analysis resolution

**Round 1 (NO-GO, 8/10)**
- C1 → fixed in §2, D4c and AC4: the TV shows the name and hears about a new one.
- C2 → fixed in D2 and AC3.
- C3 → fixed in D4 and AC2.
- C4 → fixed in D5b, D5d and AC7. The total shows amounts and not a percentage, so 99,999.99 of 100,000.00 never reads as 100%.
- C5 → fixed: AC11a (D6c), AC12a (D8), AC19a (D12d), AC19 and D12e, and the subject in AC4.
- C6 → recorded in R6. The user was asked in the conversation; it does not block, because the prototype that they saw has a period.
- C7 → fixed in R1 and R1a.
- C8 → fixed in D12b, D12f and AC17.
- C9 → fixed in D5d, D6g, AC7 and AC10.
- C10 → fixed in D1b, D9, D10 and D10a.
- C11 → fixed in D1a, R7 and §5.

**Round 2 (GO, 10/10)**
- C12 → fixed in D5 and AC7.
- C13 → fixed in D5d and AC7.
- C14 → fixed in R1.
- C15 → fixed in D12f.
