# Spec critique — Themes, side menu and sign-in (V1)

## Round 1 — 2026-12-31 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** CONFORMANT

No HIGH. Three MEDIUM findings: one can break AC4, two break AC13. Each one is a small correction in the text of §3, and none needs an answer from the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has a requirement. AC13 is not met for checked checkboxes and for fields with an error (C2, C3) |
| Completeness | 25% | 4 | All sections are there and every FR has a test. Some places and test steps are missing (C3, C6) |
| Consistency | 20% | 4 | References and line numbers are right. Small gaps between §3.4 and the classes of today (C4, C5) |
| Feasibility | 15% | 4 | The approach works with the installed versions. The hydration of the theme store needs one more rule (C1) |
| Alignment | 15% | 5 | Links decided on the server, no new dependency, no change of access, colors in one place |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D5, D6, AC1 | FR-1, FR-15, CON-3, §3.1, §3.2 | §5.3, §5.7 step 2 | OK |
| D6a, D6b, AC13 | FR-1, NFR-1, §3.1, §3.4 | §5.3, §5.7 step 2 | Partial: C2, C3 |
| D2, D2a, D3, AC2 | FR-2, §3.3 | §5.1, §5.7 step 3 | OK |
| D2a, D3, AC3 | FR-3, §3.3 | §5.1, §5.7 step 3 | OK |
| D4, AC4 | FR-4, §3.3 | §5.1, §5.7 step 4 | Partial: C1 |
| D7, D7a, AC5 | FR-5, §3.5 | §5.7 step 5 | OK |
| D7, D7a, AC6 | FR-6, §3.5 | §5.7 step 6 | OK |
| D8, D10, AC7 | FR-7, FR-8, NFR-4 | §5.2, §5.4, §5.7 step 7 | OK |
| D7, AC8 | FR-9 | §5.5, §5.7 step 7 | OK |
| D9, AC9 | FR-10 | §5.7 step 8 | OK |
| D11, D11a, AC10 | FR-11, §3.6 | §5.7 step 1 | OK |
| D12, AC11 | FR-12, §3.7 | §5.7 step 9 | OK, without the error page: C6 |
| D13 | CON-2 | §5.7 step 2 | OK |
| D14 | FR-15 | §5.7 step 11 | OK |
| AC12 | FR-13, §3.5 | §5.7 step 10 | OK |
| AC14 | NFR-3 | §5.7 step 2 | OK |
| D15, AC15 | FR-14, §3.7 | §5.6, §5.7 step 1 | OK |
| D16 | CON-1 | CI | OK |
| AC16 | §5.1 to §5.6 | CI | OK |

The AC numbers match the story. Nothing in the spec adds a requirement that the story does not have; an unused badge variant is in C4.

### Check against the code
- **Contrast (computed from §3.1):** every pair of §5.3 passes in both themes. The tightest ones in light are `chart-1` on `track` 3.03:1, `input` on `card` 3.45:1, `ring` on `sidebar` 3.43:1, `link` on `tint` 4.92:1 and `destructive` on `destructive-muted` 4.95:1. Pairs outside the test also pass: `ring` on `tint` 3.24:1 and on `muted` 3.22:1, `input` on `muted` 3.11:1. The 2.9:1 of §3.4 for the track of today is right (2.84:1).
- **Matcher:** I ran `unstable_doesMiddlewareMatch` of the installed Next.js with `icon\\.svg$` in the pattern of `src/proxy.ts:10`. It does not run for `/icon.svg`, also with a query, and runs for `/icon.svg/x`, `/iconXsvg`, `/sign-in` and `/`.
- **Theme script:** the installed guide has the same technique, with `data-theme`, `suppressHydrationWarning`, the re-application in development and the alternative with `useServerInsertedHTML`. `next.config.ts` has no Content Security Policy that would block it.
- **Rules of the links:** §3.5 matches `src/app/org/[orgId]/layout.tsx:32-42` and `organization-nav.tsx:24-34`.
- **Name of the person:** `listMyOrganizations` filters by the user (`service.ts:26`), and `display_name` is `not null` (`20261224120000_accounts_and_organizations.sql:24`).
- **Notice:** in the new layout its parent is still a column as high as the page, which `sticky bottom-0 mt-auto self-end` needs (`attempt-notices-client.tsx:90`).
- **Titles:** the `h1` of TV mode is the only heading with `font-semibold` (`tv-screen.tsx:105`). The others have `font-medium` or no weight, so the base rule is enough.
- **Corners:** only the badge uses `rounded-4xl` (`badge.tsx:7`), and nothing uses `rounded-3xl`.
- **Components:** `radix-ui` exports `Dialog` and `DropdownMenu`, with a single version of the layer that closes them, so a list inside the sheet works.
- **Place of the links:** the story suggests `src/lib/` (§5); the spec uses `src/server/organizations/menu.ts`. It is better, because these are rules of access.

### Findings

#### C1 — MEDIUM (Feasibility, approach works) — correction — The first run of `ThemeSync` can set the wrong theme
- **Problem:** §3.3 gives the store the value `null` on the server, and `ThemeSync` applies the theme "in a `useLayoutEffect` when it mounts". During hydration, `useSyncExternalStore` returns the server value, and React only compares it with the browser in a passive effect (`react-dom-client.development.js:8499` and `:8530-8541`). So the layout effect runs first, with `null`. `themeChoice(null)` is "system", so a person who chose dark on a light system can see a light frame after the script had set dark. This is what AC4 forbids, and it would also happen in production.
- **Correction:** say that `ThemeSync` reads the choice from the store itself when it mounts, and not from the value of the hook, or that it does nothing while the value is `null`. With the second option, say what restores the attribute in development before the paint.

#### C2 — MEDIUM (Accuracy, NFRs) — correction — A field with an error does not show the focus
- **Problem:** `input.tsx:10` and `native-select.tsx:26` have `aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20`. Tailwind 4.3.3 writes the `aria-invalid` rules after the `focus-visible` ones, with the same specificity (checked with its compiler). They win, so an invalid field looks the same with and without the focus. §3.4 only changes the focus classes and removes the `dark:` ones that mix `--input`. `TextField` and `SelectField` set `aria-invalid` after every refused form (`form.tsx:32,69`), and AC13 asks for a focus that is always visible.
- **Correction:** in §3.4, define the error state: the border in `--destructive` without a ring, and the ring of the focus in `--ring` also when the field is invalid. Add a field with an error to step 2 of §5.7.

#### C3 — MEDIUM (Accuracy, NFRs) — correction — Checked checkboxes get the light green of the buttons
- **Problem:** five checkboxes use `accent-primary` (`permissions-form.tsx:113,130`, `calendar-forms.tsx:61,197`, `tv-forms.tsx:56`). Today that is almost black. With `#3ecf8e`, a checked box has 2.0:1 on the white card, below the 3:1 of AC13. D6 exists because this green is too light for small marks. The spec does not mention them, and the three files are not in §3.9.
- **Correction:** use `accent-chart-1` (3.58:1) in the five places, and add them to §3.4 and §3.9.

#### C4 — LOW (Consistency, contradiction between sections) — correction — Parts of `button` and `badge` are not decided
- **Problem:**
  - `button.tsx:13` has `dark:border-input dark:bg-input/30`, which would win over `--border-strong` in the dark theme. §3.4 removes the `dark:` classes only from the fields. Nobody has seen them, because the dark theme was unreachable.
  - The base of the button has `outline-none` (`button.tsx:7`). In Tailwind 4 it also turns off the style that `focus-visible:outline-2` uses, so the new outline would be invisible if it stays.
  - The `success` variant of the badge has no use in the spec. "Goal reached" uses the default one (`tv/company.tsx:10`).
- **Correction:** say that the `dark:` classes and `outline-none` leave the button. Say where `success` is used in V1, or leave it for the story that needs it.

#### C5 — LOW (Completeness, tests) — correction — The contrast test does not cover every pair in use
- **Problem:** NFR-1 says "on every background where they appear". §5.3 has no `ring` on `tint` and `muted` (the selected link, the end of a dialog), and no `input` on `muted` (`CopyField` inside `bg-muted/50`, `token-forms.tsx:27`). The destructive badge keeps `bg-destructive/10`, and 20% in dark (`badge.tsx:15`), which the test cannot read. All of them pass today, by little in light.
- **Correction:** add the three pairs, and give the destructive badge `--destructive-muted`, like the button and the alert.

#### C6 — LOW (Completeness, tests) — correction — Two steps of the manual test need more
- **Problem:** step 7 asks for "a seller without permissions", but every seller of the seed has some (`README.md:57`). Step 9 does not open the error page, which is in AC11.
- **Correction:** in step 7, say to turn off the permissions of `seller2` first. In step 9, say how to see the error page, for example by stopping the local Supabase and opening a page.

### Security
- No change in the database, in RLS or in grants. No new input for the server, no secret and no new dependency.
- The menu only presents: each page keeps its own check, and `menuLinks` gets the organization that `requireOrganization` already checked.
- The script in `<head>` is a constant without data. An unknown value in `localStorage` becomes "system", so it never reaches the attribute.
- `icon\\.svg$` frees only that address in the proxy, and a test proves it.

### What is good
- The variables are listed with their values and uses, and the test reads the same file, so the contrast cannot get worse without anyone noticing.
- The script and the functions have the same rules, and a test compares them.
- `isInSection` handles names that only start the same.
- The spec keeps the column that the notice needs, and closes the menu when the window gets wide, which would otherwise leave the page locked.

## Round 2 — 2026-12-31 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.8) · **Conformance with the story:** CONFORMANT

The six findings of round 1 are solved, and the corrections caused no new problem. There is one new LOW, about the corners of the dialog. It was already in rev. 1 and does not stop the implementation.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and nothing was added to the story. The checkboxes and the fields with an error now meet AC13 |
| Completeness | 25% | 5 | Every FR has a test, §3.9 has the three files that were missing, and the manual steps can be followed |
| Consistency | 20% | 4 | The sections agree. The corners of the dialog and of its footer do not (C7) |
| Feasibility | 15% | 5 | The theme rule avoids the wrong first run, and the classes give the expected CSS in Tailwind 4.3.3 |
| Alignment | 15% | 5 | Links decided on the server, no new dependency, no change of access, colors in one place |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D5, D6, AC1 | FR-1, FR-15, CON-3, §3.1, §3.2 | §5.3, §5.7 step 2 | OK |
| D6a, D6b, AC13 | FR-1, NFR-1, §3.1, §3.4 | §5.3, §5.7 steps 1 and 2 | OK (was partial) |
| D2, D2a, D3, AC2 | FR-2, §3.3 | §5.1, §5.7 step 3 | OK |
| D2a, D3, AC3 | FR-3, §3.3 | §5.1, §5.7 step 3 | OK |
| D4, AC4 | FR-4, §3.3 | §5.1, §5.7 step 4 | OK (was partial) |
| D7, D7a, AC5 | FR-5, §3.5 | §5.7 step 5 | OK |
| D7, D7a, AC6 | FR-6, §3.5 | §5.7 step 6 | OK |
| D8, D10, AC7 | FR-7, FR-8, NFR-4 | §5.2, §5.4, §5.7 step 7 | OK |
| D7, AC8 | FR-9 | §5.5, §5.7 step 7 | OK |
| D9, AC9 | FR-10 | §5.7 step 8 | OK |
| D11, D11a, AC10 | FR-11, §3.6 | §5.7 step 1 | OK |
| D12, AC11 | FR-12, §3.7 | §5.7 step 9 | OK, now with the error page |
| D13 | CON-2 | §5.7 step 2 | OK |
| D14 | FR-15 | §5.7 step 11 | OK |
| AC12 | FR-13, §3.5 | §5.7 step 10 | OK |
| AC14 | NFR-3 | §5.7 step 2 | OK |
| D15, AC15 | FR-14, §3.7 | §5.6, §5.7 step 1 | OK |
| D16 | CON-1 | CI | OK |
| AC16 | §5.1 to §5.6 | CI | OK |

The AC numbers match rev. 3 of the story.

### Check against the code
- **Contrast (computed again from §3.1):** every pair of §5.3 passes in both themes, with the new ones. In light: `ring` on `tint` 3.24:1 and on `muted` 3.22:1, `input` on `muted` 3.11:1, `chart-1` on `track` 3.03:1.
- **Order of the classes:** with the compiler of the installed Tailwind, `aria-invalid:border-destructive` comes after `focus-visible:border-ring`, and `aria-invalid:focus-visible:ring-1` after both. An invalid field with the focus keeps the red border and gets the green ring, as §3.4 says.
- **`accent-chart-1`** gives `accent-color: var(--chart-1)`. The five lines of §3.4 are still the only ones with `accent-primary`.
- **Theme:** the guide of the installed Next.js also reads the stored value inside `useLayoutEffect` ("Re-applying attributes in development").
- **Manual step 1:** sign-in shows the error of the email on its field (`sign-in-form.tsx:15-22`, `src/server/auth/schema.ts:4-8`), so the step reaches the state that it wants to check.
- **Manual step 9:** the id of the project is `sales-goals-bi` (`supabase/config.jsonc:7`), and the CLI names the container `supabase_rest_` and the id. `src/proxy.ts` only asks Auth, so the person stays signed in, the query of the layout fails (`service.ts:28`) and `src/app/error.tsx` appears.
- **Badges:** no page uses the `success` variant that left the spec. "Goal reached" keeps the default one (`tv/company.tsx:10`).

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C1 | RESOLVED | §3.3: when it mounts, `ThemeSync` asks the store, and never uses the value of the render |
| C2 | RESOLVED | §3.4 (`input`, `native-select`) defines the error with and without the focus; checked with the compiler. §5.7 step 1 tests it |
| C3 | RESOLVED | §3.4 and §3.9 have the five checkboxes and their three files |
| C4 | RESOLVED | §3.4 (`button`): the `dark:` variants, `outline-none` and the old rings leave. `success` is gone |
| C5 | RESOLVED | §5.3 has the three pairs, and the destructive badge uses `--destructive-muted` |
| C6 | RESOLVED | §5.7 step 7 removes the permissions of `seller2` first, and step 9 shows how to see the error page |

### Findings

#### C7 — LOW (Consistency, contradiction between sections) — correction — The footer of the dialog has smaller corners than the dialog
- **Problem:** §3.4 gives `alert-dialog` corners of 16 px. Its footer reaches the edges with a background of its own and `rounded-b-xl` (`alert-dialog.tsx:94`), which §3.1 makes 12 px in light and 8 px in dark. The dialog does not cut what goes past its corners (`:61`), so the footer would stick out at the bottom, more in dark. The dialog of the permissions uses it (`permissions-form.tsx:206`).
- **Correction:** in §3.4, say that the footer gets `rounded-b-2xl` as well.

### Security
- Nothing changed since round 1: no change in the database, in RLS or in grants, no new input for the server, no secret and no new dependency.
- The menu only presents, and each page keeps its own check.

### What is good
- §3.4 explains why the error with the focus needs its own class, so nobody removes it later as a repetition.
- Each correction came with its test or manual step.
