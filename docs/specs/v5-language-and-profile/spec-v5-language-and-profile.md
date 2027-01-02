# Spec — Portuguese, English and the profile page (V5)

> **Story:** [story-v5-language-and-profile.md](story-v5-language-and-profile.md) (approved by analysis, rev. 4)
> **Status:** IMPLEMENTED (2027-01-02; approved as rev. 4, score 4.4, 2027-01-01). Approved in round 3; rev. 4 only settles its LOW findings
> **Branch:** `feat/v5-language-and-profile`
> **Complexity:** COMPLEX. 1 migration (one function), 1 new page, about 80 files whose texts move, no new dependency, no new table.

---

## 1. Overview

The app gets a language per request: the choice that the person saved in their user of Supabase Auth, or the one of the browser. Texts leave the components for files by area in `src/texts/`, each with both languages, and dates and numbers go through one formatter by language. A new profile page saves the name, through a new function of the database, and the language.

### 1.1 Why the language is in the session

`getUser` already reads the claims of the session on every page (`src/server/auth/service.ts:12`), and the claims have `user_metadata`. Reading the language there costs no query. The price is that a change only reaches a session when its token is renewed, so saving renews the one of this browser (FR-4), and the others follow within the life of a token (story D10).

The person can write anything there without the app. It only chooses between two texts, and anything unknown counts as no choice.

### 1.2 Why messages of the server keep their English sentence

Validation messages are text inside Zod schemas, and the errors of the services are text in their results. The English sentence stays as the identity of the message, with a type that only accepts known ones, and is translated in one place, when the action builds the answer for the form. The webhook, which shares schemas, keeps answering in English without any change, and the tests that read the messages of a schema stay as they are.

## 2. Requirements

### 2.1 Functional
- **FR-1** The language of a request is the saved choice of the signed-in person or, without one, the best match of `Accept-Language`, or English. *(D2, D5, D6, AC1, AC2, AC15)*
- **FR-2** The TV of the secret link only looks at `Accept-Language`. *(D3, AC8)*
- **FR-3** Every text of the app exists in both languages and follows the language of the request, in server and client components, titles, form answers and the audit. *(D11, D12, AC4, AC7)*
- **FR-4** Profile page with name, email and language. Saving writes the name, then the language, renews the session and renders the page again. *(D7, D8, D9, D10, D19, AC3, AC11, AC15a, AC15b)*
- **FR-5** `set_my_name` changes the name of the caller in all their organizations, or in none, with one audit entry in each where it changed. *(D1, AC12, AC13, AC14)*
- **FR-6** Dates, numbers, amounts, percentages, counts and lists follow the language. *(D11, AC5)*
- **FR-7** Amounts and percentages are read as today. *(D4, AC6)*
- **FR-8** The confirmation email has both languages. *(D14, AC10)*
- **FR-9** The audit has the subject "Members". *(D17, AC13)*
- **FR-10** README and brief. *(D18)*

### 2.2 Non-functional
- **NFR-1** The JavaScript of sign-in, dashboard, sales, settings/goals and TV mode grows at most 15 KB each, compressed. *(D16, AC17a)*
- **NFR-2** No extra query or request to Auth when a page opens. The exception is the TV of the secret link in a browser with someone signed in, because the root layout reads the session there too. *(D6)*
- **NFR-3** No hydration errors. *(AC17)*
- **NFR-4** 360, 1024 and 1440 px, both themes, both languages, without sideways scroll of the page. *(AC16)*
- **NFR-5** Nobody writes the name of another person, and `memberships` stays without a grant to write. *(AC14)*

### 2.3 Constraints
- **CON-1** No new dependency. Business rules in `src/server/`. Zod on every input.
- **CON-2** The webhook does not change: no file of `src/server/webhooks/` or `src/app/api/` is edited. *(D13, AC9)*
- **CON-3** Code, comments and docs in English; Portuguese only in `src/texts/`, the email template and the tests. *(D18)*

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 The language — `src/lib/language.ts` (FR-1, FR-2)

```ts
export const LANGUAGES = ["en", "pt-BR"] as const;
export type Language = (typeof LANGUAGES)[number];

export const isLanguage = (value: unknown): value is Language => …;

/** The first language that the browser prefers and the app has. */
export function preferredLanguage(header: string | null): Language;
```

`preferredLanguage` splits on commas, reads `;q=` (1 when missing, 0 when invalid), drops `q=0`, orders by `q` keeping the order of ties, and compares the primary tag without case: `pt`, `pt-PT` and `pt-BR` give `pt-BR`; `en` and `en-GB` give `en`; `*` and the others are skipped. Nothing left gives `en`. It never throws, whatever the header.

`src/server/language.ts` (`server-only`):

```ts
export const getBrowserLanguage = cache(async () =>
  preferredLanguage((await headers()).get("accept-language")));

export const getLanguage = cache(async () =>
  (await getUser())?.language ?? (await getBrowserLanguage()));

/** For the root layout only. Never fails because of the session. */
export const getPageLanguage = cache(async (): Promise<Language> => …);

export async function getTexts<Shape>(texts: Texts<Shape>): Promise<Shape>;
export async function getFormat(): Promise<Format>;
```

`cache` only remembers during a render. An action, which runs outside of one, reads the language once and passes it on to everything that it calls.

`getUser` also returns `language`: `user_metadata.language` of the claims when `isLanguage`, otherwise `null`.

### 3.2 Texts — `src/texts/` (FR-3)

`src/lib/texts.ts`:

```ts
export type Texts<Shape> = Record<Language, Shape>;
/** The same shape with any text, because Typescript takes a function of fixed sentences literally. */
type Widen<T> = [T] extends [string] ? string
  : T extends (...args: infer A) => infer R ? (...args: A) => Widen<R>
  : [T] extends [readonly unknown[]] ? { [Key in keyof T]: Widen<T[Key]> }
  : [T] extends [ReactNode] ? ReactNode
  : { [Key in keyof T]: Widen<T[Key]> };
/** Typescript refuses a text that is missing, or too many, in either language. */
export function defineTexts<Shape>(
  texts: { en: Shape; "pt-BR": NoInfer<Widen<Shape>> },
): Texts<Widen<Shape>>;
/** One has its own form; everything else, zero included, is plural. */
export const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
```

A text is a string, or a function that returns the whole sentence. Values arrive already formatted; a count comes as the number and its formatted text. A sentence with something marked inside takes and returns a `ReactNode`, so its file is `.tsx`:

```ts
export const salesTexts = defineTexts({
  en: { title: "Sales", found: (count: number, text: string) => plural(count, `${text} sale`, `${text} sales`) },
  "pt-BR": { title: "Vendas", found: (count, text) => plural(count, `${text} venda`, `${text} vendas`) },
});
```

One file per area, so that a page only brings its own: `common` (buttons and labels used in more than one area), `auth`, `organization` (onboarding, invitation, menu, roles), `dashboard`, `sales`, `settings`, `goals`, `products`, `members`, `permissions`, `integrations`, `calendar`, `audit`, `period`, `tv`, `notices`, `profile`, `amounts` and `messages`. A client component never imports `messages` or `audit`.

Constants keep their values, and their labels move: `PERMISSION_GROUPS`, `ENDED_PERMISSIONS`, `PERIOD_OPTIONS`, `WEEKDAYS`, `TV_ORDERS`, `TABS`, `PARTS`, `SUBJECTS`, the details of the company and `SECTIONS` of the menu. The labels are records by value, so Typescript also refuses a value without a label. `menuLinks` stops returning `label`; the menu looks it up by `section`.

Values that are shown as text today also get labels: the role, in `invite/[token]/page.tsx`, `invitation-list.tsx` and `member-list.tsx` (a label for a list, and one for the middle of a sentence); and the place on the podium (`placeText` of `src/lib/podium.ts`, which leaves: "1st" and "1º"). Two services return sentences that are not errors: `access` (`src/server/permissions/service.ts:28`) and `fact` (`src/server/integrations/service.ts:80`). They return the data instead, and the pages write the sentence.

Sentences built from pieces today (`countText`, `describeConflicts`, `describeGoal`, `describeDate`, `workingDaysLeftText`) become whole sentences in each language. `countText` leaves. The conflicts of permissions have one whole sentence for each `page` that `findConflicts` can give.

**Reading them**
- Server components and `generateMetadata`: `await getTexts(salesTexts)`.
- Client components: `useTexts(salesTexts)` and `useFormat()`, of `src/components/language.tsx`.
- A component used from both sides and without `"use client"` today (`month-nav`, `sign-out-button`, `tv/company`, `dashboard/month-strip`, `team-goals`, `integration-card`): if a client component imports it, it gets `"use client"` and the hooks; otherwise it becomes `async`. `ui/dialog` and `ui/sheet` have a "Close" text: they use the hook.
- Pure functions in `src/lib` and `src/server/*/view.ts` that return text receive the language, or the texts and the format, as an argument: `periodText`, `groupByDay`, `toEntry`. They never read the request.

### 3.3 The provider — `src/components/language.tsx` (FR-1, FR-3)

```tsx
"use client";
/** For the client components under it. The ones at the top of a part of the app also set <html lang>. */
export function LanguageProvider({ language, setsPage, children }: …)
```

- The root layout becomes `async`: `<html lang={language}>` and a provider without `setsPage`, for the error page and the 404 page.
- A provider with `setsPage`, whose layout effect writes `document.documentElement.lang`, is in `(auth)/layout`, `org/[orgId]/layout`, `onboarding/page`, `invite/[token]/page`, `tv/[orgId]/page` and `tv/page`. Following a link keeps the root layout as it was, and these start again when the person goes from one part to another, for example when the session ends. So no part mixes languages.
- `tv/page` gives `getBrowserLanguage()` to its provider and to its title. Nothing under it reads `getLanguage` (FR-2). The root layout does not know the address, so when a person with another choice opens the link, `<html lang>` comes with theirs and the provider corrects it when the page starts.
- `signInAction`, `signOutAction` and `saveProfileAction` call `revalidatePath("/", "layout")`, so the root layout and the pages kept by the browser also change.
- `error.tsx` is a client component and uses the hook.
- The root layout now reads the session, and `error.tsx` does not catch its errors. One function, `getPageLanguage` of `src/server/language.ts`, serves the layout and its `generateMetadata`, which Next.js runs for every page: if reading the session fails, it calls `unstable_rethrow`, as `attempt-notices.tsx` does, writes the error to the log and gives the language of the browser. So a failure of Auth never puts the error page on the TV of the link. The layouts below still fail as today, so the person gets the error page of the app.
- The description of the app moves to `generateMetadata` of the root layout, and `tv/page` has its own, in the language of the browser. The error page under `/tv` uses the root provider, and so the language of a person who is signed in there; the story only speaks of the TV itself, which answers its failures without that page.

### 3.4 Formats — `src/lib/format.ts` (FR-6, FR-7)

`createFormat(language): Format`, one object per language, kept in the module, with formatters made on first use:

| Function | English (as today) | Portuguese |
| --- | --- | --- |
| `money(50000, "BRL")` | `R$50,000.00` | `R$ 50.000,00` |
| `shortMoney(12500, "BRL")` | `R$12.5K` | `R$ 12,5 mil` |
| `percent(75.2)` | `75.20%` | `75,20%` |
| `day("2026-12-26")` | `Dec 26, 2026` | `26 de dez. de 2026` |
| `longDay("2026-12-26")` | `Saturday, December 26, 2026` | `sábado, 26 de dezembro de 2026` |
| `month("2026-12")` | `December 2026` | `dezembro de 2026` |
| `count(1042)` | `1,042` | `1.042` |
| `list(["a", "b", "c"])` | `a, b and c` (`en-GB`, as today) | `a, b e c` |

`formatMoney`, `formatShortMoney`, `formatPercent`, `formatDay`, `formatMonth` and `countText` leave, with their uses. `toCents`, `CURRENCIES`, `isMonth` and `shiftMonth` stay. The space between the symbol and the amount in Portuguese is U+00A0, as the browser gives it. A month at the start of a title or of a button gets a capital letter by CSS (`first-letter:uppercase`), not in the text. It goes in a block or `inline-block` element inside the button, because it does not work in the button itself, which is `inline-flex`.

The names of the months in the calendar of the period come from `Intl`. Its seven short weekdays are texts of `period`: "Mo, Tu, We…" as today, and "seg, ter, qua…". The columns of the charts must fit `R$ 12,5 mil`: the width of the axis is checked in the browser at 360 px.

Reading what people type does not change (`src/server/amount.ts`, `src/lib/goal-shares.ts`, `src/lib/sale-lines.ts`). `goals-editor` translates the message of `parseGoal` and `parsePercent` with `src/texts/amounts.ts`. In Portuguese: "Digite um valor como 50000.00, com ponto nos centavos e sem vírgula." Values that the app puts inside a field keep the format that the field accepts.

### 3.5 Messages of the server — `src/texts/messages.ts` (FR-3)

```ts
/** The messages of the server. Each English sentence is the identity of its message. */
export const MESSAGES = {
  ...AMOUNT_MESSAGES,
  "Enter your password.": "Digite sua senha.",
  …
} as const satisfies Record<string, string>;
export type Message = keyof typeof MESSAGES;
```

- Services return their errors in a type that a form does not accept, so an action that forgets to translate does not compile:

```ts
/** What went wrong, still to be said in the language of the person. Same keys as FormState. */
export type Untold<Sentence extends Message = Message> = { sentence: Sentence };
export type Problem = { message?: Untold; errors?: Record<string, Untold[]> };
/** For a form. */
export function tell(problem: Problem, language: Language): Pick<FormState, "message" | "errors">;
```

  `salesError`, the errors of the products, the `{ field, message }` of the calendar (`FieldMessage` leaves) and the plain `{ error?: string }` of the other services all become `{ error?: Problem }`. Spreading one in an answer fails, because `message` is not a text. Actions have no sentence of their own: the service of the sales gives `findSaleAction` the `Problem` of a sale that was not found, and the action only calls `tell`.
- `Untold` and `Problem` are types of `src/lib/form-state.ts`. `tell` is in `src/server/form.ts`, which is `server-only`.
- `parseGoal` and `parsePercent` return their error as an `Untold` of the sentences of `amounts` only. The schema of the goals reads its sentence, and `goals-editor` has to translate it with `AMOUNT_MESSAGES` and the language, which `useLanguage` of `src/components/language.tsx` gives, before it can show it.
- Schemas write their messages through `say(message: Message) => message`, of `src/lib/say.ts`, which only checks the type. The limits of the company details become one sentence each ("Use at most 30 characters.").
- `parseForm(schema, formData, language)` translates every issue, and stays synchronous. Each action starts with `const language = await getLanguage()`. A message that is not in the list comes from Zod itself and only appears in forms that somebody tampered with: in English it stays as today, and in Portuguese it is the translation of "Check this value.".
- Actions build their success texts from the files of their area, with the same `language`.
- For `SG042`, `saveGoals` returns `{ status: "below", missing, currency }` instead of a sentence, and the action writes it with the format. The result is a union by `status` ("saved", "below", "failed" with a `Problem` and `isOutdated`), and the action has a `switch` over all of them, so that none can be taken for "Goals saved.".
- `UNEXPECTED_ERROR` stays exported, in English, for the webhook.

### 3.6 Audit — `src/server/audit/view.ts` (FR-3, FR-9)

`toEntry(row, language)`. The sentences move to `src/texts/audit.ts`, one function for each action and language, which receive the payload already formatted. What cannot be explained still shows the technical name of its action.

New subject `members`, after `permissions`, with the action `member.name_changed` and payload `{ old: string, new: string }`:
- English: "Changed their own name." with the change "Name". Portuguese: "Mudou o próprio nome."
- The author is the current name, as in the other entries.

### 3.7 Name — `supabase/migrations/20270105120000_my_name.sql` (FR-5)

```sql
-- Changes the name of the caller in all their organizations, or in none.
-- SG044: invalid name.
create function public.set_my_name(display_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  new_name text := btrim(set_my_name.display_name);
  membership record;
begin
  if auth.uid() is null then
    raise exception 'Only signed-in people can do this' using errcode = '42501';
  end if;
  if new_name is null or char_length(new_name) not between 2 and 80 then
    raise exception 'The name must have from 2 to 80 characters' using errcode = 'SG044';
  end if;

  for membership in
    select m.id, m.organization_id, m.display_name as old_name
    from public.memberships m
    where m.user_id = auth.uid() and m.display_name <> new_name
    -- Always in the same order, so that two changes at once wait instead of blocking each other.
    order by m.id
    for no key update
  loop
    update public.memberships m set display_name = new_name where m.id = membership.id;
    perform private.write_audit(
      membership.organization_id, 'member.name_changed', 'membership', membership.id,
      jsonb_build_object('old', membership.old_name, 'new', new_name)
    );
  end loop;
end;
$$;

revoke all on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;
```

It has no parameter that says whose name, so there is nothing to attack (NFR-5). The trigger `announce_change` of `memberships` tells the open TVs of each organization. An identical second call finds no row and writes nothing.

**Data access:** no table, policy or grant changes. `memberships` stays read only for clients. `audit_log` is written by the function only.

**Rollback SQL:**
```sql
drop function public.set_my_name(text);
```
The entries already written stay. The previous version of the app shows them with the technical name of the action.

### 3.8 Profile — `src/server/profile/`, `src/app/org/[orgId]/profile/` (FR-4)

- `schema.ts`: `{ organizationId, name: displayNameSchema, shownName: z.string(), language: z.enum(LANGUAGES, "Choose a language.") }`.
- `service.ts`, `getProfile(organizationId)`: `requireOrganization`, then the name there, the email of `getUser` and the current language. `saveProfile(input)`:
  1. `requireOrganization(organizationId)`.
  2. If `name` differs from `shownName`, `set_my_name`. The form keeps `shownName` in its state: the name that the page had when it opened, and then the one that the action answers as saved, `savedName`, also after a partial failure. The text of the field is also state of the form, started once from the same name, and only typing changes it. A page rendered again changes neither, so what the person sees is always what is compared. So an old tab that only changes the language does not bring an old name back. `SG044` is an error of the field; anything else is thrown.
  3. `auth.updateUser({ data: { language } })`, then `auth.refreshSession()`. An error of either gives `{ error }`: "Your name was saved, but the language could not be changed here. Try again." when step 2 wrote, or "The language could not be changed here. Try again.". The sentence is also true when only the renewal failed. Trying again repairs both cases.
- After a partial failure `shownName` is already the new name, so saving again skips step 2 and writes no second entry (AC15b).
- `actions.ts`, `saveProfileAction`: `parseForm`, service, `revalidatePath("/", "layout")` also after a partial failure, since the menu shows the name. The success text, "Profile saved.", is in the language that was just saved, and not in the one of the request.
- `page.tsx` and `profile-form.tsx`: title "Profile" and "Only yours. It follows you in every organization."; a card with Name (hint: "It changes in all your organizations."), Email (read only, `readOnly`, not sent), Language (the select with "English" and "Português (Brasil)", each in its own language with `lang`, and the hint "Texts, dates and numbers. The currency stays the one of the organization."), and "Save", which is off while saving.
- `menu.tsx`: the initials, name and role become a link to `/org/[orgId]/profile`, with `aria-current`, next to the sign-out button, and it closes the menu of narrow screens like the others. Its name for screen readers starts with "Your profile".

**What the implementer must prove:** that after `updateUser` and `refreshSession` in an action, the render of the same answer already reads the new claims (Next.js documents that writing a cookie in an action renders the page and its layouts again with the new value, `mutating-data.md:510`). Both the installed code and the documentation say that it does. If the proof fails, the implementer stops and reports it, because reloading the page would change AC3 of the story.

### 3.9 Email — `supabase/templates/confirmation.html`, `supabase/config.jsonc` (FR-8)

`signUp` sends `options.data: { email_language: <language of the request> }`, a different name from `language`, so it is not a choice. Body and subject choose with:

```
{{ if eq (printf "%v" .Data.email_language) "pt-BR" }}…{{ else }}…{{ end }}
```

In `config.jsonc` the quotes of the subject are written `\"`; in the HTML file, and in the panel of a remote project, they are not. `printf` also covers a user without the value. The link is the same in both. Who signs up again before confirming is not changed by Auth, so the second email keeps the language of the first one; the implementer confirms it in Mailpit, and it is accepted. The local services are restarted to read the new subject (`supabase stop` and `start`, which keep the data).

### 3.10 Translation

Tone: direct, "você" implied, sentence case, as in the English texts. Glossary:

| English | Portuguese | English | Portuguese |
| --- | --- | --- | --- |
| Dashboard | Dashboard (the user's decision, 2027-01-02) | Working calendar | Calendário de trabalho |
| Sale, Sales | Venda, Vendas | Working day | Dia útil |
| Return | Devolução | Day off | Folga |
| Fee, Refund | Taxa, Reembolso | Extra working day | Dia de trabalho extra |
| Goal, Daily goal | Meta, Meta do dia | Members | Membros |
| Ranking | Ranking | Invitation, Invite | Convite, Convidar |
| Organization, Company | Empresa | Permissions | Permissões |
| Owner, Manager, Seller | Dono, Gerente, Vendedor | Integrations | Integrações |
| Products and services | Produtos e serviços | Token, Webhook | Token, Webhook |
| Best-selling products | Mais vendidos | TV mode, TV link | Modo TV, Link da TV |
| Audit | Auditoria | Archive, Restore | Arquivar, Restaurar |
| Settings | Configurações | Sign in, Sign out | Entrar, Sair |
| Region | Região | Dismiss | Dispensar |
| Net | Líquido | Profile | Perfil |

English texts do not change, except where a sentence built from pieces needs it; any change is declared.

### 3.11 Test against fixed texts — `tests/texts.test.ts` (FR-3, AC18)

Reads the files of `src/app`, `src/components`, `src/lib` and `src/server` with the compiler of Typescript, already a development dependency, and reports:
1. text between JSX tags with a letter;
2. a string in the attributes `aria-label`, `title`, `label`, `placeholder`, `hint`, `description` and `alt`;
3. any other string that looks like a text: two words of letters separated by a space, a word that starts with a capital letter followed by small ones (and not a capital in the middle, as in `organizationId`), or digits followed by letters, such as "1st";
4. any piece of a template with a word of two or more letters.

Not reported: classes (`className`, `cn`, `cva`, and strings where every word is a class, by the characters that only classes have), addresses (pieces that start with `/`, `?` or `#`), imports, types, `throw new …` and `console.*`, selectors of Supabase (`select`), SQL codes, names of headers and keys of the keyboard, `src/server/webhooks` and `src/app/api`. Also not reported: names of fields and ids, which are pieces of templates, and not whole strings, without spaces and that touch `-`, `_`, `.`, `[` or `]`, the script of the theme and the `curl` example of the webhook. Keys of `MESSAGES` are accepted only in `src/lib` and in the files of `src/server` that are not `actions.ts`: in a component or in an action they are a fixed text. Anything else that is not a text for people goes in a short list with file and text, and the reason. The test has its own cases that prove that each rule catches its example.

The same file checks that: the texts of both languages have the same type of value at each place; no Portuguese text is empty or equal to the English one, except a short list ("Webhook", "Token", "Ranking"…); and no file with `"use client"`, nor a file that one of them imports by value, imports `messages` or `audit`. The type of `say` already guarantees that the messages of the schemas are in `MESSAGES`.

### 3.12 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20270105120000_my_name.sql` | new | FR-5 |
| `src/types/database.ts` | generated | FR-5 |
| `src/lib/{language,texts,format,say}.ts`, `src/server/language.ts`, `src/components/language.tsx` | new | FR-1, FR-3, FR-6 |
| `src/texts/*.ts(x)` | new | FR-3 |
| `src/server/profile/{actions,schema,service}.ts`, `src/app/org/[orgId]/profile/{page,profile-form}.tsx` | new | FR-4 |
| `src/lib/{amount,count,day,money,month,period,permissions,podium,tv-orders,weekdays,goal-shares,use-leave-warning}.ts` | changed (`count`, `day` may leave) | FR-3, FR-6 |
| `src/components/form.tsx` | changed: `SelectField` gets `hint`, and `lang` in an option | FR-4 |
| `src/lib/form-state.ts`, `src/server/form.ts` | changed: `Untold`, `Problem`, `tell`, language of `parseForm` | FR-3 |
| `src/server/*/{actions,schema,service,view,menu,summary}.ts`, except `webhooks` | changed: texts, type of the errors, `access` and `fact` as data | FR-3 |
| `src/server/auth/{service,actions}.ts` | changed: `language` of the user, `email_language`, pages rendered again | FR-1, FR-3, FR-8 |
| `src/app/**/*.tsx`, `src/components/**/*.tsx` with texts or formats | changed, texts only | FR-3, FR-6 |
| `supabase/templates/confirmation.html`, `supabase/config.jsonc` | changed | FR-8 |
| `tests/**` | new and changed | §5 |
| `supabase/tests/profile.test.sql` | new | FR-5 |
| `README.md`, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md` | changed | FR-10 |

README: the feature, and "Planned" without it. Brief: §2 (the Portuguese texts of the app are the exception to the English repository), the acceptance of V5, and `SG044` where the codes are listed, if they are.

### 3.13 Order of work

1. Before any change, a production build, and the size of the JavaScript of the five pages (NFR-1), saved for the comparison.
2. Migration and its tests. 3. Language, formats, provider. 4. Texts, area by area, with the test of §3.11 on from the first one and a temporary list of what is left, which ends empty. 5. Profile. 6. Email. 7. Docs.

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1, AC2 | FR-1 | 5.1, 5.4, 5.7 |
| AC3 | FR-4 | 5.7 |
| AC4 | FR-3 | 5.3, 5.7 |
| AC5 | FR-6 | 5.2, 5.7 |
| AC6 | FR-7 | 5.2, 5.7 |
| AC7 | FR-3 | 5.5 |
| AC8 | FR-2 | 5.4, 5.7 |
| AC9 | CON-2 | 5.6 |
| AC10 | FR-8 | 5.8 |
| AC11, AC15a, AC15b | FR-4 | 5.4, 5.7 |
| AC12 | FR-5 | 5.9, 5.7 |
| AC13 | FR-5, FR-9 | 5.9, 5.5, 5.7 |
| AC14 | FR-5 | 5.9, 5.4 |
| AC15 | FR-1, FR-4 | 5.1, 5.4 |
| AC16 | NFR-4 | 5.7 |
| AC17 | NFR-3 | 5.7 |
| AC17a | NFR-1 | 5.10 |
| AC18 | all | all suites |

## 5. Test plan

### 5.1 `tests/lib/language.test.ts`
- `pt-BR,pt;q=0.9,en;q=0.8`, `pt-PT`, `PT` and `fr,pt;q=0.8,en;q=0.5` → `pt-BR` *(FR-1)*
- `en-US,pt;q=0.9`, `es`, `*`, `pt;q=0`, null, empty, broken and very long headers → `en`
- `en;q=0.5,pt;q=0.9` → `pt-BR`: the order is the one of `q`
- `isLanguage` refuses `pt`, `PT-BR`, `fr`, null, a number and an object

### 5.2 `tests/lib/format.test.ts`
- Every line of the table of §3.4, in both languages, with the three currencies, negative amounts and zero *(FR-6)*
- The tests of `day`, `money`, `month` move here with the same expected English values
- `amountSchema` and `parseGoal` refuse `50000,00`, `50.000,00` and `50.000`, and accept `50000.00` *(FR-7)*

### 5.3 `tests/texts.test.ts`
- §3.11.

### 5.4 `tests/server/`
- `language.test.ts`: a failure of the session gives the browser in `getPageLanguage`, and is thrown by `getLanguage`; choice over browser; unknown value in the claims → browser; signed out → browser; `getBrowserLanguage` ignores the choice *(FR-1, FR-2)*
- `profile/service.test.ts`: same name as the shown one → no call to `set_my_name`, also when the saved one is another; new name → one call; order name, language, renewal; failure of `updateUser` and of `refreshSession`, with and without a new name; `SG044`; non-member → 404 *(FR-4)*
- `profile/schema.test.ts`: names of 1 and 81 characters, language `fr`
- `form.test.ts`: messages in both languages, and an unknown message. `tell`: a message, messages by field and by line
- `actions.test.ts`: errors and successes in Portuguese for one action of each module, the three of the calendar and `findSaleAction` (the type `Problem` covers the others); `saveGoalsAction` below the company goal, in both languages, never answers a success; `revalidatePath("/", "layout")` in the three actions
- `auth`: `signUp` sends `email_language`, and never `language`
- Existing tests that change because of the signatures, keeping what they prove: `form`, `actions`, `tv/actions` (language mocked), `tv/routes` (the page returns the provider, and the mock of `next/headers` has `headers`), `notices/route` (`language` of the fake user), `organizations/menu` (no `label`), `permissions/service`, `integrations/service`, `goals/service`, `sales/service`, `products/service` and the other tests of errors of services (`Problem`), `audit/service`, and `lib/{period,podium,permissions,goal-shares}`

### 5.5 `tests/server/audit/view.test.ts`
- The existing cases, with `"en"`, keep their expected texts. A table with every action of `ACTIONS_BY_SUBJECT` in `pt-BR` *(FR-3, AC7)*
- `member.name_changed`, and the subject `members`

### 5.6 Webhook
- The existing tests pass without any edit. In the running app, the same invalid request with `Accept-Language: pt-BR` and with `en` gives the same bytes *(CON-2)*

### 5.7 Browser (production build, port 3123)
- Every page and dialog in Portuguese, with a search, without regard to capitals, of the visible text, `aria-label` and `title` for the English values of `src/texts` and for the values of the roles *(AC4)*
- The four ways in of AC1, and the choice against the opposite browser, for two people of the same organization
- Save: page, menu, title and `<html lang>` without a reload; then a link, the back button, a new tab; sign out → language of the browser
- TV link opened in a browser in English by someone with Portuguese, and the opposite; TV mode of a member
- New name in the menu, members, sales, ranking, an open TV and the audit; someone in two organizations with two names
- Two names in a row on the same page, and back to the first one; a name changed in another tab, and then only the language saved here: the field keeps what it had, and typing the name of the other tab, or the first one after it, is compared with what the field showed
- Partial failure, with the request to Auth blocked; 404 and error page in both languages
- 360, 1024 and 1440 px, both themes, both languages: sideways scroll, cut texts, contrast; console without hydration errors in any page *(AC16, AC17)*

### 5.8 Email
- Sign-up in each language, in Mailpit: subject, body, and the link confirms the account. The new person has no choice. A user created without `email_language` → English

### 5.9 `supabase/tests/profile.test.sql`
- Changes the name in two organizations and writes one entry in each, with the payload and the actor; an organization that already had the name gets no entry
- A second identical call writes nothing. Spaces around are removed
- Null, 1 and 81 characters → `SG044`, and nothing changes in any organization. `anon` → `42501`
- The name of another member of the same organization does not change. An `update` of `memberships` by `authenticated` → `42501`, for owner and seller
- A seller cannot read the entry; owner and manager can, and not the ones of the other organization
- The TV is told once per organization

By hand, outside the file: the migration over a database seeded at the previous version, the rollback, and the migration again.

### 5.10 Size
- The pages of NFR-1, before and after, by the compressed size of the scripts that each one asks for

### 5.11 Manual (user)
Open the sign-in page with the browser in Portuguese; sign in, open the profile from the menu, choose English and save; change the name and look at the menu, the ranking, an open TV and the audit; open the TV link; record a sale and edit a goal in Portuguese; create an account and read the email in Mailpit; repeat on a phone.

## 6. Risks and points of attention
- **Renewed session in the same answer** → §3.8 has the proof to make, and the implementer stops if it fails.
- **Values that the server and the browser format differently** → `Intl` comes from Node in one and from Chrome in the other. Checked by the console of every page (5.7).
- **Life of a token** → one hour is the local setting; the remote project can have another.
- **Remote project** → the user applies the migration and copies the subject and the template of the email to the panel of Supabase. Until the migration is there, saving a new name fails with the error page; the language works.
- **Large diff** → §3.13 keeps each step working, and English texts stay equal, so the existing tests protect the behavior. The ones whose signatures change are listed in §5.4.
- **The email has no automatic test** → CI only starts the database, so §5.8 is done in Mailpit, by the implementer and by the validator.

## 7. Out of scope
As in the story, §6.

## 8. Critique resolution
**Round 1 (NEEDS_REVISION, 4.2) → rev. 2**
- C1 → §3.2, with the type of the critique.
- C2 → §3.2 (roles, places, `access`, `fact`), §3.11 (rule 4, ordinals, where `MESSAGES` is accepted), §3.12 and §5.7.
- C3 → §3.5: services return `Problem`, which a form does not accept.
- C4 → §3.8 and §5.7: the field is state too.
- C5 → §3.3.
- C6 → §5.4 and §5.9.
- C7 → §3.4: the short weekdays are texts.
- C8 → §3.8: the implementer stops if the proof fails, and the message covers both failures.
- C9 → §3.9.
- C10 → §3.1 and §3.5: one reading for each action.
- C11 → §3.4 and §3.12.

**Round 2 (NEEDS_REVISION, 4.3) → rev. 3**
- C12 → §3.5 (calendar, `findSaleAction`, `parseGoal`), §3.11 (no sentences in `actions.ts`) and §5.4.
- C13 → §3.3 (`getPageLanguage`) and NFR-2.
- C14 → §3.11.
- C15 → §3.5 (modules), §3.11 (imports of client components), §3.12, §5.4 and §6.

**Round 3 (APPROVED, 4.4) → rev. 4**
- C16 → §3.5. C17 → §3.5. C18 → §3.5 and §5.4. The suggestion about whole strings → §3.11.
