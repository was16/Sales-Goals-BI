# Validation — Themes, side menu and sign-in (V1)

## Round 1 — 2026-12-31

**Verdict:** APPROVED (no open findings)

lint ok · typecheck ok · tests 855/855 in 45 files · test:db n/a (nothing under `supabase/` changed) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`)

Base `b8b5f7d`, uncommitted working tree with the untracked files. "Live" means the production build on port 3123 with the local demo data, in headless Chrome. No form that writes business data was submitted, and `audit_log` had no rows before and after.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 colors, fonts, corners | OK | `src/app/globals.css:7-140` has every value of §3.1; `src/app/layout.tsx:7-21`. Live: no title in Outfit is heavier than 500, titles use Outfit and code uses Geist Mono, on 14 pages |
| §3.4 shared components | OK | `src/components/ui/*`; checkboxes, `dashboard/charts.tsx:45`, `dashboard/progress-bar.tsx:4`. Live: the dialog and its footer have corners of 16 px and the overlay has no blur |
| FR-2 choice | OK | `src/components/theme.tsx`. Live: a second tab, in TV mode, changes at once |
| FR-3 system | OK | `theme.tsx` (`matchMedia`). Live: the open page follows the preference |
| FR-4 before the first paint | OK | `src/lib/theme.ts` (`THEME_SCRIPT`), `src/app/layout.tsx:37`. Live: with every script file blocked, four pages are already dark on a light system. With `localStorage` refused, the choice lasts until the reload |
| FR-5 menu from 1024 px | OK | `src/app/org/[orgId]/layout.tsx:21`. Live: stays at the top after scrolling 500 px |
| FR-6 drawer | OK | `menu-bar.tsx`, `ui/sheet.tsx`. Live: closes with a link, Escape, a click outside and a wider window, also with the list of organizations open inside it, and the page scrolls again. After Escape and a click outside, the focus is on the button |
| FR-7 links | OK | `src/server/organizations/menu.ts` has the same rules as the removed `organization-nav.tsx` and `layout.tsx`, in the order of D8 |
| FR-8 current section | OK | `src/lib/paths.ts:15`, `menu.tsx` (`aria-current`). Live: `page` on Sales, `true` on one sale |
| FR-9 name, role, sign out | OK | `service.ts:19-36`, `menu.tsx`. Live: manager, `seller1` and `seller2` |
| FR-10 list of organizations | OK | `organization-switcher.tsx`. Live with one organization, the only case in the demo data |
| FR-11 sign-in and sign-up | OK | `src/app/(auth)/{layout,auth-page}.tsx`. The forms were not changed. Live: the message of the confirmation link, and `next` in the link to sign-up |
| FR-12 brand | OK | `centered-card.tsx:18`; `showBrand={false}` in the three uses of `tv-screen.tsx:70-95`. The error page uses the same card (`src/app/error.tsx`) |
| FR-13 notice | OK | `layout.tsx:25-30`. Live with a simulated `/notices`: bottom right, below the open menu, and the content ends above it (546 px and 562 px) |
| FR-14 icon | OK | `src/app/icon.svg`, `src/proxy.ts:11`. Live, signed out: `/icon.svg` 200, `/icon.svg/x` redirected |
| FR-15 TV mode | OK | `tv-screen.tsx:112`. Live as a member, in both themes; the layout did not change |
| NFR-1, AC13 contrast and focus | OK | `tests/colors.test.ts`. Live: no visible text below 4.5:1 on 14 pages, both themes, three widths. With Tab on the same pages at 360 and 1440 px, every stop shows the focus and no outline is cut |
| NFR-2 keyboard and names | OK | Names of the button, dialog, theme group and its options, organization and "Sign out" are in the code |
| NFR-3, AC14 sideways scrolling | OK | Live: none on 14 pages at 360, 1024 and 1440 px, in both themes |
| NFR-4 access | OK | No check of a page changed. Live: Integrations is 404 for the manager; Integrations, Audit and Settings are 404 for both sellers |
| CON-1 to CON-4 | OK | `package.json` is unchanged; `max-w-4xl` remains; no color outside `globals.css` but the exceptions of CON-3; no path of the prototype or guides |
| AC1 to AC15 | OK, except what is left for the manual test | Rows above |
| AC16 | OK | All commands are green. CI did not run, because there is no commit |
| §5.1 to §5.6 | OK | `tests/lib/theme.test.ts`, `tests/server/organizations/menu.test.ts`, `tests/colors.test.ts`, `tests/lib/paths.test.ts`, `tests/server/organizations/service.test.ts`, `tests/proxy.test.ts` have every case |
| §6 script in development | OK | Live with `next dev`: no warning of React on the first load, client navigation, drawer or 404 |

### Findings

None.

### Declared divergences

| # | Result |
| --- | --- |
| 1 `dropdown-menu` and `sheet` written by hand | Accepted, technical: only the used parts, over `radix-ui`, with the look of the spec |
| 2 fixtures of the goals and sales tests | Accepted, technical: only `displayName`, which the type now requires |
| 3 `DARK_QUERY` exported | Accepted, technical: one text for the script and the component |
| 4 `--radius` deleted | Accepted, technical: no use is left |
| 5 "Sign out" with `ghost` | Accepted: the spec does not name the variant |
| 6 `focus-visible:border-ring` out of the button | Accepted: the focus is now the outline of §3.4 |
| 7 "Planned" in the README | Accepted: the same deliveries as in §6 of the story |

No unreported change and no unreported failure. The File List matches the diff, and the checked tasks match what was done.

### Notes (non-blocking)

- **Unused classes:** the three observations of the report are right. Old classes in `badge`, `disabled:bg-input/50` in `input`, and `ring-foreground/10` in the TV cards are outside the changes that §3.4 lists, and break no AC today.
- **List of organizations and a narrower window:** if the list is open in the fixed menu and the window goes below 1024 px, the list becomes a 10 px strip in the corner and the page takes no clicks until Escape closes it. It is rare, and no AC covers it.
- **Dialog of the permissions:** `permissions-form.tsx` keeps `min-h-8` in the action button, while "Keep as it is" is now 36 px high. A small difference when the text has one line.
- **Step 5 of the manual test:** at 500 px of height the menu of an owner fits exactly, so nothing scrolls. Use about 400 px.
- **Console:** the only warnings are of the Realtime connection, when a page closes before it connects. This connection is not part of this story.

### Left for the manual test

- Changing between two organizations and creating one (steps 8), since no demo account has two.
- `seller2` without permissions, on the screen (step 7). Covered by the unit test.
- The error page and a valid invitation (step 9).
- A real blocked attempt and TV mode with a real link (steps 10 and 11).
- A slow network in DevTools (step 4), and a screen reader.
