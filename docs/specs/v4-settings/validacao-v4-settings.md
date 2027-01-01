# Validation — Settings, goals, members, integrations and audit (V4)

## Round 1 — 2026-12-31

**Verdict:** REJECTED
lint ok · typecheck ok · tests 1241/1241 (`npm test`, 54 files) · test:db 1361/1361 (`npm run test:db`, 14 files, after `npx supabase db reset`) · parity 7/7 (`npm run test:parity`) · build ok (`npm run build`) · generated types up to date

Base `eef5e00`, with the working tree and the untracked files. Browser checks ran on the production build, port 3123, in Chrome, with scripts of the validator.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 / AC1, AC2 | OK | `src/server/organizations/menu.ts:12-50`, `next.config.ts:4-17`. Browser: menus of the three roles, each tab by address, back button, old addresses keep the month, signed out goes to sign-in with the new address |
| FR-2 / AC2, AC12a, NFR-1, NFR-2 | OK | `settings/layout.tsx`, `settings/tabs.tsx`; every page calls a service that checks again. Products: create, edit, archive, restore |
| FR-3 / AC3, AC13, AC14 | OK | Migration `20270104120000_settings.sql:8-41`. See "Access of a seller" |
| FR-4 / AC4 | OK | `organizations/service.ts` (`getCompanyDetails`, `setCompanyDetails`), migration `:42-154`. Browser: errors keep what was typed, the menu and an open TV get the new name, one entry with only what changed, none without a change |
| FR-5 / AC5 | OK | `company/region/`, `company/calendar/`. The date is added in a dialog and the focus returns |
| FR-6 / AC6, AC7 | OK | `goals/goals-card.tsx`, `goals/goals-editor.tsx`, `src/lib/goal-shares.ts`. 25 → 25000.00, 30000 → 30.00, 33.33 → 33330.00, zero, commas, third decimal, cancel, closed month. Leaving by tab, menu, list of organizations and reload asks first |
| FR-7 / AC8 to AC11a | OK | Migration `:156-277`, `goals/service.ts:70-91`. Missing 0.01 is off on the page and `SG042` with detail `0.01` through the API. Two windows: both changes stay, and saving again after the refusal keeps the goal of the other person. Two calls at the same time that together break the rule: only one is accepted |
| FR-8 / AC12 | OK | `scripts/generate-seed.ts:169-170`. A new run of the generator gives the same file; its diff has 43 lines, all company goals |
| FR-9 / AC13, AC15 | OK, with V2 | `members/member-list.tsx`, `permissions-form.tsx`, `invite-dialog.tsx`, `permissions/service.ts:9-35` |
| FR-10 / AC16 | **FAILURE (V1)** | Cards, roles, situation and dialogs are right. A new token does not stay until the dialog closes |
| FR-11 / AC17 to AC19a | OK | `src/lib/period.ts`, `audit/period-field.tsx`, `audit/service.ts`, `audit/view.ts`, migration `:279-355`. Number of entries compared with SQL for three periods; two days chosen only with the keyboard; "Older" and a reload keep the filters; old addresses with a month |
| FR-12 / AC20 | OK | `attempt-notices-client.tsx`, `src/lib/live.ts`. During a slow dismissal with a new attempt the notice said 2, and only the new one after it. Opening another page while waiting stays there. Focus goes to the next notice, then to `main` |
| FR-13 / AC23 | OK | `README.md`, `docs/PROJECT_BRIEF.md` |
| NFR-3 / AC21 | OK | `components/ui/dialog.tsx`. With the answer held back: permissions, invitation, product, token, TV link, and two forms of the webhook. Escape and a click outside do not close, there is no closing button, the focus stays inside |
| NFR-4 / AC22 | OK | 14 screens and dialogs at 360, 1024 and 1440 px in both themes: no page scrolls sideways and every text measured has 4.5:1 or more |
| Tests of §5.0 to §5.7 | OK | All exist and cover what the spec describes |
| Project rules | OK | Zod in every action, RLS, grants and `search_path`, no new dependency, no secret in the files that Git would include, nothing mentions ignored files |
| Story: tasks and File List | OK | They match the diff. The manual test stays for the user |

**Access of a seller** (API, signed in as a seller with all eight permissions). No goal, only their own membership, own sales with their name. `42501` for the five details and the time zone in the table. `42501` in 15 functions of Settings and of the audit, and in the 4 of products and tokens. The owner of another organization gets `42501` in the same 15. Nothing in the database changed. In the browser, 404 in the 8 addresses of Settings, in the 4 old ones and in Audit, for the seller and for the owner of another organization.

**Migration and rollback** (run again by the validator). Over a database seeded at `20270103120100`: 240 goals and 240 versions with the same md5; only 8 `view_goals` and 8 `view_members` rows left. The rollback of spec §3.1 gives exactly the schema of before, and the data except those 16 rows. The migration runs again and gives the same schema.

**Plan of the audit by period**, with 10,000 more entries per organization: `audit_log_organization_id_created_at_idx`, with the organization and both limits in `Index Cond`.

### Findings

#### V1 — FAILURE — A new token disappears before the dialog closes
Spec §3.7: "A token or a link that was just created stays until the dialog closes." `settings/integrations/token-forms.tsx:34` shows `state.created`, and the next answer of `createTokenAction` replaces it.

In the browser, with the dialog open all the time:
1. Create the token "Store": it appears, with "Copy it now: it will not be shown again."
2. Submit the same form with a label of only spaces: the error appears and the token is gone.
3. Creating a second token also removes the first one.

The token is stored only as a hash, so a person who had not copied it has to revoke it and create another. The page of before did the same, but the spec now says otherwise. The TV link is not affected: a new one ends the previous one.

What needs to happen: tokens that were created stay in the dialog until it closes, also after an error and after another token. If only the last one should stay, the user has to decide it and the spec has to say it; the case of the error needs a fix either way.

#### V2 — DECLARED DIVERGENCE (user decision) — The initials of the members are hidden below 640 px
Divergence 6 of the report. Spec §3.6 asks for "a table with initials, name, role, access" and, below 640 px, only moves the access under the name. `settings/members/member-list.tsx:87` also hides the initials (`max-sm:hidden`), to leave room for the names. They are decoration, and the name is beside them, but it is a visible difference. The user accepts it, or the initials come back.

### Declared divergences

| # | Changes behavior or scope that the spec decided? | Result |
| --- | --- | --- |
| 1. SQL comment instead of `COMMENT ON` | No | Accepted. The rollback gives the exact schema |
| 2. Revalidation of two pages; Save off while saving | No. The spec asked for an answer instead of a redirect | Accepted |
| 3. `notices.ts`, `end-tv-link-form.tsx`, `hasClose` | No. §3.8 names `EndTvLinkForm` and the closing button, and §5.7 foresees the function of the focus | Accepted |
| 4. Four more test files | No | Accepted |
| 5. "This month" and "This year" end today | No. The results are the same, because nothing is recorded in the future, and §3.9 already ends a period at today | Accepted |
| 6. After an invitation, only the link and "Done" | No. It is what §3.6 says | Accepted |
| 6. Initials hidden below 640 px | Yes, visible | V2 |
| 7. Focus after "Dismiss" | No. It is "the next one, or else `main`" of §3.10 | Accepted |
| 8. `noValidate` in the details | No. The server checks every field and the messages are in the language of the app | Accepted |
| 9. `settings.test.sql` without a helper; Havana in 2024 | No. They prove the same | Accepted |
| 10. `MAX_MESSAGE` exported | No | Accepted |
| 11. "Period" in S5b and the acceptance of V4 in the brief | No, only documentation | Accepted |

### Notes (non-blocking)
- At 360 px the table of members is 6 px wider than its card and scrolls inside it. The page does not scroll.
- Refusing to leave through the list of organizations leaves that list open until Escape, as declared. Signing out is a button and not a link, so it does not ask; the spec only lists links, a reload and closing the page.
- The page of the audit has no automated test that renders it, which is how the error 500 that the implementer found could pass. It works now for owner and manager.
- Not checked: the manual test of §5.10, the clipboard after "Copy", screen readers, and browsers other than Chrome.

## Round 2 — 2026-12-31

**Verdict:** APPROVED
lint ok · typecheck ok · tests 1245/1245 (`npm test`, 55 files) · test:db 1361/1361 (`npm run test:db`, 14 files, after `npx supabase db reset`) · parity 7/7 (`npm run test:parity`) · build ok (`npm run build`) · generated types up to date

Same base. By the dates of the files, only six changed since round 1: the two new ones, `token-forms.tsx`, `tv-forms.tsx`, `member-list.tsx` and the story. The File List has them all. No SQL changed. Browser checks ran on the production build, port 3123, in Chrome.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-9 / AC13, AC15 | OK | `settings/members/member-list.tsx:84-108`. Initials in all rows, for owner and manager, from 320 to 1440 px |
| FR-10 / AC16, spec §3.7 | OK | `settings/integrations/token-forms.tsx:17-25`, `tv-forms.tsx:119-128`, `src/lib/created-tokens.ts:7-12` |
| NFR-3 / AC21 | OK | Permissions, invitation, product, token, two forms of the webhook and TV link, with the answer held back: the dialog stays and keeps the focus. Reopening shows what was saved |
| NFR-4 / AC22 | OK | 14 screens and dialogs at 360, 1024 and 1440 px in both themes: nothing scrolls sideways, including the table of members, and every text measured has 4.5:1 or more |
| Everything else | OK | Files not touched since round 1; all the automated tests ran again |
| Project rules | OK | Nothing new on the server, no dependency, English |

### Status of previous findings

- **V1: FIXED.** With the dialog open, tokens stay after an empty label, a label too long, another token, another token with the same label, and a revocation, accepted or refused. The newest comes first, and each "Copy" copies its own token. Closing with the button or with Escape and opening again shows none. The link of the TV stays after an error and after saving the settings; a new link takes its place, and the old one stops opening the TV; turning it off removes it. No request sent a token or a link back to the server.
- **V2: FIXED.** The initials are back at every width, so there is no divergence for the user to decide. At 360 px the table now fits its card.

### Findings

None.

### Notes (non-blocking)
- At 320 px the table of members is 38 px wider than its card, and the button "Permissions" is cut until somebody scrolls the table; the focus of the keyboard does not scroll it either. The button still opens the dialog. The spec and the story ask for 360, 1024 and 1440 px (NFR-4, AC22), so it is not a finding.
- Confirmed: if the connection falls while creating a token, the error page of the app takes the place of the dialog, and the tokens not copied yet are lost. Any form of the app does the same with an unexpected failure. Spec §3.7 speaks of the dialog while it is open and does not cover it.
- Not checked: the manual test of §5.10, screen readers, and browsers other than Chrome.
