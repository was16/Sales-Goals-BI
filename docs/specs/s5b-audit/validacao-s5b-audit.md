# Validation — Notice of blocked attempts and audit page (S5b)

## Round 1 — 2026-12-28

**Verdict:** APPROVED (no open findings)

lint ok · typecheck ok · tests 742/742 in 42 files · test:db 1038/1038 in 13 files · test:parity 7/7 · build ok · generated types up to date (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run test:parity`, `npm run build`, `supabase gen types | diff`)

Base `22da947`, uncommitted working tree. "Live" means the production build on port 3177 with the local database, opened in headless Chrome by an owner, a manager, a seller, the owner of the other organization and the TV of the link. Attempts were made by calling `tv_by_link` in the database, with the "once a minute" limit cleared between them.

### Conformance (spec → code)

| Item | Status | Evidence |
| --- | --- | --- |
| Migration | OK | `supabase/migrations/20270101120000_audit.sql` is identical to the SQL of spec §3.1 (`diff`) |
| FR-1 announcement | OK | migration `:22-52`; `supabase/tests/audit.test.sql` (Announcement). Live: the notice came 0.7 s after an attempt |
| FR-2 `tv_attempts` | OK | migration `:56-80`; `audit.test.sql` (Counting, Two organizations) |
| FR-3 dismissing | OK | migration `:83-103`; `audit.test.sql` (Dismissing) |
| FR-4 notice on every page | OK | `src/app/org/[orgId]/layout.tsx:46`, `src/app/onboarding/page.tsx`, `src/app/invite/[token]/page.tsx`, `src/app/tv/[orgId]/page.tsx`; `src/components/attempt-notices-client.tsx:61-75`. Live: Settings, Goals, "New organization", an unknown invitation, and TV mode of a member |
| FR-5 two actions | OK | `attempt-notices-client.tsx:77-81,125-146`; `src/lib/notices.ts`. Live: "See the audit" also works from the audit page with other filters, and from the same address |
| FR-6 audit page | OK | `src/app/org/[orgId]/audit/page.tsx`; `src/server/audit/service.ts:14-60`. Live: a seller gets a 404 |
| FR-7 filters | OK | `service.ts:28-32,62-65`; `schema.ts:27-28`. `SelectField` has its value as key, so the filters on the page follow the address (live) |
| FR-8 19 texts | OK | `src/server/audit/view.ts:82-158`. The payload schemas match every call of `write_audit` in the migrations |
| FR-9 TV link card | OK | `audit/page.tsx:131-155`; `src/server/tv/actions.ts:39`. Live: after "Turn off", the page has "There is no link.", the new entry and the link to Settings, and the TV of the link lost its numbers in 1.4 s |
| FR-10 `actor_id` | OK | migration `:180-182`; `audit.test.sql` (Isolation) |
| FR-11 menu | OK | `organization-nav.tsx:30`; `layout.tsx:40`. Live: a seller does not have it |
| NFR-1 to NFR-4 | OK | `src/components/attempt-notices.tsx:7-32`, in `Suspense` on the four pages; index in migration `:18`. Live: the region exists before any notice, the focus and a half-typed value stay, no connection component for sellers |
| CON-1 to CON-4 | OK | No new dependency; Zod in `src/app/notices/route.ts:24` and `audit/service.ts` |
| CON-3 `live.ts` | OK | See below |
| AC1 to AC13, AC15 | OK in code and tests | Rows above. Not run live: 65 seconds without Realtime (AC1), and someone who manages one organization and sells in another (AC7, covered by pgTAP) |
| AC14 | OK, except the screen reader | Live: no sideways scrolling at 375 px and 1280 px on Settings and Audit; at the end of the page the content stops where the notice starts |
| §5.1 pgTAP | OK | `audit.test.sql` (75), `tenant_isolation.test.sql` (203) |
| §5.2 Vitest | OK | Every file and case of the list exists |

**`src/lib/live.ts` against the base version of `use-tv-data.ts`, line by line:** the client options, `ask`, `schedule`, `run`, the visibility check, the interval and the cleanup are the same. The order is the same too: state first, then the channel, and the new channel is joined before the old one is left. An answer without data keeps the channel. TV mode does not pass `asksAtOnce`, so it still waits for a channel or for the minute. The only change is the storage key, as the spec says. Live: after a change of the settings, the TV of the link and the one of a seller asked again.

**Existing pgTAP tests:** not weakened. No assertion was removed. The member still reads the log through RLS, and only the author comes from `pg_temp.author(id)`, compared with the same values as before.

### Findings

None.

### Declared divergences

| # | Result |
| --- | --- |
| 1 `getAttemptNotices` calls `requireUser` | Accepted, technical: the service checks the session again, as the project asks |
| 2 "Webhook" without a label | Accepted: only when the token is not found, which no function of the app causes |
| 3 `aria-atomic="true"` in the text of a card | Accepted, technical: each card is still read by itself (NFR-2). To be confirmed with the screen reader |
| 4 error of "Turn off" inside `EndTvLinkForm` | Accepted, technical: the form is now on two pages |
| 5 type `SupabaseAddress` exported again | Accepted, technical |
| 6 `pg_temp.author(id)` | Accepted: it is what spec §5.1 describes |

No unreported change and no unreported failure. The File List matches the diff. No secret in the changed files.

### Notes (non-blocking)

- **Count after a slow dismissal:** if a new attempt arrives while a dismissal is still being saved (4 s in the test), the notice comes back, as AC4 asks, but its number also includes the dismissed attempts until the next question, up to a minute later. Asking again after a successful dismissal would fix it.
- **"See the audit" with a slow server:** the navigation waits up to 5 seconds, as in the spec. Someone who opens another page meanwhile is still taken to the audit.
- **Focus after "Dismiss":** the button leaves the page, so a keyboard user starts again from the top of the document. The spec does not ask for anything else.
- **Still for the manual test (spec §5.3):** step 5 in full screen, step 6, step 7 (Realtime stopped), the keyboard and the screen reader of step 9, and step 10. The coordinator will do them.
- The database was reset at the end: 634 sales, no TV link, empty `audit_log` and `attempt_dismissals`.
