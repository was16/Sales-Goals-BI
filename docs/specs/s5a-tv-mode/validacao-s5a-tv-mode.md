# Validation — TV mode (S5a)

## Round 1 — 2026-12-28

**Verdict:** REJECTED (1 FAILURE, 1 PENDING)

lint ok · typecheck ok · tests 633/633 · test:db 944/944 in 12 files · test:parity 7/7 · build ok · generated types up to date (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run test:parity`, `npm run build`, `supabase gen types | diff`)

Base `67401f1`, uncommitted working tree. Besides the suites, the production build ran on port 3177 against the local database, with a script that called the database and the routes as a signed-out caller, an owner and a seller. "Live" below means that. No browser was used.

### Conformance (spec → code)

| Item | Status | Evidence |
| --- | --- | --- |
| FR-1 settings | OK | `supabase/migrations/20261231120000_tv_mode.sql:8-40,193-240`; `src/server/tv/schema.ts:16-27`; `src/app/org/[orgId]/settings/tv-forms.tsx:23-87` |
| FR-2 link | OK | migration `:243-285`; `src/server/tv/service.ts:67-85`; `tv-forms.tsx:89-148` |
| FR-3 cookie and address | **V1** | The cookie is right (`src/server/tv/cookie.ts:8-17`, `src/app/tv/data/route.ts:19`), the redirect is not (`src/app/tv/open/[token]/route.ts:8`) |
| FR-4 `/tv` | OK | `src/app/tv/page.tsx:25-43`; no `member`, so no controls (`tv-screen.tsx:114`) |
| FR-5 `/tv/[orgId]` | OK | `src/app/tv/[orgId]/page.tsx:10-29`; `controls.tsx:18-51`; `dashboard/page.tsx:48-52` |
| FR-6 numbers and marks | OK | migration `:54-188`; `src/app/tv/ranking.tsx`, `company.tsx` |
| FR-7 database leaves out | OK | migration `:171-173,180,295-318,353-367`. Live: no `amounts` object and no currency for the link; a member only gets them with `amounts=1` |
| FR-8 attempts | OK | migration `:340-351`. Live: 4 simultaneous attempts were all refused and recorded 1 entry, payload `{}` |
| FR-9 announcements | OK | migration `:375-488`; `src/app/tv/use-tv-data.ts:60-112`; `src/lib/tv-requests.ts`. Live: about 80 ms after a sale; empty message (Realtime adds only a random message id) |
| FR-10 celebrations | OK | `src/lib/celebrations.ts:40-72`; `src/app/tv/celebration.tsx` |
| FR-11 lost access or connection | OK | `use-tv-data.ts:77`; `tv-requests.ts:7-14`; `src/server/supabase/session.ts:43-49`; `src/app/tv/[orgId]/data/route.ts:12` |
| FR-12, FR-13 | OK in code | `ranking.tsx:10-31`; `controls.tsx:59-77`; `tv-screen.tsx:16-41`. Layout needs the manual test |
| FR-14 audit | OK | migration `:237,263,282,347`; no token or hash in any payload (live) |
| NFR-1 access | OK | `anon` can execute only `record_webhook_sale` and `tv_by_link`; every `security definer` function has an empty `search_path`; the `private` ones are granted to nobody (read from the catalog) |
| NFR-2 secrets | OK | `token_hash`, `channel` and `last_refusal_at` give 42501 to an owner (live). Token and hash are not in the source of `/tv` or Settings |
| NFR-3 writes first | OK | migration `:386-402`; `tv.test.sql:500-508` |
| NFR-4 channel | OK | migration `:15,381` |
| NFR-5 exact numbers | OK | migration `:151-169`; `tv.test.sql:113-129,175`; parity test |
| NFR-6, NFR-7 | OK in code | `celebration.tsx:43-57`; `tv-screen.tsx:102`. The rest needs the manual test |
| AC1, AC3, AC4, AC9, AC10, AC11, AC12, AC16, AC17 | OK | Rows above and the suites |
| AC2 | **V1** | The TV does not reach `/tv` when the app is not on `localhost` |
| AC5, AC6, AC7, AC8, AC13, AC14, AC15 | OK in code | The behavior on an open page needs the manual test (spec §5.5) |
| §5.1 pgTAP | OK | `supabase/tests/tv.test.sql` (176), `tenant_isolation.test.sql` (184, with `tv_settings`) |
| §5.2 parity | OK | `tests/db/tv-parity.test.ts`, `tv-parity.sql`; `.github/workflows/ci.yml:47`; fixed cases in `view.test.ts` |
| §5.3 Vitest | OK, except V1 | `tests/server/tv/*.test.ts`. `routes.test.ts` expects the origin of the request, so it does not notice V1 |
| §5.4 Vitest | OK | `tests/lib/celebrations.test.ts`, `tv-requests.test.ts` |

### Findings

#### V1 — FAILURE — Opening the link sends the TV to `localhost` when the app is reached by another address

`src/app/tv/open/[token]/route.ts:8` redirects to `new URL("/tv", request.url)`. In a route handler of `next start` and `next dev`, `request.url` has the address of the server process and not the one that the browser used. Observed:

| Server | Request | `Location` |
| --- | --- | --- |
| `next start` | `Host: 192.168.0.9:3177` | `http://localhost:3177/tv` |
| `next start` | `Host: sales.example`, with `X-Forwarded-Host` and `X-Forwarded-Proto: https` | `https://localhost:3177/tv` |
| server already running on port 3000 | `Host: 192.168.0.9:3000` | `http://localhost:3000/tv` |

The TV is normally another machine, so it would open its own `localhost`, and the cookie was stored for the other host. FR-3 and AC2 fail in any use outside of the server machine, on the local network or self-hosted. Vercel, the planned deploy, may give the public address in `request.url`; this was not tested. The redirect of the proxy (`session.ts:48`) does not have the problem: with the same headers, Next.js makes its address relative.

Needed: a redirect that does not depend on `request.url`, for example a relative `Location: /tv`, or `env().SITE_URL`, which the link already uses. A test with a request origin different from the public one.

#### V2 — PENDING — The File List of the story does not have `CLAUDE.md`

The line of `npm run test:parity` was added during this validation, with the approval of the user as reported by the coordinator, and matches spec §3.8 and §3.9. The File List (story §5, "Changed") needs `CLAUDE.md`.

### Declared divergences

| # | Result |
| --- | --- |
| 1 `CLAUDE.md` | Resolved during the validation; the diff is that single line. Only V2 is left |
| 2 `next.config.ts` | Accepted, technical. Live: the 404 of `/tv/<id>/data` has `no-store` |
| 3 top-level `amounts` in the test | Accepted: §3.1 requires that boolean, and the test checks everything else (`tv.test.sql:349`) |
| 4 defaults of existing organizations | Accepted: they come from the same column defaults that the test of a new organization checks |
| 5 memory of the month | Accepted: it is what D14 asks, once per page and period |
| 6, 7, 10 | Accepted, technical |
| 8 `error.tsx` on the first load of a member | Accepted: §3.5 only avoids it on `/tv` |
| 9 texts | Accepted: "(UTC)" and the day are clarifications |
| 11 `actor_id` when called with a session | Accepted: the entry says more, and the TV itself never sends a session |
| 12 mark below the name under 1024 px | Accepted: normal flow, as in §3.6 |

No unreported change and no unreported failure. No secret in the changed files, and no new dependency.

### Notes (non-blocking)

- **Hook `use-tv-data`:** no lost change found. An announcement during a request makes another one; each join and rejoin asks again (live: SUBSCRIBED came back about 1 s after the socket was dropped); after `disconnect()` there was no reconnection in 12 s. Timers, interval and listener are cleaned up. This comes from reading the hook and testing the Realtime client in Node.js, not from running the hook in a browser.
- **First answer `failed` on `/tv`:** there is no channel yet, so the first retry is only after 60 seconds. It follows the spec.
- **Celebrations of a part that was just turned off:** only lost access empties the queue (`celebration.tsx:26`), as the spec says. If the ranking is turned off while "Ana reached …" is showing or waiting, the name stays until the queue ends, which is longer than the 5 seconds of AC6. Consider removing from the queue the celebrations of a part that is now null.
- **GET on `tv_by_link`:** normal reading works; an attempt fails with 25006 and is not recorded, as R2 accepts.
- **Not verified here:** everything in spec §5.5 that needs a browser: layout, full screen, keyboard, reduced motion, celebrations on the screen, "Reconnecting", and permission changes on an open page.
- The database was reset at the end: 386 + 248 sales, 2 rows in `tv_settings`, no link, empty `audit_log`.

## Round 2 — 2026-12-28

**Verdict:** APPROVED (no open findings)

lint ok · typecheck ok · tests 640/640 in 36 files · test:db 944/944 in 12 files · test:parity 7/7 · build ok · generated types up to date (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run test:parity`, `npm run build`, `supabase gen types | diff`)

Base `67401f1`, uncommitted working tree. The whole diff was read again. "Live" means the production build on port 3177 with the local database, called over HTTP and opened in headless Chrome.

### Conformance (spec → code)

Only the rows that changed since round 1, or that now have more evidence. The other rows of round 1 were checked again and still hold.

| Item | Status | Evidence |
| --- | --- | --- |
| FR-3, AC2 | OK | `src/app/tv/open/[token]/route.ts:9`; `tests/server/tv/routes.test.ts`. Live: the link opened at `http://tv.local:3177` ends at `http://tv.local:3177/tv` with the numbers, and page scripts cannot read the cookie |
| FR-5, AC6 | OK | Live, as a seller: the order in the address is kept, and "Show amounts" shows them. The ranking left the page when its permission was removed, and all numbers left when the second one was. Both in less than 5 seconds. Signing out was not tested in the browser |
| FR-8, AC17 | OK | Live: `/tv?amounts=1` goes to `/tv` and records 1 entry; `/tv/data?amounts=1` right after it adds none and gives no amounts |
| FR-10, AC8 | OK | `src/lib/celebrations.ts:80-86`; `src/app/tv/celebration.tsx:24-47`. Live: two sellers and the company, one after the other, 8 seconds each; none after a reload |
| FR-11, AC5, AC13 | OK | Live: with the server stopped, "Reconnecting" with the numbers still there; it recovered by itself; the numbers left within 5 seconds after the link ended |
| NFR-7 | OK with the 5 sellers of the seed | Live: no scrolling at 1920×1080 and 1280×720, no sideways scrolling at 375 px |
| §5.3, §5.4 | OK | `routes.test.ts` (three origins, valid and malformed tokens); `celebrations.test.ts` (`stillVisible`, 5 cases) |

### Status of previous findings

| Id | Status | Proof |
| --- | --- | --- |
| V1 | FIXED | Live: `307` with `Location: /tv` for `localhost`, `Host: 192.168.0.9:3177`, `Host: sales.example` with forwarded headers, and an `X-Forwarded-Host` of another site, each with a valid and a malformed token. The cookie, `Referrer-Policy` and `Cache-Control` are the same as before. The redirects of `/tv?amounts=1` and to the sign-in page are relative too |
| V2 | FIXED | `CLAUDE.md` is in the File List of the story. The list matches the diff |

### Findings

None.

### Declared divergences

- **Celebrations of a part or seller that left the numbers (`stillVisible`, and the field `key`):** accepted. Spec §3.6 only empties the queue when access is lost, but AC6 asks that a part leaves the screen in up to 5 seconds, and round 1 suggested this. Live: with the ranking turned off during the celebration of a seller, that one and the seller waiting left, and the company was shown for its full 8 seconds. An unrelated change in the middle did not restart the 8 seconds of the one on the screen.
- The others are the ones that round 1 accepted.

No unreported change and no unreported failure. By their dates, the files changed after round 1 are the six in the report. No new dependency.

### Notes (non-blocking)

- **Still for the manual test (spec §5.5):** 8 sellers and the pages with more than 8, full screen, keyboard, reduced motion, signing out in another tab, and Realtime stopped.
- **First answer `failed` on `/tv`:** as in round 1, the next try is only after 60 seconds, because there is no channel yet. It follows the spec.
- The database was reset at the end: 634 sales, 2 rows in `tv_settings`, no link, empty `audit_log`.
