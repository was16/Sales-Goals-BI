# Story — Sales webhook (S3b)

> **Status:** Done (tested by the agent at the user's request, merged by the user, 2026-12-27). Rev. 3. [Spec](spec-s3b-sales-webhook.md) approved in round 2, score 4.6. Story analysis: GO in round 2, 9/10; rev. 3 applies its three LOW findings
> **Branch:** `feat/s3b-sales` (already created by the user)
> **Original request:** "fiz o merge, pode iniciar-demanda S3b na branch nova". Brief, `docs/PROJECT_BRIEF.md` §6: "**S3b — Sales webhook** - Record a sale through `POST /api/webhooks/sales` authenticated by an organization token. - Acceptance: invalid payloads return 422 with a readable error; tokens are stored hashed and can be revoked; duplicate webhook deliveries (same external id) are ignored."
> **Working rule:** the agent applies migrations to the local Supabase only; remote databases are the user's job; no commit without an explicit request.
> **Complexity:** COMPLEX — first public endpoint, first database function open to signed-out callers, and secrets to manage.

---

## 1. Objective

A company that already records sales in a store system should not have to type them again. This story lets that system send each sale to the app as it happens. The owner creates and revokes the tokens that authorize it, and finds everything needed to set it up on one page.

Sales from the webhook follow the same rules as sales recorded by hand (S3a): automatic date, sequential number, no editing.

## 2. Findings

**Request path**
- `src/proxy.ts:9` runs on every path except static files, and `updateSession` sends anyone without a session to the sign-in page (`src/server/supabase/session.ts:35-37`). An external system would get a redirect instead of an answer.
- There is no route under `src/app/api` yet.
- `createClient` acts as the signed-in user, from cookies (`src/server/supabase/server.ts:8-27`). The webhook has no user.

**Database**
- `record_sale` finds the caller through `auth.uid()` (`supabase/migrations/20261227120000_sales_and_permissions.sql:211-213`), so the webhook needs its own function.
- It already has the parts to reuse: `check_amount` (`:127-139`), the organization lock (`:118-121`), the numbering (`:230-233`) and `day_at` (`:60-66`).
- `audit_log.actor_id` is required (`supabase/migrations/20261226120000_goals_and_settings.sql:37`), and `write_audit` fills it with `auth.uid()` (`:110`), which is null for the webhook.
- `anon` cannot run any function or read any table today.
- `private.hash_token` (`supabase/migrations/20261224120000_accounts_and_organizations.sql:82-88`) and `src/server/invitations/token.ts` show how to keep only the hash of a token. Column grants keep that hash unreadable (`:189-191`).
- Members with permission read `memberships`, and the grant covers the whole table (`supabase/migrations/20261224120000_accounts_and_organizations.sql:187`). A seller code in a new column there would reach managers and sellers.
- Owners and managers read `audit_log` through the API (`20261226120000_goals_and_settings.sql:380-382`).
- A trigger on `memberships` already prepares each new seller (`20261227120000_sales_and_permissions.sql:180-183`).

**Server and pages**
- `amountSchema` reads text typed in a form (`src/server/amount.ts:6-19`); JSON sends numbers.
- The invitation form shows a link once, with a copy button (`src/app/org/[orgId]/members/invite-form.tsx:49-72`). A token needs the same.
- The brief gives "manage tokens" to the owner only (`docs/PROJECT_BRIEF.md:60`), while Settings is also open to managers.
- The permission is called "Record own sales" (`src/lib/permissions.ts`), and will now also control the webhook (D5).

**Roles affected:** the owner manages tokens and sees the seller codes. Managers and sellers see the sales that arrive, each within the limits of S3a. A non-member gets the same 404 page as for an organization that does not exist.

## 3. Decisions

| # | Decision | Reason | Source |
| --- | --- | --- | --- |
| D1 | The webhook only records sales. Canceling and returning stay on the page, also for sales that came from the webhook. | The user's choice for S3; can come later. | user, 2026-12-26 |
| D2 | The date of the sale is the moment it arrives. The payload has no date, and one that is sent is refused as an unknown field. | Same rule as by hand (S3a D7). Refusing it avoids the impression that it was used. | user, 2026-12-26 (refusal: technical proposal) |
| D3 | The payload identifies the seller by an external code: random, only an identifier, never a key. | The user's choice. No personal data in the calls. | user, 2026-12-26 |
| D4 | Every seller, current or new, gets a code automatically, and it never changes. | Nothing to do for each new seller. If it leaks, it gives access to nothing. | user, 2026-12-26 |
| D5 | The webhook refuses a sale for a seller without the permission to record sales, with 422. The permissions page says so. | The user's choice. Without the notice, turning the permission off would stop the integration for that seller without anyone knowing why. | user, 2026-12-26 (notice: technical proposal) |
| D6 | The payload has exactly four fields, all required: `external_id` (text, 1 to 100 characters, spaces around it ignored, no control characters or broken Unicode, upper and lower case are different), `seller_code` (text, with the same restrictions), `amount` (a JSON number, with the S2 limits) and `currency`. The external id is unique in each organization. | Without an external id, a repeated delivery cannot be recognized. One format for each field avoids doubts such as `"1,499.90"`. | brief; formats: technical proposal |
| D7 | The same external id with the same seller, amount and currency is ignored: it answers 200 with the original sale. This holds even if that sale was canceled or the seller lost the permission. | Systems repeat a delivery when they get no answer. Repeating it must be harmless. | user, 2026-12-26 (last sentence: technical proposal) |
| D8 | The same external id with another seller or amount is refused with 409, and the recorded sale does not change. | Shows a mistake in the other system instead of hiding it. | user, 2026-12-26 |
| D9 | The currency is required and must be the organization's; otherwise, 422. | Avoids recording 100 dollars as 100 reais, which could not be edited later. | user, 2026-12-26 |
| D10 | Only the owner sees, creates and revokes tokens, and sees the seller codes, on a new Integrations page. | The brief reserves tokens for the owner; Settings is also open to managers. | brief; page: technical proposal |
| D11 | An organization can have several active tokens. Each has a required label, from 2 to 80 characters, which can be repeated. They do not expire; the owner revokes them. | Allows one per system, and replacing one without stopping sales. The brief lists a label and a revocation date, and no expiry. | technical proposal |
| D12 | The full token appears only once, when it is created. The database keeps only its hash, which nobody can read through the API. | Brief: "tokens are stored hashed". | brief |
| D13 | Revoking asks for confirmation, takes effect at once and cannot be undone. A revoked token stays in the list, marked as revoked. | Shows what existed and when it stopped working. | technical proposal |
| D14 | The token goes in the `Authorization: Bearer` header, never in the address. | Addresses end up in server logs. | technical proposal |
| D15 | A missing, unknown or revoked token always gets the same 401 answer, also when the payload is invalid. The only exception is a body above 10 KB (D16). | Gives no hint to someone trying tokens, and does not send a system with a revoked token to fix its fields. | technical proposal |
| D16 | A new sale answers 201, with its number and day. The errors of the endpoint are JSON with a readable message, and 422 names the fields with problems. A body above 10 KB gets 413 without checking whether the token is active; without a token in the right format, the answer is still 401. An unexpected failure gets 500 without internal details, and the delivery can be repeated safely. | Brief: "readable error". | brief; format: technical proposal |
| D17 | The webhook uses one SQL function that checks the token before anything else, and is the only one open to signed-out callers. As the address and key of the database are public, anyone can call it without the app, so it enforces by itself every rule about the token and the data. Only the body limit belongs to the endpoint. No service role key. | Keeps the rule of the project: the app has no key that skips the access rules. | technical proposal |
| D18 | Creating and revoking a token, and each sale from the webhook, write to `audit_log`. A webhook sale has no user as author; the entry has the id of the token instead. Managers can read these entries, with the id and the label, but never the token or its hash. | Same record as the other actions, and shows which system sent each sale. | technical proposal |
| D19 | A sale shows where it came from: a "Webhook" mark in the list, and the external id on its page. | Helps to compare it with the other system. | technical proposal |
| D20 | The Integrations page shows the address, an example call, a warning that a test call records a real sale, the tokens, and the code of each seller, with copy buttons. The README documents the payload and the answers. | The owner can set it up without asking for help. | technical proposal |
| D21 | A delivery with an external id already in use is compared with the recorded sale only if all of its fields are valid. Otherwise it gets 422, as in AC2. The permission of the seller is checked after that comparison (D7). | One clear order of checks. | technical proposal |
| D22 | Examples use an obvious placeholder instead of a token, tests use clearly false ones or create them while running, and the seed has none. The app never writes a token to its logs. | The user wants no keys in Git. | user (no keys in Git); technical proposal |

## 4. Acceptance criteria

- [ ] **AC1** Given an active token, when a system posts a valid sale, then the answer is 201 with the sale's number and day, and the sale appears in the list of the right seller with today's date in the organization's time zone.
- [ ] **AC2** With an active token, an invalid payload gets 422 with JSON that says what is wrong in each field, and records nothing: malformed JSON, missing or unknown fields, invalid external id (empty, too long, or not text), invalid amount (including text and more than two decimals), unknown seller code, a code from another organization, another currency, or a seller without permission to record.
- [ ] **AC3** Without a token, or with an unknown or revoked one, the answer is the same 401 and nothing is recorded, whether the payload is valid or not. The exception is a body above 10 KB, in AC17.
- [ ] **AC4** Repeating a delivery answers 200 with the original number and records nothing, also after the sale is canceled or the seller loses the permission. Two equal deliveries at the same time record one sale.
- [ ] **AC5** The same external id with another amount or seller gets 409, and the recorded sale does not change. Two organizations can use the same external id.
- [ ] **AC6** The endpoint works without a session, and never answers with a redirect. Every other page still sends signed-out visitors to sign in.
- [ ] **AC7** The owner creates a token with a label (D11) and sees it in full once, with a copy button. After leaving the page, it cannot be seen again. The database has only its hash, which no client can read.
- [ ] **AC8** The owner revokes a token after confirming. The next call with it gets 401, the others keep working, and it stays in the list as revoked.
- [ ] **AC9** Managers and sellers have no link to Integrations and get a 404 there. Through the API, they cannot read the lists of tokens or seller codes, or create or revoke tokens. Managers only see what D18 leaves in `audit_log`.
- [ ] **AC10** Every existing seller has a code after the migration, and every new one when they join. Owners and managers have none. Codes are unique, and no client can change them.
- [ ] **AC11** Creating a token, revoking it and each sale from the webhook add one `audit_log` entry in the same transaction. The entry of a sale identifies the token. Ignored and refused deliveries add none, and no entry has a token or its hash.
- [ ] **AC12** A sale from the webhook follows S3a: it gets the next number, locks the currency, counts in the total, and can be canceled and returned by the same people. The list marks it, and its page shows the external id.
- [ ] **AC13** The permissions page says that the permission to record sales also applies to the webhook.
- [ ] **AC14** Signed-out callers can run only the webhook function. Called directly, without the app, it does nothing without an active token, and refuses the same invalid values as the endpoint. The isolation test covers the new tables.
- [ ] **AC15** The Integrations page shows everything in D20, says when there are no sellers yet, and works with the keyboard, on mobile and on desktop. Its example call works after replacing the values.
- [ ] **AC16** Lint, typecheck, Vitest, pgTAP and build are green, with new tests covering AC1 to AC12, AC14 and AC17.
- [ ] **AC17** A body above 10 KB gets 413, even if the token is unknown or revoked, and records nothing. An unexpected failure gets a JSON 500 without internal details. The logs have neither the token nor the payload, and the repository has no real token.

## 5. Tasks

- [x] New migration — tokens, seller codes, source and external id of sales, audit entries without a user, and the functions to create and revoke tokens and to record a webhook sale. Rollback SQL in the spec. Applied locally by the agent, remotely by the user (AC1-AC5, AC7-AC12, AC14)
- [x] `src/app/api/webhooks/sales/` and `src/server/webhooks/` — endpoint, payload validation and answers (AC1-AC6, AC17)
- [x] `src/proxy.ts` — leave the webhook path out (AC6)
- [x] `src/server/integrations/` and `src/app/org/[orgId]/integrations/` — tokens, codes and instructions (AC7-AC9, AC15)
- [x] Navigation, sales list, sale page and permissions page (AC9, AC12, AC13)
- [x] `src/types/database.ts` (generated)
- [x] pgTAP: webhook and tokens; new tables and functions in the isolation test (AC1-AC5, AC7-AC12, AC14)
- [x] Vitest: payload, answers, error messages, logs and access to the page (AC1-AC6, AC9, AC17)
- [x] Documentation — README (features, how to use the webhook, "Business rules on the server", and "Row Level Security" where it says the app always connects as the signed-in user) and `docs/PROJECT_BRIEF.md` (data model)
- [x] Manual test (spec §5)

**File List:**

- New: `supabase/migrations/20261228120000_sales_webhook.sql`, `supabase/tests/webhook.test.sql`
- New: `src/app/api/webhooks/sales/route.ts`, `src/server/webhooks/{schema,service,handler}.ts`
- New: `src/server/integrations/{schema,service,actions}.ts`, `src/app/org/[orgId]/integrations/{page,token-forms}.tsx`
- New: `src/server/token.ts` (replaces `src/server/invitations/token.ts`), `src/components/copy-field.tsx`
- New: `tests/proxy.test.ts`, `tests/server/webhooks/{schema,handler}.test.ts`, `tests/server/integrations/service.test.ts`, `tests/server/token.test.ts` (replaces `tests/server/invitations/token.test.ts`)
- Changed: `src/proxy.ts`, `src/lib/permissions.ts`, `src/server/invitations/service.ts`, `src/server/organizations/service.ts`, `src/server/sales/{service,view}.ts`
- Changed: `src/app/org/[orgId]/{layout,organization-nav}.tsx`, `src/app/org/[orgId]/sales/page.tsx`, `src/app/org/[orgId]/sales/[number]/page.tsx`, `src/app/org/[orgId]/members/invite-form.tsx`, `src/app/org/[orgId]/members/[sellerId]/permissions/permissions-form.tsx`
- Changed: `tests/server/actions.test.ts`, `tests/server/sales/view.test.ts`, `supabase/tests/{tenant_isolation,invitations}.test.sql`; generated: `src/types/database.ts`
- Changed: `README.md`, `docs/PROJECT_BRIEF.md`, and this story

## 6. Out of scope

- Canceling or returning through the webhook, and sending past sales.
- Other webhooks, sending events to other systems, and a general API.
- Signed payloads (HMAC), token expiry, limits by address, and limiting the number of calls (R1).
- A history of refused calls, and the last use of each token.
- Changing a seller code, or using the code of the other system.
- Demo sales from the webhook in the seed.
- The visual review the user wants to do later.

## 6.1 Dependencies and risks

- Depends on S3a, which is merged. S4 reads the same sales.
- **R1** Anyone can call a public address many times. → Tokens have 256 random bits, so guessing is not possible, and large bodies are refused. The database address can also be called directly, where Supabase sets its own limits. A limit of calls belongs to the hosting services, and must be considered before real use.
- **R2** A delivery repeated after midnight, when the first one never arrived, counts on the new day, and maybe in another month. → Consequence of D2, as in S3a R1.
- **R3** A leaked token lets someone record false sales. It reads no list, but the answers confirm guesses: whether an external id or a seller code exists, whether that seller can record, and the currency. → The owner revokes it. `audit_log` tells which token recorded each sale, but no page shows it yet, so finding the false ones needs a database query. After their day, they can only be returned.
- **R4** Turning off the permission of a seller makes real sales be refused (D5). → Notice on the permissions page and a readable error. A refused delivery does not use up its external id: it can be sent again, and gets the date of the day it is accepted.
- **R5** The first webhook sale locks the currency for good, like any sale (S3a D20). A test call with a real token records a real sale. → The Integrations page says so.

## 7. Analysis resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → D15, D17, AC2 and AC3: the token is checked first.
- C2 → D6 has the type and limits of each field; D17 and AC14 cover direct calls; AC2 has the external id.
- C3 → D16 (413, 500 and the scope of "JSON errors"), D21 (repeated deliveries with a second problem) and AC17. The framework answers 405 by itself.
- C4 → R3 rewritten, with the need for a database query.
- C5 → §2, D18 and AC9.
- C6 → D22 and AC17.
- C7 → D11, D20, AC7 and AC15.
- C8 → R4.

**Round 2 (rev. 2 → rev. 3)**

- C9 → D15, D16, AC3 and AC17 state the order: format of the token, size of the body, token, payload.
- C10 → D17 limits the claim to the token and the data; R1 mentions direct calls.
- C11 → D21 covers all fields.
