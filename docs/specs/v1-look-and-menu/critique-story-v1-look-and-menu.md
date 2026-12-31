# Critique — Story V1 (Themes, side menu and sign-in)

## Round 1 — 2026-12-31 — story rev. 1

**Verdict:** NO-GO — score 8/10
The scope matches the accepted split, and the reading of the code holds, apart from a few shifted line numbers. Three corrections are needed before the spec: D2 credits the user with a default that the approved prototype does not have (C1), D5 rests on a statement about the guides that is false (C2), and AC13 cannot pass with the approved border colors, without a decision that says so (C3). The rest is LOW. Nothing blocks on a new answer from the user, but C1 to C3 should be visible to them when they approve.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | No | AC13 contradicts D1 (C3); some gaps in C9 |
| 4 | Scope IN and OUT | Yes | §6, with the gaps of C4 |
| 5 | Dependencies | Yes | S5b, merged in `1ee971c` |
| 6 | Complexity | Yes | STANDARD, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 to R3 |
| 9 | Definition of done | Yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | No | Source of D2 (C1) and reason of D5 (C2) |

### Findings

#### C1 — MEDIUM — correction — D2 gives the user a default that they did not approve
- **Problem:** D2 says "It starts on the system", with the source "user (approved prototype)". The prototype starts on light: `theme="light"` and `localStorage.t||"light"` (prototype, line 161). It only has the control with three options.
- **Why it matters:** the default is what every first visitor of the portfolio sees, and what a TV shows (R3).
- **Correction:** keep the control as "user". Move the default to a decision of its own, marked "technical proposal", with its reason, and say that the prototype started on light.

#### C2 — MEDIUM — correction — "Both guides accept it" is false for the light theme
- **Problem:** D5 uses Outfit and Inter in both themes because "both guides accept it". The dark guide does (`DESIGN.md:613`). The light one never mentions Outfit: its note on substitutes names Inter and Geist Sans (`DESIGN.md:306-307`), and its `tokens.css` uses Figtree. The user asked to "so seguir as intrucoes", so this is a deviation from the guide.
- **Correction:** state the deviation. The reason that stands is one family for one product, seen in the prototype. Inter for text is accepted by both guides; Outfit for titles only by the dark one.

#### C3 — MEDIUM — correction — AC13 fails with the approved border colors, and no decision covers it
- **Problem:** AC13 asks 3:1 for the borders of fields. The borders of the prototype (`--line2`) are `#c7c7c7` on white, 1.69:1, and `#404040` on `#0a0a0a`, 1.91:1. The lighter lines (`#dfdfdf`, `#262626`) give about 1.3:1. D1 says "with the colors of the guides". Both cannot be true. D6 solves the same conflict, but only for charts and progress bars.
- **Correction:** add a decision: the borders of fields are stronger than in the guides and the prototype, in both themes, and lines that only decorate stay as they are. Or take field borders out of AC13 and say why. For reference, the approved green of the marks passes: `#1c9a68` has 3.58:1 on white and 3.03:1 on its track.

#### C4 — LOW — correction — The plan in §6 leaves goals without a page between V3 and V4, and misses requests
- **Problem:** in V3 "the page Goals leaves the menu", but "Goals are edited there" (Settings) only in V4. In between, nobody reaches the form, which is what D8 wants to avoid ("would leave a page out of reach").
- Also missing or inconsistent:
  - V4 does not list the share of the company goal of each seller ("mostrar qual o percentual do total da meta da empresa aquele vendedor representa"), the list where a click opens the editing, or working days and days off in their own place with the company.
  - Members and Integrations are not said to leave the menu in V4, although D8 depends on it.
  - D3 says that the profile is about "language and name"; §6 and the user only mention the language.
- **Correction:** remove Goals from the menu in the same story that moves its editing, or move the editing to V3. Complete the V4 line and align D3 with §6.

#### C5 — LOW — correction — The width of 1024 px has no decision and differs from the prototype
- **Problem:** AC5, AC6 and AC10 change the layout at 1024 px. The prototype does it at 820 px (`@media(max-width:820px)`, lines 39 and 55). D7 and D11 only say "wide" and "narrow". On a tablet of 900 px, the user approved a visible menu and will get a button.
- **Correction:** put the number and its reason in D7 and D11, as a technical proposal.

#### C6 — LOW — correction — The content of the sign-in panel is not in the story
- **Problem:** §1 says that the story and the spec hold everything needed from the prototype. D11 only has "a dark panel with green bars". The prototype also has a dashed line for the goal, the sentence "Every sale, closer to the goal.", the brand above the form, and the title "Welcome back" instead of today's "Sign in" (line 159; `sign-in/page.tsx:18`). It has no version of sign-up.
- **Correction:** say which of these enter, that the panel is dark in both themes, that the drawing is decorative for screen readers, and which titles both pages have.

#### C7 — LOW — correction — Titles outside the cards, their weight, and the font of code
- **Problem:** only `CardTitle` and the title of `alert-dialog` use `font-heading` (`ui/card.tsx:40`, `ui/alert-dialog.tsx:126`). The titles in `month-nav.tsx:35`, `integrations/page.tsx:22`, `calendar-forms.tsx:160` and TV mode (`tv-screen.tsx:105`, `company.tsx:62`, `ranking.tsx:36`) do not, so AC1 fails if only the tasks of §5 are done. The title of TV mode is `font-semibold`, and both guides limit titles to weight 500. §2 also notes that `<pre>` and `<code>` use Geist Mono, but no decision says what happens to that font.
- **Correction:** add the titles to the tasks, for example with a base rule for headings, set the weight, and decide the font of code.

#### C8 — LOW — correction — Where there is no control of the theme
- **Problem:** the control is only in the menu. The story says so for TV mode (D14), but not for sign-in, sign-up, onboarding, invitation, error and 404. D14 says "the theme of the browser", which can mean the saved choice or the preference of the system. R3 only covers the second one. A member who opens TV mode with a saved choice gets that choice.
- **Correction:** one sentence in D2 or D3: pages without the menu, TV mode included, use the saved choice, or the system without one.

#### C9 — LOW — correction — Gaps in the ACs and tests
- AC14 checks 360 px only. At 1024 px, the menu leaves the content about 790 px, less than the 896 px of today's `max-w-4xl`. Add that width.
- AC1 says that no component has a color of its own, but the overlay of `ui/alert-dialog.tsx:39` is `bg-black/10`, and the new `sheet` will need one too. Make it a variable or name the exception.
- AC16 does not list a test for the name of the person (AC8), although `src/server/organizations/service.ts` changes and `tests/server/organizations/service.test.ts` exists.

#### C10 — LOW — correction — Line numbers and a date
- `org/[orgId]/layout.tsx`: the header is at `:18-43`, the switcher at `:20-24` and `max-w-4xl` at `:44`, not `:19-44`, `:21-25` and `:45`.
- `tv-screen.tsx`: `NoNumbers` is at `:70-87`, not `:74-93`.
- `organizations/service.ts`: `listMyOrganizations` is at `:20-36`, not `:21-37`.
- `supabase/session.ts`: the redirect is at `:44-50`, not `:51-57`.
- `docs/specs/README.md` dates S5b 2026-12-31, but its story and the merge commit say 2026-12-28.

### What is good
- D8 keeps every page reachable while the menu changes, and says how it differs from the approved one.
- §2 found what is easy to miss: the proxy sends an icon with another address to the sign-in page, the notice depends on the column of the page, TV mode shares the variables, and the dark theme is unreachable today. All confirmed in the code.
- The name of the person needs no migration: the policy always lets people read their own membership (`20261227120000_sales_and_permissions.sql:564-573`).
- No new dependency, no change of access, and D13 keeps the content of the pages out of this pull request.

## Round 2 — 2026-12-31 — story rev. 2

**Verdict:** GO — score 10/10
All ten findings of round 1 are solved, and the corrections did not break the scope or the accepted split. What is left is four LOW points, which can be settled in the story or in the spec. None of them needs a new answer from the user.

### Checklist (10 points)
| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | Yes | |
| 2 | Problem explained | Yes | §1 |
| 3 | Testable ACs | Yes | One part of AC13 has no number (C11) |
| 4 | Scope IN and OUT | Yes | §6 now covers every request about the other pages |
| 5 | Dependencies | Yes | S5b, merged |
| 6 | Complexity | Yes | STANDARD, with reasons |
| 7 | Business value | Yes | §1 |
| 8 | Risks | Yes | R1 to R3; see C13 for R2 |
| 9 | Definition of done | Yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | Yes | Deviations from the guides and the prototype are stated: D2a, D5, D6, D6a, D7a, D8 |

### Status of previous findings
| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D2 keeps only the control as "user"; D2a is a technical proposal and says that the prototype started on light |
| C2 | RESOLVED | D5 names the deviation from the light guide and is a technical proposal |
| C3 | RESOLVED | D6a makes the borders of fields stronger in both themes, which AC13 needs |
| C4 | RESOLVED | §6: Goals stays in the menu until V4, which also moves its editing. V4 has the share of each seller, the list that opens with a click, the working days, and the three links that leave. D3 no longer mentions the profile |
| C5 | RESOLVED | D7a sets 1024 px for D7 and D11, with the reason and the 820 px of the prototype |
| C6 | RESOLVED | D11a and AC10. The sentence, the dashed line, the brand and "Welcome back" match the prototype |
| C7 | RESOLVED | D5 sets the weight and the font of code; §2 and §5 include titles outside cards and in TV mode. Remainder in C12 |
| C8 | RESOLVED | D3 lists every page without the menu, D14 follows D3, and AC4 says "with or without the menu" |
| C9 | RESOLVED | AC14 has 1024 px, AC1 covers the shade behind dialogs, AC16 has the name of the person |
| C10 | RESOLVED | The line numbers in §2 match the code. `docs/specs/README.md` dates S5b 2026-12-28 |

### Findings

#### C11 — LOW — correction — The focus has no color in the decisions and no number in AC13
- **Problem:** AC13 says that the focus is "always visible", which nobody can measure. The prototype draws a solid 2 px outline in the green of the marks (`:focus-visible{outline:2px solid var(--mark)}`), which has 3.58:1 on white, but the story does not say so. Today's components draw a ring at half opacity instead (`ring-ring/50`, `src/components/ui/button.tsx:7`), which can end up below 3:1 with a green that passes when solid.
- **Correction:** say in D6 or D6a that the focus uses the green of the marks, solid, and ask at least 3:1 for it in AC13. The contrast test of AC16 then covers it.

#### C12 — LOW — correction — No AC checks the weight of titles or the font of code
- **Problem:** D5 says "never heavier than 500" and "Code keeps Geist Mono". AC1 only checks the families of titles and text. The title of TV mode is `font-semibold` today (`src/app/tv/tv-screen.tsx:105`), so a base rule for headings would not change it: the class wins.
- **Correction:** add both to AC1. In the spec, remove the class from that title and say if the text of the celebration (`celebration.tsx:59`, also `font-semibold`, but not a heading) counts as a title.

#### C13 — LOW — correction — The manual test has two widths in R2 and three in AC14
- **Problem:** R2 says "at both widths"; AC14 has 360, 1024 and 1440 px.
- **Correction:** "at the widths of AC14".

#### C14 — LOW — correction — The track of the progress bar can fail AC13
- **Problem:** the track is the color of the mark at 20% (`bg-chart-1/20`, `dashboard/progress-bar.tsx:4`). With the approved light mark, `#1c9a68`, the bar has about 2.9:1 on it. The prototype uses a gray track, `#ececec`, where it has 3.03:1.
- **Correction:** in the spec, use a neutral variable for the track, as in the prototype, and include the pair in the contrast test.

### What is good
- Each decision now separates what the user approved from what is proposed, and each deviation says what the prototype or the guide had.
- §6 records the later decisions of the user without bringing them into this pull request.
- No change of access, no migration and no new dependency: `radix-ui` already brings the dialog and the dropdown menu.
