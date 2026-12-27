# Spec — Sales webhook (S3b)

> **Story:** [story-s3b-sales-webhook.md](story-s3b-sales-webhook.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (approved as rev. 3, score 4.6, 2026-12-26). Approved in round 2; rev. 3 applies its three LOW findings
> **Branch:** `feat/s3b-sales`
> **Complexity:** COMPLEX. 1 migration (2 tables, 2 columns, 3 API functions, 1 trigger), 1 public endpoint, 1 new page, 3 changed pages, no new dependency.

---

## 1. Overview

An external system posts a sale to `/api/webhooks/sales` with an organization token. The route validates the payload and calls one SQL function, which checks the token, applies the rules and records the sale with its audit entry. The owner manages tokens and finds the seller codes on an Integrations page.

### 1.1 Why the database checks the token

The webhook has no user, so RLS has nobody to check. The usual answer is a service role key in the app, which skips every access rule. Here the app has no such key. `record_webhook_sale` is the only function that signed-out callers can run. It receives the token, compares its hash, and only then touches data of that token's organization. Calling it directly, without the route, gives nothing more: it enforces every rule itself.

### 1.2 What is not affected

- **`record_sale` and the other S3a functions:** no change. Their sales get `source = 'manual'` from the column default.
- **Totals, cancellation and returns:** they do not look at the source.
- **Sign-in and the other pages:** `src/proxy.ts` only stops running for `/api/webhooks/`.

## 2. Requirements

### 2.1 Functional

- **FR-1** `POST /api/webhooks/sales` records a sale for the organization of the token. *(D1, D2, D16; AC1, AC12)*
- **FR-2** Invalid payloads get 422 with a message for each field. *(D2, D3, D5, D6, D9, D16; AC2)*
- **FR-3** Missing, unknown and revoked tokens get the same 401. *(D14, D15; AC3)* The token is checked before the payload.
- **FR-4** An identical delivery gets 200 with the original sale; a different one with the same external id gets 409. *(D7, D8; AC4, AC5)*
- **FR-5** The endpoint needs no session and never redirects. *(AC6)*
- **FR-6** The owner creates tokens, each shown once, and revokes them. *(D10-D13; AC7, AC8)*
- **FR-7** Every seller has a random code that never changes. *(D3, D4; AC10)*
- **FR-8** Only the owner opens Integrations and reads tokens and codes. *(D10; AC9)*
- **FR-9** Tokens and webhook sales are logged; the entry of a sale has the token id instead of a user. *(D18; AC11)*
- **FR-10** The list marks webhook sales, and the sale page shows the external id. *(D19; AC12)*
- **FR-11** The permissions page mentions the webhook. *(D5; AC13)*
- **FR-12** The Integrations page and the README explain how to use the webhook. *(D20; AC15)*

### 2.2 Non-functional

- **NFR-1** `anon` can run `record_webhook_sale` and nothing else, and reads no table. *(D17; AC14)* The function refuses the same invalid values as the route.
- **NFR-2** Tokens never appear in the database, `audit_log`, logs or Git. *(D12, D14, D22; AC7, AC11, AC17)*
- **NFR-3** Equal deliveries at the same time record one sale; revoking a token and using it at the same time have a clear order. *(AC4, AC8)*
- **NFR-4** The body is limited to 10 KB, and unexpected errors reveal nothing. *(D16; AC17)*
- **NFR-5** The new page works with the keyboard and at 375 px and 1280 px. *(AC15)*

### 2.3 Constraints

- **CON-1** No service role key, no new dependency.
- **CON-2** Schema changes only in a new migration; types generated with `npm run db:types`.
- **CON-3** Input validated with Zod; examples use obviously false tokens.

### 2.4 Extensions to the story

- The external id and the seller code cannot have control characters or broken Unicode. Postgres cannot read some of them, and would fail before checking the token. *(story D6)*

## 3. Technical approach

### 3.1 Migration `supabase/migrations/20261228120000_sales_webhook.sql`

**Tables and columns**

```sql
-- Used by the column and by record_webhook_sale. Null for null.
create function private.is_external_id(value text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select char_length(value) between 1 and 100
    and value !~ '^[\s\ufeff]|[\s\ufeff]$'
    and value !~ '[[:cntrl:]]';
$$;

create type public.sale_source as enum ('manual', 'webhook');

alter table public.sales
  add column source public.sale_source not null default 'manual',
  -- The id of the sale in the system that sent it.
  add column external_id text check (private.is_external_id(external_id)),
  add constraint sales_external_id_only_from_webhook
    check ((source = 'webhook') = (external_id is not null)),
  add unique (organization_id, external_id);

create table public.webhook_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  label text not null check (label = btrim(label) and char_length(label) between 2 and 80),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index webhook_tokens_organization_id_idx on public.webhook_tokens (organization_id);

-- In its own table because every member with permission can read memberships.
create table public.seller_codes (
  -- No foreign key of its own to organizations, for the same reason as seller_permissions.
  organization_id uuid not null,
  seller_id uuid not null,
  code text not null,
  primary key (organization_id, seller_id),
  unique (organization_id, code),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id) on delete cascade
);

-- A webhook has no user: its entries identify the token instead.
alter table public.audit_log
  alter column actor_id drop not null,
  add constraint audit_log_has_an_author check (actor_id is not null or payload ? 'token_id');
```

**Seller codes.** `private.new_seller_code()` returns `sel_` and the first 12 hexadecimal digits of a random uuid (48 random bits), such as `sel_4f9a1c07be32`. A `security definer` trigger, `create_seller_code`, inserts one after each new seller membership, and the migration inserts one for each existing seller. A repeated code inside one organization is practically impossible, and the unique key would refuse it.

**API functions.** All are `security definer` with an empty `search_path`.

| Function | Granted to | Behavior |
| --- | --- | --- |
| `create_webhook_token(organization_id uuid, label text, token_hash text) → void` | `authenticated` | Owner only (`42501`). Locks the organization, inserts, logs `token.created` |
| `revoke_webhook_token(organization_id uuid, token_id uuid) → void` | `authenticated` | Owner only (`42501`). Locks the organization. Unknown token, or one of another organization: `SG014`. Already revoked: returns without logging. Sets `revoked_at`, logs `token.revoked` |
| `record_webhook_sale(token text, external_id text default null, seller_code text default null, amount numeric default null, currency text default null) → table (number int, sold_on date, created boolean)` | `anon` | Below |

The owner check is a new helper, `private.lock_organization_as_owner(org_id)`, which works like `lock_organization` with the `owner` role.

`record_webhook_sale`, in this order:

1. Finds the organization of an active token with `private.hash_token(token)`. Not found: `SG014`.
2. Locks the organization `for no key update`, and checks again that the token is active, because it may have been revoked while waiting. Otherwise: `SG014`.
3. `private.is_external_id(external_id)` is not true, which includes null: `SG019`. `currency` different from the organization's, or null: `SG015`.
4. Finds the seller by `seller_code` in that organization. Not found: `SG016`.
5. `private.check_amount(amount)`: `SG005`.
6. Finds a sale of the organization with that `external_id`. Same seller and amount: returns its `number` and `sold_on` with `created = false`. Otherwise: `SG017`.
7. The seller does not have `record_sales`: `SG018`. It comes after step 6, so that repeating an old delivery stays harmless (D7).
8. Adds 1 to `sale_count`, inserts the sale with `source = 'webhook'` and today's `sold_on`, logs `sale.recorded`, and returns it with `created = true`.

| Code | Meaning |
| --- | --- |
| SG014 | Unknown or revoked token |
| SG015 | The currency is not the organization's |
| SG016 | Unknown seller code |
| SG017 | The external id belongs to a different sale |
| SG018 | The seller has no permission to record sales |
| SG019 | Invalid external id |

**Audit payloads**

| Action | Entity and id | Payload |
| --- | --- | --- |
| `token.created`, `token.revoked` | `webhook_token`, token id | `label` |
| `sale.recorded` (webhook) | `sale`, sale id | the S3a fields, plus `external_id` and `token_id` |

**Policies and grants**

```sql
revoke all on public.webhook_tokens, public.seller_codes from public, anon, authenticated;
-- Every column except token_hash.
grant select (id, organization_id, label, created_at, revoked_at)
  on public.webhook_tokens to authenticated;
grant select on public.seller_codes to authenticated;

alter table public.webhook_tokens enable row level security;
alter table public.seller_codes enable row level security;

create policy "Owners read webhook tokens"
  on public.webhook_tokens for select to authenticated
  using (private.has_role(organization_id, 'owner'));
create policy "Owners read seller codes"
  on public.seller_codes for select to authenticated
  using (private.has_role(organization_id, 'owner'));
```

`execute` on the three functions is revoked from `public`, `anon` and `authenticated`, and then granted as in the table above. `execute` on `is_external_id`, `new_seller_code`, `create_seller_code` and `lock_organization_as_owner` is revoked from the same three roles and granted to nobody, as in earlier migrations. Exception messages are fixed texts, never with arguments, because Postgres logs them.

### 3.2 Data access

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `webhook_tokens` | owner, without `token_hash` | `create_webhook_token` | `revoke_webhook_token` | never |
| `seller_codes` | owner | trigger | never | never |
| `sales` | unchanged | also `record_webhook_sale` | unchanged | never |
| `audit_log` | unchanged | unchanged | never | never |

**Rollback SQL** (kept here only; loses tokens and codes, and turns webhook sales into manual ones):

```sql
drop function public.record_webhook_sale(text, text, text, numeric, text),
  public.create_webhook_token(uuid, text, text), public.revoke_webhook_token(uuid, uuid);
drop trigger create_seller_code on public.memberships;
drop function private.create_seller_code(), private.new_seller_code(),
  private.lock_organization_as_owner(uuid);
drop table public.webhook_tokens, public.seller_codes;
alter table public.sales
  drop constraint sales_external_id_only_from_webhook, drop column external_id, drop column source;
drop type public.sale_source;
drop function private.is_external_id(text);
-- Entries without a user cannot exist in the previous version.
delete from public.audit_log where actor_id is null;
alter table public.audit_log
  drop constraint audit_log_has_an_author, alter column actor_id set not null;
```

### 3.3 The endpoint

**Request**

```http
POST /api/webhooks/sales
Authorization: Bearer <token>
Content-Type: application/json

{ "external_id": "ORDER-1042", "seller_code": "sel_4f9a1c07be32", "amount": 1499.90, "currency": "BRL" }
```

**Answers**

| Status | When | Body |
| --- | --- | --- |
| 201 | Recorded | `{ "number": 1042, "day": "2026-12-28", "duplicate": false }` |
| 200 | Identical delivery | the original sale, with `"duplicate": true` |
| 401 | SG014, or no `Bearer` token in the right format | `{ "error": "Invalid or revoked token." }`, with `WWW-Authenticate: Bearer` |
| 409 | SG017 | `{ "error": "This external_id was already used for a different sale." }` |
| 413 | Body above 10 KB, whatever the token | `{ "error": "The body is larger than 10 KB." }` |
| 422 | Invalid payload, SG005, SG015, SG016, SG018, SG019 | `{ "error": "Invalid payload.", "fields": { "amount": ["…"] } }`; without `fields` when the JSON is malformed or is not an object |
| 500 | Anything else | `{ "error": "Something went wrong. Please try again." }` |

- **`src/app/api/webhooks/sales/route.ts`** only exports `POST`, which calls the handler. Next.js answers 405 to other methods.
- **`src/server/webhooks/schema.ts`**: `webhookSaleSchema`, a strict object, so an unknown field, such as a date, is an error under its own name. *(FR-2)*
  - `external_id` and `seller_code`: text, trimmed, 1 to 100 characters counted with `[...value].length`, as Postgres does, without `/[\p{Cc}\p{Cs}]/u` (control characters and lone surrogates). Postgres refuses some of those while reading the arguments, before the function can check the token, and writes the arguments to its log.
  - `amount`: a JSON number, converted to text and passed through `amountSchema`, which refuses more than two decimals. The check sees the number after `JSON.parse`, so `1e2` is accepted as 100, and `1.999999999999999999` arrives as 2. Text such as `"1499.90"` is refused. Every problem with the amount has the same message, in the table below.
  - `currency`: one of `CURRENCIES`.
- **Errors in `fields`:** problems found by Zod go under the name of their field. Zod reports unknown fields without a path, with their names in `keys`, so each of those names becomes a field with "Unknown field." The other messages:

| Field | Code | Message |
| --- | --- | --- |
| `external_id` | SG019, or Zod | Send a text from 1 to 100 characters, without control characters. |
| `seller_code` | Zod | Send the code of the seller, from the Integrations page. |
| `seller_code` | SG016 | No seller of this organization has this code. |
| `seller_code` | SG018 | This seller does not have permission to record sales. |
| `amount` | SG005, or Zod | Send a number like 1499.90, greater than zero, with up to two decimals, up to 9999999999.99. |
| `currency` | Zod | Send USD, BRL or EUR. |
| `currency` | SG015 | This is not the currency of the organization. |

- **`src/server/webhooks/service.ts`**: `recordWebhookSale(token, sale | null)`, with null for an invalid payload, creates a client with the publishable key and no session or cookies (`createClient` from `@supabase/supabase-js`, already a dependency, with `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`; without these, every call would leave a timer running in the server), calls the function, and turns its codes into an answer.
- **`src/server/webhooks/handler.ts`**: `handleSaleWebhook(request) → Response`. The header must be the word `Bearer`, in any case, and `sgb_` followed by 43 characters from `A-Z`, `a-z`, `0-9`, `_` and `-`. Order: format of the header (401), size (413), token (401), JSON and payload (422), and then the rules of the function. The body is read in parts and dropped as soon as it passes 10 KB, whatever `Content-Length` says. It is decoded with `new TextDecoder("utf-8", { fatal: true })`, so that text in another encoding counts as malformed JSON instead of silently changing an id. Unexpected errors are logged without the header and the body, and answer 500. *(NFR-2, NFR-4)*
- When the payload is invalid, the service still calls the function, with only the token. The function checks the token first, so a bad one gives SG014 and the answer is 401. With an active token, it always stops at SG019, because the external id is missing, and the answer is 422 with the errors found by Zod. This keeps one public function and one call for each delivery. *(FR-2, FR-3)*
- **`src/proxy.ts`**: the matcher becomes `"/((?!_next/static|_next/image|favicon.ico|api/webhooks/).*)"`. *(FR-5)*

### 3.4 Tokens and codes

- **`src/server/token.ts`**: `createToken()` and `hashToken()`, moved from `src/server/invitations/token.ts`, which is removed. Webhook tokens are `sgb_` plus `createToken()`; the prefix makes a leaked one easy to recognize. A comment says that `hashToken` must match `private.hash_token`, because the one in the S1 migration names the old function, and applied migrations do not change. *(FR-6)*
- **`src/server/organizations/service.ts`**: `requireOwner(organizationId)`, like `requireManager`, with a 404 for managers and sellers. The one in the invitations service does not change. *(FR-8)*
- **`src/server/integrations/schema.ts`**: `createTokenSchema` (`organizationId`, `label` trimmed, 2 to 80 characters) and `revokeTokenSchema` (`organizationId`, `tokenId`).
- **`src/server/integrations/service.ts`**, always with `requireOwner` first:
  - `getIntegrations(organizationId)`: the tokens, active ones first and then the newest; the sellers with their code and whether they have `record_sales`; and the address, from `SITE_URL`.
  - `createWebhookToken` creates the token and sends only its hash to the database. It returns the token to the page once.
  - `revokeWebhookToken` turns SG014 into "This token was not found."
- **`src/server/integrations/actions.ts`**: `createTokenAction` and `revokeTokenAction`, which revalidate the page.

### 3.5 Pages

- **`/org/[orgId]/integrations`** *(FR-6, FR-8, FR-12)*:
  1. "Sales webhook": the address with a copy button, an example call with `curl`, and the notice that a test call records a real sale and locks the currency. The example has `YOUR_TOKEN`, the code of the first seller (or `SELLER_CODE`) and the organization's currency.
  2. "Tokens": a form with the label, the new token shown once with a copy button ("Copy it now: it will not be shown again."), and the list with label, day created and "Revoke", or a "Revoked" badge with the day. "Revoke" asks with the browser's `confirm`, like canceling a sale. Days are in UTC and say so, because they are not business dates.
  3. "Seller codes": name, code with a copy button, and "Cannot record sales" for sellers without the permission, with a link to their permissions. Without sellers: "No sellers have joined yet."
- **`src/components/copy-field.tsx`**: the read-only field and copy button of `invite-form.tsx`, moved to a component. The invitation form looks the same.
- **`organization-nav.tsx`** and **`layout.tsx`**: an "Integrations" link for the owner, after Settings.
- **Sales list and sale page** *(FR-10)*: a "Webhook" badge next to the number; on the sale page, also "External id".
- **Permissions page** *(FR-11)*: under "Record own sales": "Also applies to sales sent by the webhook. Without it, they are refused."

### 3.6 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20261228120000_sales_webhook.sql` | new | FR-1 to FR-4, FR-6 to FR-9 |
| `src/app/api/webhooks/sales/route.ts`, `src/server/webhooks/{schema,service,handler}.ts` | new | FR-1 to FR-5 |
| `src/proxy.ts` | changed | FR-5 |
| `src/server/token.ts`; `src/server/invitations/{token,service}.ts` | new; removed, changed | FR-6 |
| `src/server/integrations/{schema,service,actions}.ts` | new | FR-6, FR-8 |
| `src/server/organizations/service.ts` | changed | FR-8 |
| `src/app/org/[orgId]/integrations/page.tsx` and its forms | new | FR-6, FR-8, FR-12 |
| `src/components/copy-field.tsx`; `src/app/org/[orgId]/members/invite-form.tsx` | new; changed | FR-6 |
| `src/app/org/[orgId]/{layout,organization-nav}.tsx` | changed | FR-8 |
| `src/server/sales/{service,view}.ts`, `src/app/org/[orgId]/sales/page.tsx`, `src/app/org/[orgId]/sales/[number]/page.tsx` | changed | FR-10 |
| `src/lib/permissions.ts`, `src/app/org/[orgId]/members/[sellerId]/permissions/permissions-form.tsx` | changed | FR-11 |
| `src/types/database.ts` | changed (generated) | CON-2 |
| `supabase/tests/webhook.test.sql`; `supabase/tests/{tenant_isolation,invitations}.test.sql` (the second one only in the comment that names the moved test) | new; changed | §5 |
| `tests/` (files in §5.3) | new and changed | §5 |
| `README.md`, `docs/PROJECT_BRIEF.md` | changed | FR-12 |

README changes: the feature; a "Sales webhook" section with the request and the answers of §3.3; "Row Level Security instead of filtering in the app", which must say that the webhook is the one case without a signed-in user, and how the token takes that place; and the list of SQL functions. Brief changes: `sales`, `webhook_tokens`, `seller_codes` and `audit_log` in the data model.

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1 | 5.1, 5.3, 5.4 |
| AC2 | FR-2 | 5.1, 5.3, 5.4 |
| AC3 | FR-3 | 5.1, 5.3, 5.4 |
| AC4 | FR-4, NFR-3 | 5.1, 5.3, 5.4 |
| AC5 | FR-4 | 5.1, 5.3 |
| AC6 | FR-5 | 5.3, 5.4 |
| AC7 | FR-6, NFR-2 | 5.1, 5.3, 5.5 |
| AC8 | FR-6, NFR-3 | 5.1, 5.4, 5.5 |
| AC9 | FR-8 | 5.1, 5.3, 5.5 |
| AC10 | FR-7 | 5.1, 5.4 |
| AC11 | FR-9, NFR-2 | 5.1 |
| AC12 | FR-1, FR-10 | 5.1, 5.3, 5.5 |
| AC13 | FR-11 | 5.5 |
| AC14 | NFR-1 | 5.2 |
| AC15 | FR-12, NFR-5 | 5.5 |
| AC16 | all | 5.4 |
| AC17 | NFR-2, NFR-4 | 5.3, 5.4 |

## 5. Test plan

### 5.1 `supabase/tests/webhook.test.sql`

- A valid call → `created`, next number, today's local day, right seller, `webhook` and external id. *(FR-1)*
- Unknown, revoked and null token → SG014. *(FR-3)*
- Only the token, with an active one → SG019; with a revoked one and invalid values → SG014. *(FR-3)*
- Other currency or null → SG015. Unknown code, null, or the code of another organization → SG016. Invalid amounts → SG005. External id null, empty, too long, with a space, tab or line break at either end, or with a control character → SG019. After each one, no new sale, no new entry and the same `sale_count`. *(FR-2)*
- Identical delivery → same number and day, `created = false`, no new entry; also after canceling the sale, and after removing the permission. *(FR-4)*
- Other amount, or other seller → SG017, and the sale does not change. The same external id in another organization → allowed. *(FR-4)*
- Seller without `record_sales` → SG018. *(FR-2)*
- A webhook sale alone locks the currency (SG006), counts in `sales_total`, and can be canceled by a manager. *(FR-1)*
- The owner creates and revokes tokens, with one entry each. Revoking again → no error and no entry. Token of B → SG014. *(FR-6, FR-9)*
- A manager and a seller → 42501 in both functions, and no rows in both tables. The owner cannot select `token_hash`. *(FR-8)*
- The entry of a sale has no user, and has `token_id`. No entry contains the token or its hash. An entry without user and without `token_id` is refused. *(FR-9, NFR-2)*
- A new seller, also through `accept_invitation`, gets one code; an owner and a manager get none. *(FR-7)*

### 5.2 `supabase/tests/tenant_isolation.test.sql`

- Both tables: a member of A sees only A, an outsider sees nothing, `anon` is refused, and there are no direct writes. *(NFR-1)*
- `anon` can execute exactly one function of the `public` schema: `record_webhook_sale`, and none of `private`. `authenticated` cannot execute it, nor the new private functions. *(NFR-1)*
- Both token functions refuse organization B and an unknown id with the same error.

### 5.3 Vitest

- `tests/server/webhooks/schema.test.ts`: valid payload; each field missing, of the wrong type and out of limits; amounts `0`, `-1`, `1.999`, `1e21` and `"10"`; `\u0000`, a line break inside the text and a lone surrogate in both text fields; 100 emoji accepted and 101 refused in `external_id`; an extra field `date`, reported under its name; the message of each field. *(FR-2)*
- `tests/server/webhooks/handler.test.ts`, with the Supabase client mocked: each row of the answers table of §3.3; missing and malformed header; malformed JSON, `null` and a list; an invalid payload with a revoked token → 401; `\u0000` in the external id, which sends only the token to the database; a body that is not UTF-8 → 422; the client options that avoid the timer. Tokens of the right length are built while the tests run, for example with `"x".repeat(43)`; a body above 10 KB with a false `Content-Length`; an unexpected error answers 500 and logs neither the token nor the body. *(FR-1 to FR-4, NFR-2, NFR-4)*
- `tests/server/integrations/service.test.ts`: only the owner gets in; what goes to the database is the hash of the returned token, and never the token. *(FR-6, FR-8)*
- `tests/proxy.test.ts`: the matcher leaves out `/api/webhooks/sales`, and keeps `/`, `/sign-in`, `/org/…`, `/api/other` and `/api/webhooks-other`. It uses `unstable_doesMiddlewareMatch` of Next.js, or the exported matcher as a regular expression if that helper gets in the way. *(FR-5)*
- `tests/server/actions.test.ts`: `createTokenAction` and `revokeTokenAction` refuse invalid input before their service. *(FR-6)*
- `tests/server/token.test.ts`: the tests of the invitation token, moved.
- `tests/server/sales/view.test.ts`: source and external id. *(FR-10)*

### 5.4 Commands and real calls

- Before the first reset, `npx supabase migration up` on the local database with the S3a seed: every existing seller gets one code, and owners and managers none. *(FR-7)*
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase db reset`, `npm run test:db`.
- With the app running and without cookies, real calls with `curl` and a token created on the page: 201, 200, 409, 422 (field, malformed JSON, `\u0000` in the external id), 401 (without token, unknown, revoked, and revoked with an invalid payload), 413 and 405. None answers with a redirect. `/org/…` without a session still redirects. *(FR-1 to FR-5)*
- The queries of the Integrations and Sales pages against the real local API, as in S3a, because the new table is linked to `memberships`.
- Concurrency, with two `psql` sessions: two equal deliveries → one sale, and the second answers `created = false`; revoking while a delivery waits → SG014.
- `git grep --untracked -E "sgb_[A-Za-z0-9_-]{43}"` finds nothing: tests build false tokens while running. The server log of the real calls has no token and no payload.

### 5.5 Manual

At 1280 px and at 375 px, once with the keyboard only:

1. `owner@aurora.example` opens Integrations, creates the token "Store system" and copies it. After reloading, the token is gone and the label stays.
2. They run the example with the token and a new external id. The sale appears in Sales with the "Webhook" badge, and its page shows the external id.
3. They run the same command again. The answer has the same number, and there is no new sale. With another amount, the answer is 409.
4. They revoke the token and confirm. The command now answers 401.
5. In the permissions of `seller2`, they read the notice and turn off "Record own sales". Integrations shows "Cannot record sales" for that seller, and a call with that code answers 422.
6. `manager@aurora.example` and `seller1@aurora.example` have no Integrations link, and the address is a 404.
7. The manager cancels the webhook sale on its day. Running the first command again, with another token, answers 200 and does not record it again.

## 6. Risks and points of attention

- **The first function open to `anon`:** anyone with the public address of the database can call it. It must check everything itself, and the isolation test must fail if another function opens.
- **Direct calls with broken text:** someone who calls the database without the app and sends `\u0000` makes Postgres log part of their own token. The endpoint never does this.
- **Number of calls:** no limit in this story (story R1). An invalid token costs one search by a unique index.
- **`audit_log.actor_id` can now be null:** code that reads it must handle that. No page reads it today.
- **A retry after midnight** counts on the new day if the first delivery never arrived (story R2).
- **Remote databases:** the user applies the migration. It creates codes for existing sellers and changes no sale.

## 7. Out of scope

Same as story §6.

## 8. Critique resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → §3.3 refuses control characters and lone surrogates; §2.4 records it; tests in §5.3 and §5.4.
- C2 → §5.3: `tests/proxy.test.ts`.
- C3 → §3.3: client options, tested in §5.3.
- C4 → §3.3: table of fields and messages.
- C5 → §3.3 defines the format of the header; §5.3 says how tests build tokens.
- C6 → §3.1 revokes the private functions; §5.2 checks them.
- C7 → §3.1: `private.is_external_id`; §3.3: strict decoding.
- C8 → §3.4, §3.6 and §5.3.

**Round 2 (rev. 2 → rev. 3)**

- C9 → §5.4 also searches files that are not in Git yet.
- C10 → §3.1 and §3.3 count and trim in the same way.
- C11 → §3.3 describes what `JSON.parse` does first; story D6 mentions broken Unicode.
