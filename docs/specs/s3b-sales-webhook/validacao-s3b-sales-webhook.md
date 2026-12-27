# Validation — Sales webhook (S3b)

## Round 1 — 2026-12-26

**Verdict:** APPROVED
lint ok · typecheck ok · tests 336/336 (23 files) · test:db 532/532 (8 files) · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run build`, all with exit code 0)

Compared with base `d93e247`, including untracked and removed files. Generated types match the local database. "Migration" below is `supabase/migrations/20261228120000_sales_webhook.sql`. "Real calls" ran against a production build, "direct calls" against the local REST API without the app.

### Conformance (spec → code)

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 record a sale (AC1, AC12) | OK | migration:171-282; `src/app/api/webhooks/sales/route.ts:3`; `src/server/webhooks/handler.ts:10`; `webhook.test.sql`, "The first sale alone locks the currency"; real calls. A return of a webhook sale was checked in a transaction that was rolled back |
| FR-2 invalid payloads (AC2) | OK | `src/server/webhooks/schema.ts:16-50`; `service.ts:19-47`; `schema.test.ts:32-82`; `webhook.test.sql`, "Invalid values"; real calls |
| FR-3 same 401, token first (AC3) | OK | `handler.ts:12-20`, `:48-59`; migration, first two checks of `record_webhook_sale`; `handler.test.ts:104-141`, `:167-173`; real calls |
| FR-4 repeated and conflicting deliveries (AC4, AC5) | OK | migration, search by `external_id` before the permission check; `webhook.test.sql`, "Repeated and conflicting deliveries"; real calls |
| FR-5 no session, no redirect (AC6) | OK | `src/proxy.ts:10`; `tests/proxy.test.ts:19-32`; real calls; `/org/…` without a session answers 307 to `/sign-in` |
| FR-6 create and revoke tokens (AC7, AC8) | OK | migration:117-165; `src/server/integrations/service.ts:54-84`; `actions.ts:11-32`; `token-forms.tsx`; `src/server/token.ts`; browser |
| FR-7 seller codes (AC10) | OK | migration, `new_seller_code`, `create_seller_code` and the insert for existing sellers; `webhook.test.sql`, "Seller codes"; upgrade checked, see below |
| FR-8 owner only (AC9) | OK | `src/server/organizations/service.ts:60`; `integrations/service.ts:14`, `:58`, `:75`; migration:285-319; `integrations/service.test.ts:69-85`; browser and API as manager and seller |
| FR-9 audit entries (AC11) | OK | migration:51-53, :130, :161, :269; `webhook.test.sql`, "Managing tokens" and "Constraints and the audit log" |
| FR-10 origin of a sale (AC12) | OK | `src/server/sales/view.ts:42-44`; `sales/page.tsx:109-114`; `sales/[number]/page.tsx:30`, `:39`; `view.test.ts:44-51`; browser |
| FR-11 permissions page (AC13) | OK | `src/lib/permissions.ts:9-13`; `permissions-form.tsx:58-81`; browser |
| FR-12 Integrations page and README (AC15) | OK | `integrations/page.tsx`; README, "Sales webhook"; the example ran in Bash after replacing the token |
| NFR-1 `anon` (AC14) | OK | migration:285-306; `tenant_isolation.test.sql`, last three checks; direct calls, see below |
| NFR-2 no token stored or logged (AC7, AC11, AC17) | OK | `integrations/service.ts:65`; `handler.ts:96-99`; server log, `audit_log` and repository searched |
| NFR-3 concurrency (AC4, AC8) | OK | two `psql` sessions, and 20 equal real calls at once: one 201 and 19 times 200, with the same number |
| NFR-4 10 KB, 500 without details (AC17) | OK | `handler.ts:62-77`; 10,240 bytes accepted, 10,241 refused; a forced database failure gave the fixed 500, and the same delivery worked afterwards |
| NFR-5 keyboard, 375 px and 1280 px (AC15) | OK | browser, spec §5.5 at both widths, with the keyboard only at 375 px |
| CON-1, CON-2, CON-3 | OK | no change to `package.json`; one new migration; Zod in `webhooks/schema.ts` and `integrations/schema.ts` |
| Tests of §5.1 and §5.2 | OK | `webhook.test.sql` (123), `tenant_isolation.test.sql` (124); every listed scenario exists |
| Tests of §5.3 | OK | the seven listed files; every listed scenario exists |
| Commands and calls of §5.4 (AC16) | OK | repeated here, except `migration up`, replaced by the check below |
| Manual test of §5.5 | User's | the seven steps passed in an automated browser; the user's own test is still open in the story |

### Attempts to break the public function

- **What `anon` can use:** in `public` and `private`, exactly one function, `record_webhook_sale`, and no table. The REST API only exposes `public` and `graphql_public`. The other functions that `anon` can run belong to Supabase schemas that this project does not change.
- **No token:** a null, empty, unknown or revoked token, one of another type, and the stored hash used as a token all get SG014. Without the argument, the API finds no function. Nothing was recorded.
- **Another organization:** the token of B with the code of a seller of A gets SG016, or SG015 with the currency of A. The owner of B cannot revoke a token of A (SG014 under B, 42501 under A) and reads none of its codes.
- **Extra arguments** such as `organization_id` or `sold_on` are refused. GET fails, because the function writes. Signed-in users get 42501.
- **Token hash:** the owner cannot select it, filter by it or sort by it.

### Rollback SQL

In one transaction, rolled back at the end: a webhook sale was recorded, the SQL of spec §3.2 ran without errors, and the migration was applied again. The schema (columns, functions, constraints, triggers, policies, indexes and grants) was then identical to the one before. The 8 sellers got 8 different codes, and all 635 sales became manual. Only the audit entry without a user was deleted, as the spec says. The rolled-back schema was not compared with a real S3a database.

### Findings

None.

### Notes (non-blocking)

- **Declared divergences:** all eight are as reported, and accepted. (1), (2), (3) and (5) fill in what the spec left open, and the title matches the other pages. (4) is how the badge fits at 375 px. (6) follows NFR-2. (7) is harmless. (8) only adds tests.
- **Direct calls convert types:** the REST API turns a number or a list into text, and text such as `"12.340"` into a number, before the function runs. So a direct call with an active token can record the external id `5.5` sent as a number, which the endpoint refuses. The function cannot see the original type, and the resulting value follows every rule.
- **Wrong type for `amount` in a direct call:** Postgres refuses it (22P02) before the token is checked. The answer is the same for an active and a revoked token, so it reveals nothing.
- **Token in the address of a direct call:** the local gateway logs the address, so a token sent that way to the database API ends up in that log. The endpoint only reads the header.
- **Similar external ids:** the same accented letter encoded in two ways counts as two ids, and so does an id with an invisible character such as U+180E at the end. This follows the spec, which only excludes spaces and control characters.
- **Other paths under `/api/webhooks/`** answer a 404 HTML page, because the proxy does not run there. No such endpoint exists.
- **Labels:** the owner can create a label with a line break by calling the database directly. It only affects their own list.
- **Not verified:** `next dev`, screen readers, browsers other than Chrome, and any remote database.
- **Outside this story, as instructed:** `docs/specs/README.md` and the status line of the story.
