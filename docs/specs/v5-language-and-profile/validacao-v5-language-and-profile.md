# Validation — v5-language-and-profile

## Round 1 — 2027-01-02

**Verdict:** APPROVED
lint ok · typecheck ok · tests 1435/1435 · test:db 1399/1399 (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`)

Also run: `npm run test:parity` 7/7, `npm run build` exit 0, generated types equal to `src/types/database.ts` (empty diff). Base: `6d7a25c`, everything uncommitted. Browser checks used the production build on port 3123, with the validator's own scripts.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
|---|---|---|
| FR-1, AC1, AC2, AC15 language of the request | OK | `src/lib/language.ts:5,21`, `src/server/language.ts:12-37`, `src/server/auth/service.ts:20`. Browser: pt, fr/pt/en, en, es and no header; choice in another browser; another person not affected; sign-out goes back to the browser; unknown saved value ignored; `fr` refused by the server |
| FR-2, AC8 TV of the secret link | OK | `src/app/tv/page.tsx` only uses `getBrowserLanguage`. Both opposite combinations checked, and TV mode of a member |
| FR-3, AC4, AC7 every text | OK | `src/texts/`, `src/lib/texts.ts:18`, `src/components/language.tsx:11`, `src/server/audit/view.ts:172`. Sweep of 662 strings in Portuguese (owner, manager, seller): only seed data, product codes, the app name and technical fields are in English. Return flow, goal states, 404 and error page checked in both languages |
| FR-4, AC3, AC11, AC15a, AC15b profile | OK | `src/server/profile/`, `src/app/org/[orgId]/profile/`, `src/app/org/[orgId]/menu.tsx:45,82-89`. One POST, no reload, and page, menu, title and `<html lang>` change. Partial failure forced with a temporary trigger on `auth.users`: right message, form kept, no second audit entry. Narrow menu opened by keyboard, and it closes after the link |
| FR-5, AC12, AC13, AC14, NFR-5 name | OK | `supabase/migrations/20270105120000_my_name.sql`, `src/server/profile/service.ts:39`. Two organizations, two entries; a repeated save writes none; an open TV changes by itself; a name changed in another tab is kept. Direct API: `anon` 42501, 1 and 81 characters SG044, PATCH of `memberships` 42501 for owner and seller |
| Access of sellers | OK | 404 on the audit and every settings page; by API no audit row, and 42501 on `set_goals`, `set_time_zone` and `audit_entries` |
| FR-6, AC5 formats | OK | `src/lib/format.ts:84`, `tests/lib/format.test.ts` |
| FR-7, AC6 typed amounts | OK | `src/lib/amount.ts:4`, `src/lib/goal-shares.ts:7,26,34`. `50000,00`, `1,5` and the share `25,5` refused in both languages, with the format explained |
| FR-8, AC10 email | OK | `supabase/config.jsonc:289`, `supabase/templates/confirmation.html:2`, `src/server/auth/service.ts:52`. Mailpit: both languages, links confirm the account, no saved choice; without `email_language` it is in English |
| FR-9 audit subject "Members" | OK | `src/server/audit/schema.ts:11,112`, `src/texts/audit.ts:26,149` |
| FR-10 docs | OK | `README.md:29,107-113`, `docs/PROJECT_BRIEF.md` |
| NFR-1, AC17a size | OK | Measured on BASE and V5, growth in KB: sign-in 9.3, dashboard 12.6, sales 7.8, goals 7.8, members 8.3, integrations 8.6, products 7.2, company 6.8, calendar 7.4, audit 12.3, TV 5.5, TV link 5.2 (limit 15) |
| NFR-2 | OK | No new query when a page opens; the exception of the TV link is the one in the spec |
| NFR-3, NFR-4, AC16, AC17 | OK | 13 pages of the app, sign-in, sign-up, TV mode and 8 dialogs at 360, 1024 and 1440 px, both themes, both languages (webhook dialog at 1024 px only in Portuguese): no sideways scroll, no cut text, no text contrast below 4.4, no console or hydration error. The probe was tested first against known faults |
| CON-1, CON-2, AC9 | OK | `package.json`, `src/server/webhooks/` and `src/app/api/` have no diff. 12 webhook requests give the same answer with pt-BR, en and no header, and the same as BASE |
| CON-3 | OK | `tests/texts.test.ts` |
| Tests §5.1 to §5.6, §5.9 | OK | `tests/lib/{language,format}.test.ts`, `tests/texts.test.ts`, `tests/server/`, `supabase/tests/profile.test.sql` (38 tests) |
| Migration rollback | OK | Dropped and applied again by SQL over a database with data: grants and `search_path` as expected |
| Story tasks and File List | OK | The File List equals the real diff (188 files). Only "Manual test" is open, and it belongs to the user |

### Findings

None.

### Notes (non-blocking)

1. **`/tv` during an Auth outage is slower than before.** It needs a browser with an expired session and Auth down. Two opens in a row took 60.1 s and 24.5 s on BASE, and 84.6 s and 48.0 s on V5. `src/proxy.ts` already caused most of the wait, as the implementer guessed, but the root layout (`src/app/layout.tsx`, `getPageLanguage`) tries to renew the session again and adds about 24 s. This is one run of each version. `/sign-in` did not get worse (58.9 s and 57.8 s), nor did `/tv/data` and the redirect of the dashboard, which only go through the proxy. Without a session, `/tv` is not affected (0.2 s). NFR-2 accepts the extra read of the session, but the spec does not mention this delay.
2. **Declared divergences accepted.** Technical: the client `not-found` components, `{ error? }` in the products services, `findSale`, the fixed order of the company fields, the spacing classes and `tests/server/problems.ts`. The message "Use 2 to 80 characters." for `SG044` is also fine. The small changes in English texts (goal share for screen readers, "of 1,042", one sentence per page in the permission conflict, role names from the texts) are allowed by spec §3.10 because they were declared.
3. A name made only of tabs or zero-width characters is accepted when calling `set_my_name` directly, and shows as blank in the ranking. The functions that create an organization and accept an invitation have the same `btrim` rule.
4. The English wording of member access ("X of 8 permissions") and of the integration facts is no longer asserted in tests, because the services now return data. No other assertion got materially weaker.
5. With the sale dialog open over the list, the title is only "Sales Goals BI". BASE does the same.
