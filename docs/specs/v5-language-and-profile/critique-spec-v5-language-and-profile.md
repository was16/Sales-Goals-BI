# Spec critique — Portuguese, English and the profile page (V5)

## Round 1 — 2027-01-01 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.2) · **Conformance with the story:** CONFORMANT

The design holds: the language in the session, the nested providers, the function of the database and the untouched webhook all check against the code and the installed versions. No finding is HIGH, and none needs the user. Four MEDIUM corrections remain: the type of `defineTexts` refuses texts that the app has (C1), the test against fixed texts does not see some of the texts that exist today (C2), an action can forget to translate without anything noticing (C3), and the profile form can show one name and compare with another (C4).

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR; AC4 depends on checks with holes (C2, C3) |
| Completeness | 25% | 4 | Sections, files, rollback and tests are there; some texts of today and some test changes are not listed (C2, C6) |
| Consistency | 20% | 4 | Two small contradictions: English weekdays (C7), and the reload against AC3 (C8) |
| Feasibility | 15% | 4 | The session, the providers and the SQL work; the signature of `defineTexts` does not compile for some texts (C1) |
| Alignment | 15% | 5 | Rules in `src/server/` and in the database, Zod, new migration, grants, no new dependency |

### Traceability (story → spec → test)
| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D2, D5, D6, AC1, AC2, AC15 | FR-1, §3.1 | 5.1, 5.4, 5.7 | Covered |
| D3, AC8 | FR-2, §3.3 | 5.4, 5.7 | Covered; the description and the error page follow the person (C5) |
| D11, D12, AC4 | FR-3, §3.2, §3.5 | 5.3, 5.7 | **Partial:** texts that no check sees (C2, C3) |
| D15 | CON-1, §3.2, §3.11 | 5.3 | **Partial:** C1, C2 |
| D11, AC5 | FR-6, §3.4 | 5.2, 5.7 | Covered; weekdays (C7) |
| D4, AC6 | FR-7, §3.4 | 5.2, 5.7 | Covered |
| D17, AC7, AC13 | FR-3, FR-9, §3.6 | 5.5, 5.9 | Covered |
| D13, AC9 | CON-2 | 5.6 | Covered |
| D14, AC10 | FR-8, §3.9 | 5.4, 5.8 | Covered; quoting (C9) |
| D7, D8, AC11, AC15a | FR-4, §3.8 | 5.4, 5.7 | Covered |
| D9 | FR-4, §3.8 | 5.4, 5.7 | **Partial:** what the field shows (C4) |
| D10, AC3 | FR-4, §3.3, §3.8 | 5.7 | Covered; the alternative breaks AC3 (C8) |
| D19, AC15b | FR-4, FR-5, §3.8 | 5.4, 5.7 | Covered; one message is not exact (C8) |
| D1, AC12, AC14 | FR-5, NFR-5, §3.7 | 5.9, 5.7 | Covered |
| D16, AC17a | NFR-1, §3.13 | 5.10 | Covered |
| D18 | CON-3, FR-10 | – | Covered |
| D20 | §3.4 (fields keep their format), §7 | – | Covered |
| AC16, AC17 | NFR-3, NFR-4 | 5.7 | Covered |
| AC18 | §5 | all suites | Covered |

Nothing in the spec goes beyond the story.

### Check against the code
Read: story, spec, migrations, services, schemas, actions, components, tests, and the installed Next.js 16.5.3, React 19.3.1, `@supabase/ssr` 0.12.7 and `auth-js` 2.121.0. Small snippets ran with Typescript 5.9.3 and Node 24.13.1.

**Not verified:** Docker was off, so no SQL ran and nothing was tried in Supabase Auth. What is said about them is by reading, and about the Go template from knowledge of Go, without running it.

**Confirmed**
- **Cookies written in an action.** After the action, and before rendering, Next.js copies the written cookies to the ones that the render reads (`next/dist/server/app-render/action-handler.js:1021`, `request-store.js:199`). `@supabase/ssr` writes them on `USER_UPDATED` and on `TOKEN_REFRESHED` (`createServerClient.js`, `onAuthStateChange`), and both calls use the same client, so the refresh reads the session that `updateUser` saved. The render of the same answer should read the new claims; the proof in the browser stays necessary.
- **`redirect` after `revalidatePath`.** The redirect asks for the new page with the merged cookies and without the router state, so it brings the whole tree, root layout included (`action-handler.js:308-325`). `Accept-Language` is not among the headers that it removes. Sign-in and sign-out therefore change language without a reload.
- **`cache()`.** It works in the render, `generateMetadata` included, so the root layout and `getLanguage` add no reading of the session to a page that already has one. In an action there is no render, so it remembers nothing: no stale language, but each call reads the session again (C10).
- **Providers.** A nested layout effect runs after the change of `lang` by React in the same commit, and only one provider with `setsPage` is mounted at a time, so the order is not a problem. `error.tsx` and the two `not-found` files are under the root provider or the one of their part.
- **The build without environment variables** still works: `createClient` calls `cookies()` before `env()` (`src/server/supabase/server.ts:9-12`), so the root layout becomes dynamic before it needs them.
- **Client and server components.** `month-nav` (from `new-sale-dialog.tsx`), `sign-out-button` (from `menu.tsx`) and `tv/company` (from `tv-screen.tsx` and `ranking.tsx`) have client importers. `month-strip`, `team-goals` and `integration-card` do not. The rule of §3.2 gives the right result for each. `centered-card`, `brand` and `progress-bar` are also shared, and have no text.
- **Webhook.** Its files import `UNEXPECTED_ERROR`, `CURRENCIES`, `amountSchema` and `fieldName`, and all of them stay. `amountSchema` only gives `.success` there (`webhooks/schema.ts:47`). No edit is needed, in the code or in its two tests. `form.ts` → `language.ts` → `auth/service.ts` → `form.ts` becomes a circle of imports; it works, because each one is only used inside functions.
- **`set_my_name`.** No ambiguous name: the parameter is always qualified, and the target of `set` is always a column. The second of two calls at once reads the row again after waiting, so its old name is the right one. `no key update` does not conflict with the key locks that foreign keys take on `memberships`, and the insert in the audit only takes one on the organization, so there is no cycle with the functions that lock an organization. `announce_change` runs for each row and tells each organization once. `audit_log` has no check on `action` or `entity`, and accepts the payload. Revoke, grant and `search_path` follow the rule. `SG044` is free.
- **Zod and the database.** Zod counts an emoji as two and Postgres as one, so a name of one emoji passes the form and gives `SG044`, which the spec already makes an error of the field.
- **Formats.** Node gives exactly the values of the table of §3.4, with U+00A0.
- **Email.** `{{ if eq (printf "%v" …) "pt-BR" }}` is valid and covers a missing value. CI starts only Postgres, so it does not exercise the template: 5.8 is the only check.

**Not true as written:** the type of `defineTexts` for every text (C1), and "English texts do not change" with weekdays of `Intl` (C7).

### Findings

#### C1 — MEDIUM (Feasibility, the approach works) — correction — `defineTexts` refuses texts that choose between two sentences
With the signature of §3.2, Typescript 5.9.3 infers the literal sentences as the type of the result when a function only returns fixed sentences. The Portuguese ones are then refused:

`Type '"Criou um novo link." | "Criou um link."' is not assignable to type '"Created a new link." | "Created a link."'`

The app has such texts: `tv.link_created` (`src/server/audit/view.ts:200-205`), and everything with an `if` or a `switch` over fixed sentences. The example of the spec compiles, and so does a mix of a fixed sentence with a template. Missing and extra texts are refused as intended, and the parameters of the Portuguese function get their types.
**Correction:** widen the strings. Checked with the code below: the parameters keep their types, lists and sentences with a `ReactNode` work, and a missing text is still refused.
```ts
type Widen<T> = [T] extends [string] ? string
  : T extends (...args: infer A) => infer R ? (...args: A) => Widen<R>
  : [T] extends [readonly unknown[]] ? { [Key in keyof T]: Widen<T[Key]> }
  : [T] extends [ReactNode] ? ReactNode
  : { [Key in keyof T]: Widen<T[Key]> };
defineTexts<Shape>(texts: { en: Shape; "pt-BR": NoInfer<Widen<Shape>> }): Texts<Widen<Shape>>
```
The alternative is to write the type of the result (`: string`) in those functions, and say so in §3.2.

#### C2 — MEDIUM (Completeness, every FR with a test; Accuracy) — correction — The test against fixed texts misses texts that exist today
The rules of §3.11 were run over `src`. They do not report:
- **Single lowercase words between values:** 23 pieces of templates, such as `" of "` (`src/app/tv/company.tsx:19`), `" to "` (`src/lib/period.ts:123`), `" at "` (`src/components/attempt-notices-client.tsx:158`), `" left"` (`month-strip.tsx:12`) and `" saved."` (`src/server/products/actions.ts:34`). These are the sentences built from pieces that D15 forbids.
- **Ordinals:** `"1st"`, `"2nd"`, `"3rd"` (`src/lib/podium.ts:8`), on the podium of the dashboard and of TV mode. `podium.ts` is also not in the files of §3.12.
- **Values of the database shown as text:** the role in `invite/[token]/page.tsx:60`, `invitation-list.tsx:21` and `member-list.tsx:100`. There is no string to find, and the search of 5.7 looks for the texts of `src/texts`, so "seller" in lowercase can also escape it.
- **A message in the wrong place:** keys of `MESSAGES` are free everywhere, so `"Enter a name."` written in a component passes.

Two services also return texts that are neither errors nor in the spec: `access` (`src/server/permissions/service.ts:28-32`) and `fact` (`src/server/integrations/service.ts:80-88`).
**Correction:** (a) report every piece of a template that has a word of two or more letters, outside classes, addresses and selectors, and strings with a digit and letters such as `1st`; (b) free the keys of `MESSAGES` only in `src/server` and `src/lib`; (c) list in §3.2 the three roles, `placeText`, `access` and `fact`, with where each becomes text, and add `podium.ts` to §3.12; (d) search the browser without case, and for the values of roles. Constants with classes, such as `CELL` (`month-strip.tsx:89`), and names of headers and keys need the short list; a rule for strings of classes keeps it short.

#### C3 — MEDIUM (Accuracy, every requirement covered) — correction — An action that forgets to translate compiles and passes the tests
`Message` is a string, and `FormState` takes any string (`src/lib/form-state.ts:2-11`). An action that keeps `return { ...result.error, values }` (`src/server/sales/actions.ts:28`) sends English to a Portuguese page: Typescript accepts it, §3.11 does not report it, and 5.4 only tests one action of each module. About twenty places in the actions return an error of a service. The errors of sales and products are also nested, by field and by line (`src/server/sales/service.ts:36-62`), and `translate(message)` of §3.1 takes only one message. AC4 names exactly these messages.
**Correction:** give services a type of their own for errors, with `Message` inside (one message, or messages by field), that is not accepted as a `FormState`, and one function that turns it into a translated one. Or make 5.4 check every error path of every action in Portuguese.

#### C4 — MEDIUM (Accuracy; Consistency between §3.8 and D9) — correction — The field can show a name that is not the one compared
§3.8 keeps `shownName` in the state of the form and says that a page rendered again does not change it. It does not say what the **field** shows then. React resets a form after its action, and the fields of the app start again from the props (`src/components/form.tsx:75-80`, `state.values?.… ?? …`). Case: the page opens with "Ana"; another tab saves "Ana Lima"; here the person saves only the language. The page renders again and the field would show "Ana Lima", with `shownName` still "Ana". If the person now types "Ana" on purpose, it equals `shownName`: the answer is "Profile saved." and nothing changed.
**Correction:** the value of the field is also state of the form, started once, and only typing changes it, so that the field and `shownName` always start from the same name. Add to 5.7 what the field shows after saving the language with a name changed in another tab.

#### C5 — LOW (Completeness, risks) — correction — The root layout now reads the session, above the error page and above the TV
- `error.tsx` does not catch errors of the root layout, and there is no `global-error.tsx`. Today `getUser` runs below it. `getClaims` gives `null` for errors of Auth, but throws the others, and then the person gets the page of Next.js, in English. Let the root layout fall back to the language of the browser when reading the session fails, with `unstable_rethrow` first, as in `attempt-notices.tsx:11`, so that the build still sees a dynamic page.
- The description of `src/app/layout.tsx:25` is a text, so it moves to `generateMetadata` with the language of the person. `/tv` inherits it, and FR-2 says that the TV only looks at the browser: `tv/page` needs its own description. The same happens with its error page, which uses the root provider.

#### C6 — LOW (Completeness, files) — correction — More existing tests change than the spec says
§6 says that the existing tests protect the behavior, and §5 names few changes. Also needed:
- `parseForm` reads `headers()`, which throws outside a request: `tests/server/form.test.ts`, `actions.test.ts` and `tv/actions.test.ts` need a mock of the language, and every call in `form.test.ts` an `await`.
- `tv/routes.test.ts:128-139` reads the props of what `TvPage` returns, which becomes the provider, and its mock of `next/headers` only has `cookies`.
- `menu.test.ts` compares `label`; `permissions/service.test.ts` and `integrations/service.test.ts` compare `access` and `fact`; `podium.test.ts`, `period.test.ts`, `audit/service.test.ts` and `goals/service.test.ts` use functions that change.
- The fake user of `notices/route.test.ts:28` and `tv/routes.test.ts:169` needs `language`.

"Migration over a database seeded at the previous version, rollback" in 5.9 cannot be in the pgTAP file: say that it is done by hand.

#### C7 — LOW (Consistency, no contradiction) — correction — Weekdays of `Intl` change the English calendar
The calendar shows "Mo, Tu, We" (`audit/period-field.tsx:30`). `Intl` gives "Mon" or "M" in English, and "seg." or "S" in Portuguese. §3.4 takes them from `Intl`, and §3.10 says that English does not change.
**Correction:** keep the seven short names as texts of `period`.

#### C8 — LOW (Consistency; Accuracy) — correction — The alternative breaks AC3, and one message is not exact
- If the same answer did not have the new language, §3.8 reloads the page. AC3 says "without a reload", so that is a change of the story and not only a divergence to declare. The code above says that it will not be needed: the spec can require the proof and, if it fails, stop and ask the user.
- When `updateUser` works and `refreshSession` fails, the language **was** saved, and only this browser does not have it yet. "The language was not saved" is then false, although trying again repairs it. Use a text that covers both, such as "The language could not be changed here. Try again.", and test this case.

#### C9 — LOW (Completeness) — correction — The subject is inside a JSON string
`"subject"` in `supabase/config.jsonc:288` needs the quotes of the expression as `\"`. §3.9 gives the expression without them, which is right only for the HTML file. Say it, and that the text for the panel of the remote project has no `\`.

#### C10 — LOW (Alignment, patterns) — correction — Read the language once in each action
`translate`, `getTexts` and `getFormat` each call `getLanguage`, and `cache()` does not remember in an action. `parseForm` "translates every issue", so five wrong fields read the session five times, and with a symmetric key each one is a request to Auth (`getClaims` in `auth-js`, `GoTrueClient.js:5606`). Read the language once, before the loop, and pass it on.

#### C11 — LOW (Completeness, files) — correction — Two details of the components
- `SelectField` has neither `hint` nor `lang` for an option (`src/components/form.tsx:53-70`), and §3.8 uses both. §3.12 calls the change of this file "texts only".
- `::first-letter` does not work in an `inline-flex` element, which every `Button` is (`src/components/ui/button.tsx:7`). The capital letter of a month goes in the `span` inside the button.

### Security
- `set_my_name` has no parameter that says whose name, filters by `auth.uid()`, and `memberships` keeps no grant to write. `anon` cannot call it. The TV and the audit get the change through what exists.
- The language comes from data that the person can write. It only chooses between two values, in `isLanguage` and in `eq` of the email, and is never printed.
- No service role key, secret, dependency, table or policy. The profile checks the session and the membership again, with the same 404 page for a stranger.
- The rollback is only in the spec, and not in `supabase/migrations/`.

### What is good
- The English sentence as the identity of a server message keeps the webhook and most tests as they are, and is the reason why CON-2 holds.
- `email_language` apart from `language` solves D14 without making a choice for the person.
- Measuring the JavaScript before any change, and turning on the text test from the first area.
- The order of locks, and the count of one entry for each organization, are written and tested.

## Round 2 — 2027-01-01 — spec rev. 2

**Verdict:** NEEDS_REVISION (weighted average 4.3) · **Conformance with the story:** CONFORMANT

Ten of the eleven findings are resolved. C3 is resolved for most services, but four actions can still answer in English without the compiler or the text test noticing (C12, MEDIUM). Three LOW corrections remain. None needs the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision and AC has an FR; AC4 still has unguarded actions (C12) |
| Completeness | 25% | 4 | Every FR has tests, and the changed tests are listed; the module of `tell` is missing (C15) |
| Consistency | 20% | 4 | A check of §3.11 contradicts §3.5 (C14); three sentences were left from rev. 1 (C15) |
| Feasibility | 15% | 5 | The types compile, and the session, the form and the SQL work by reading |
| Alignment | 15% | 5 | Rules on the server and in the database, Zod, new migration, grants, no dependency |

### Traceability (story → spec → test)
The table of round 1 still holds, with these changes:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D11, D12, AC4 | FR-3, §3.2, §3.5 | 5.3, 5.4, 5.7 | **Partial:** C12 |
| D15 | CON-1, §3.2, §3.11 | 5.3 | Covered; one check cannot pass as written (C14) |
| D3, AC8 | FR-2, §3.3 | 5.4, 5.7 | Covered; the title and description can still fail with the session (C13) |
| D11, AC5 | FR-6, §3.4 | 5.2, 5.7 | Covered |
| D9 | FR-4, §3.8 | 5.4, 5.7 | Covered |
| D10, AC3 | FR-4, §3.3, §3.8 | 5.7 | Covered; without the alternative that broke AC3 |
| D19, AC15b | FR-4, §3.8 | 5.4, 5.7 | Covered |

Nothing in the spec goes beyond the story.

### Check against the code
Read: every `service.ts`, `schema.ts` and `actions.ts` outside the webhook, the webhook, the shared form, the forms of goals and sales, the proxy, the root layout, the TV page, and the metadata code of Next.js. Snippets ran with the installed Typescript and Zod, and the rules of §3.11 ran over `src`. Docker was off: no SQL ran and nothing was tried in Auth or in the browser.

- **`Problem`.** `{ ...result.error, values }`, `{ message: error, values }` and the spread of `refused` are all refused by Typescript, so sales, products, goals, integrations, permissions, organizations, auth and `tv` are guarded. Invitations return no sentence (`src/server/invitations/service.ts:10-12`), and the page writes it. Calendar is not guarded (C12).
- **`parseForm` with a language.** Every caller is an action, and the webhook does not use it (`webhooks/handler.ts:3` only imports `UNEXPECTED_ERROR`). `saveGoalsAction` moves an error of the form to the message (`src/server/goals/actions.ts:14-15`), which still works, because it is already translated.
- **Imports.** With the language as an argument, `form.ts` no longer needs `server/language.ts`, so the circle of round 1 is gone. Client components only import types from `schema.ts` and `view.ts`, so `messages` does not reach the browser through them. `say.ts` only needs the type.
- **State of the profile form.** A text field with `value` in state survives the reset of React. `SelectField` starts again when its `defaultValue` changes (`src/components/form.tsx:78`), which covers the language after a success and after a partial failure. `shownName` only moves when an answer has `savedName`, so a refused form does not change it. Spaces around the name are not a problem: the schema removes them before comparing.
- **Root layout.** The proxy also runs on `/tv` (`src/proxy.ts:11`) and gives the page the renewed cookies, so reading the session there does not spend a refresh token that cannot be saved.

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C1 | RESOLVED | §3.2 has the checked type |
| C2 | RESOLVED | §3.2, and rules 3 and 4 of §3.11, which now report all the examples of round 1 |
| C3 | **NOT RESOLVED in full** | `Problem` works where it is used; it does not reach four actions (C12) |
| C4 | RESOLVED | §3.8 and §5.7 |
| C5 | RESOLVED | §3.3 has the fallback and the description of `/tv`; a detail is left (C13) |
| C6 | RESOLVED | §5.4 and the last line of §5.9; one more test file is missing (C15) |
| C7 | RESOLVED | §3.4 |
| C8 | RESOLVED | §3.8: stop and report, and one sentence true in both cases; §6 still speaks of an alternative (C15) |
| C9 | RESOLVED | §3.9 |
| C10 | RESOLVED | §3.1 and §3.5 |
| C11 | RESOLVED | §3.4 and §3.12 |

### Findings

#### C12 — MEDIUM (Accuracy, every requirement covered) — correction — Four actions can still answer in English, and nothing notices
§3.5 says that an action that forgets to translate does not compile, and §5.4 tests one action of each module because "the type `Problem` covers the others". That is not true for:
- **Calendar (three actions).** Its errors are `{ field, message: string }` (`src/server/calendar/service.ts:17`), which is none of the shapes listed in §3.5. `errors: { [error.field]: [error.message] }` (`src/server/calendar/actions.ts:14`, `:24`, `:34`) compiles, also if `message` becomes a `Message`.
- **`findSaleAction`.** It writes `"This sale was not found."` by itself (`src/server/sales/actions.ts:75`). It is a key of `MESSAGES`, because `salesMessage` has it too, and §3.11 accepts those keys in all of `src/server`. So it compiles and the text test passes.

`goals-editor` has the same gap, in a smaller form: `parseGoal(amount).error` is a string that goes straight to the field (`goals-editor.tsx:62`). §3.4 says to translate it, but only the browser would show that it was forgotten.

**Correction:** (a) name calendar in §3.5: `FieldMessage` leaves, and `calendarError` returns a `Problem`; (b) do not accept keys of `MESSAGES` in `actions.ts` files, and let `findSaleAction` build a `Problem` and use `tell`; (c) let `parseGoal` and `parsePercent` return the error as an `Untold`, and the schema of goals read its sentence.

#### C13 — LOW (Completeness, risks) — correction — The fallback of the root layout does not cover its metadata
§3.3 gives the fallback to the layout, and moves the description to the `generateMetadata` of the same file, which also reads the session. Next.js runs the metadata of the root layout for every page, also when the page has its own description, and an error there is thrown inside the page (`next/dist/lib/metadata/metadata.js`, `MetadataOutlet`). On `/tv` that gives the error page, which needs a click, and the page avoids exactly that today (`src/app/tv/page.tsx:17-20`).
**Correction:** one function with the fallback, used by the layout and by its `generateMetadata`.
Also, NFR-2 is not exact for `/tv`: the page does not read the session today, and with a symmetric key `getClaims` asks Auth. Say that this page is the exception, only for a browser with someone signed in.

#### C14 — LOW (Consistency, no contradiction) — correction — Two rules of the text test do not work as written
- "Every message that the schemas can give for an empty and for a wrong form is in `MESSAGES`" contradicts §3.5, which leaves the messages of Zod itself out of the list. An empty form gives "Invalid input: expected string, received undefined" for every missing field, and a wrong one gives "Invalid UUID" for the ids (run with the installed Zod). Check it with the fields present and wrong, and only for those that a person fills in; or drop it, since `say` already checks the type.
- Rule 3 reports "a capital letter followed by small ones", which is also true of `organizationId` and the other names in camel case: 59 places today. Rule 4 reports endings of ids such as `-error` and `-hint`, `items[`, `live-`, `sgb_`, the script of the theme and the `curl` example. None of these is in the exceptions, so the list would not be short. Ask for the capital at the start of a word, and accept names of fields and ids by a rule.

#### C15 — LOW (Consistency; Completeness) — correction — Places without a module, and sentences left from rev. 1
- §3.5 does not say where `Untold`, `Problem` and `tell` live, and §3.12 does not list them. `tell` needs `MESSAGES`, so it belongs in `src/server/form.ts` or in another `server-only` file.
- "The pages that show an error without a form use `tell` too" has no case: the page of an invitation and the error of a confirmation link (`sign-in/page.tsx:19`) write their own text. Remove it, or name the page.
- §6 says that §3.8 has "the proof to make and the alternative". There is no alternative anymore.
- §3.12 calls the change of the services "texts only", but their error types change, and `access` and `fact` become data.
- "A client component never imports `messages` or `audit`" has no check, and a small import would fit in the 15 KB of NFR-1. The text test can look for it in files with `"use client"`.
- `tests/lib/permissions.test.ts:22`, `:27` and `:57` find the groups by `label`, which leaves `PERMISSION_GROUPS`. §5.4 does not list that file.

### Security
Nothing changed for the worse since round 1: same function, grants, `search_path` and validation, and no service role key, secret, dependency, table or policy. `shownName` comes from the form, but it only decides if the person's own name is written. The fallback of the root layout only chooses a language, and the pages below still check the session.

### What is good
- `Untold` as an object, and not as a marked string, makes Typescript stop almost every forgotten translation.
- The language as an argument of `parseForm` removes the circle of imports and keeps the function easy to test.
- The implementer stops if the proof of the session fails, instead of changing AC3 alone.
- The existing tests that change are now named, almost all of them.

## Round 3 — 2027-01-01 — spec rev. 3

**Verdict:** APPROVED (weighted average 4.4) · **Conformance with the story:** CONFORMANT

C3 and C12 to C15 are resolved, and nothing HIGH or MEDIUM is open. Three LOW corrections remain. They are details of the new error types, they do not need another round, and none needs the user.

### Scores by dimension
| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 5 | Every decision and AC is covered, and the errors of every action now have a guard |
| Completeness | 25% | 4 | Files, modules and changed tests are listed; the answer of `SG042` has no test of its action (C18) |
| Consistency | 20% | 4 | §3.5 and §3.11 can be read against each other about `findSaleAction` (C16) |
| Feasibility | 15% | 4 | The types do what §3.5 says; the translation in `goals-editor` does not compile as described (C17) |
| Alignment | 15% | 5 | Rules on the server and in the database, Zod, new migration, grants, no dependency |

### Traceability (story → spec → test)
The tables of rounds 1 and 2 still hold, with these changes:

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D11, D12, AC4 | FR-3, §3.2, §3.5 | 5.3, 5.4, 5.7 | Covered |
| D15 | CON-1, §3.2, §3.11 | 5.3 | Covered |
| D3, AC8 | FR-2, §3.3 | 5.4, 5.7 | Covered |

Nothing in the spec goes beyond the story.

### Check against the code
Docker was off: no SQL ran, and nothing was tried in Auth or in the browser. The proof of §3.8 is still to be made during the implementation.

- **`Problem`.** Run with the installed Typescript: `{ ...problem, values }`, a `Problem` returned as it is, and `{ errors: { day: [untold] } }` are refused, and `{ ...tell(problem, language), values }` is accepted. With `FieldMessage` gone, the three actions of the calendar are guarded too.
- **Rules of §3.11.** An approximation of rules 3 and 4 ran over `src`. The exception for names of fields and ids leaves out 30 places: ids, selectors, `items[`, `live-`, `sgb_` and names of headers. None is a text for people. As written it also covers whole strings, so a future `"E-mail"` or `"Saved."` would escape: it is safer to apply it only to pieces of templates. The examples of the earlier rounds are still reported.
- **Webhook.** It imports only `UNEXPECTED_ERROR`, `CURRENCIES`, `amountSchema` and `fieldName` from files that change or are shared. `Problem` and `tell` do not reach it, so CON-2 holds.
- **Client components.** From `src/server` they import only actions and types, so the check of imports in §3.11 can pass.
- **`getPageLanguage`.** One function for the layout and its `generateMetadata` closes the path to the error page on `/tv`. `getLanguage` still throws, as §5.4 tests.

### Status of previous findings
| Finding | Status | Proof |
| --- | --- | --- |
| C3 | RESOLVED | §3.5: every service with a sentence returns a `Problem`, which a form refuses |
| C12 | RESOLVED | §3.5 (calendar, `findSaleAction`, `parseGoal`), §3.11 (no keys of `MESSAGES` in `actions.ts`) and §5.4; details in C16 and C17 |
| C13 | RESOLVED | §3.1 and §3.3 (`getPageLanguage`), and the exception in NFR-2 |
| C14 | RESOLVED | §3.11: the check of the schemas left, and rule 3 and the exceptions changed |
| C15 | RESOLVED | §3.5 (modules), §3.11 (imports), §3.12, §5.4 and §6; the sentence about pages without a form left |

C1, C2 and C4 to C11 stay resolved.

### Findings

#### C16 — LOW (Consistency, no contradiction) — correction — Where the sentence of `findSaleAction` lives
§3.5 says that actions have no sentence of their own, and that `findSaleAction` "also makes a `Problem`". If it makes it in `actions.ts`, it writes `"This sale was not found."` there, and §3.11 reports it.
**Correction:** the service of sales gives the `Problem`, for example in a `findSale` that `findSaleAction` calls, and the action only uses `tell`.

#### C17 — LOW (Feasibility, the approach works) — correction — `goals-editor` cannot translate an `Untold` with `amounts`
`Untold.sentence` is any `Message`, and `AMOUNT_MESSAGES` has only some of them. Typescript refuses `AMOUNT_MESSAGES[error.sentence]` (TS7053, run with the types of §3.5). The ways around it are a cast, or importing `messages`, which a client component must not do. The component also needs to know the language, and §3.2 only names `useTexts` and `useFormat`.
**Correction:** `Untold<Sentence extends Message = Message>`, with `parseGoal` and `parsePercent` returning the one of the keys of `AMOUNT_MESSAGES` (checked: it compiles, and is still accepted as an `Untold`). Say which hook translates it, such as a `useLanguage` in `src/components/language.tsx`.

#### C18 — LOW (Completeness, every FR with a test) — correction — Forgetting `missing` would answer "Goals saved."
For `SG042`, `goalError` returns `{ missing, isOutdated }` and no `error`. `saveGoalsAction` takes an answer without `error` as a success (`src/server/goals/actions.ts:21`), and the editor then closes (`goals-editor.tsx:93`). Nothing in the types makes the action look at `missing`, and §5.4 asks for only one error of each module.
**Correction:** add to `actions.test.ts` the answer of `SG042`, in both languages, with the amount and without `success`. Or make the result a union where the success has to be told apart.

### Security
Nothing changed since round 2: same function, grants, `search_path` and validation, and no service role key, secret, dependency, table or policy. `getPageLanguage` hides a failure of the session only to choose a language; the pages and services below still check the session and the membership, and still fail. The rollback is only in the spec.

### What is good
- One error type for all services, and no sentences in `actions.ts`: the compiler and the text test now cover each other's gaps.
- `getPageLanguage` keeps the rule of the TV, which nobody is there to click on, without hiding failures from the pages.
- The check of the imports of client components protects the limit of 15 KB before anyone measures it.
