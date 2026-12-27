# Spec critique — Sales webhook (S3b)

## Round 1 — 2026-12-26 — spec rev. 1

**Verdict:** NEEDS_REVISION (weighted average 4.0) · **Conformance with the story:** CONFORMANT

The design holds: the token is checked first, the locks close the race with revocation, and the grants keep `anon` to one function. No finding is HIGH. Three MEDIUM findings block approval. Some valid JSON texts make the database fail before it checks the token, and part of the token then reaches the database log (C1). AC6 has no automated test, although AC16 asks for one (C2). The client described in §3.3 leaves a timer running after every call (C3). All are small corrections.

Method: the SQL of the spec was checked by reading it. The local database only received read-only queries (grants, settings and `json_to_record`). Zod, supabase-js and the Next.js matcher were run as installed, outside the repository.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every decision is covered and none is invented; C1 breaks AC2 and AC3 for some texts |
| Completeness | 25% | 4 | All sections present; an automated test (C2) and some details (C4, C5, C8) are missing |
| Consistency | 20% | 4 | Sections and codes agree; the token format and the test tokens do not (C5) |
| Feasibility | 15% | 4 | Works as designed, except for C1 and C3 |
| Alignment | 15% | 4 | Follows S1 to S3a; the private functions need an explicit revoke (C6) |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, D16, AC1 | FR-1 | 5.1, 5.3, 5.4 | OK |
| D2, D3, D5, D6, D9, D16, AC2 | FR-2 | 5.1, 5.3, 5.4 | Gaps: C1, C4 |
| D14, D15, AC3 | FR-3 | 5.1, 5.3, 5.4 | Gaps: C1, C5 |
| D7, D21, AC4 | FR-4, NFR-3 | 5.1, 5.3, 5.4 | OK |
| D8, AC5 | FR-4 | 5.1, 5.3 | OK |
| AC6 | FR-5 | 5.4 | Only by hand: C2 |
| D11, D12, AC7 | FR-6, NFR-2 | 5.1, 5.3, 5.5 | OK |
| D13, AC8 | FR-6, NFR-3 | 5.1, 5.4, 5.5 | OK |
| D10, AC9 | FR-8 | 5.1, 5.3, 5.5 | OK |
| D3, D4, AC10 | FR-7 | 5.1, 5.4 | OK |
| D18, AC11 | FR-9, NFR-2 | 5.1 | OK |
| D19, AC12 | FR-1, FR-10 | 5.1, 5.3, 5.5 | OK |
| D5, AC13 | FR-11 | 5.5 | OK |
| D17, AC14 | NFR-1 | 5.2 | OK, see C6 and C7 |
| D20, AC15 | FR-12, NFR-5 | 5.5 | OK |
| AC16 | all | 5.4 | Gap: C2 |
| D16, D22, AC17 | NFR-2, NFR-4 | 5.3, 5.4 | Gap: C1 |

No phantom requirement was found. AC numbers match the story.

### Check against the code

- **Existing rows:** the new columns and constraints accept them: `source` gets `manual` and `external_id` stays null, which satisfies both checks. An enum created in the same transaction can be used as a default.
- **Locks:** the lock is the one of `private.lock_organization_for` (`20261227120000_sales_and_permissions.sql:118-121`). Each statement after it sees what the previous transaction committed, so the second token check and the search for a duplicate are safe. An unknown token takes no lock.
- **Nulls:** a null token finds no row. The spec covers null currency, code and external id, and `check_amount` refuses a null amount (`:134`).
- **Audit:** `write_audit` uses `auth.uid()` (`20261226120000_goals_and_settings.sql:110`), which is null for `anon`, so the new constraint requires `token_id`.
- **Seller codes:** the first 12 digits of a version 4 uuid are all random; the version digit is the 13th. The trigger runs after the membership exists, as `grant_default_permissions` does (`:180-183`).
- **Rollback order:** correct. Dropping `external_id` also drops its unique key. The entries without a user are deleted before `set not null`.
- **Default privileges:** in the local database, new functions and tables in `public` are open to `anon`, `authenticated` and `service_role`. The revokes in §3.1 are therefore needed, and they are there. Today `anon` can execute no function in `public` or `private`, so the "exactly one" test is valid. It can execute `graphql_public.graphql`, but `pg_graphql` is not installed.
- **PostgREST embeds:** nothing becomes ambiguous. `seller_codes` has one foreign key, so it does not link `memberships` to `organizations`. The primary key of `webhook_tokens` is only `id`, so it is not a link either. The foreign key of `seller_codes` is also its primary key, so the embed returns an object, not a list.
- **supabase-js:** optional arguments left out use the SQL defaults. A function that returns a table gives a list, so the service needs `.single()`, as in `src/server/invitations/service.ts:95`.
- **Next.js 16.5.3:** `POST` handlers are never cached and need no configuration. Unsupported methods get 405 (`node_modules/next/dist/docs/app/getting-started/route-handlers.md:52`, `:60`). The new matcher was run: it leaves out `/api/webhooks/sales` and still covers `/org/…`, `/sign-in` and other `/api` paths. Leaving the path out also avoids the 10 MB copy of the body that the proxy makes.
- **Moved files:** `invitations/token.ts` is imported only by its service and its test. See C8 for the comments.
- **Seed:** inserting memberships fires the new trigger, so `seed.sql` does not change.

### Findings

#### C1 — MEDIUM (Accuracy, requirement covered) — correction — Some valid JSON texts fail before the token check, and leak part of the token to the database log

- **Evidence:** the schema in §3.3 accepts `"external_id": "A\u0000"` and a lone surrogate such as `"\ud800"`; both passed in the installed Zod. Postgres refuses both when it reads the arguments, before the function starts. Run locally, `json_to_record` gave `22P05` ("\u0000 cannot be converted to text") and `22P02`. With a false token as the first argument, the error included `CONTEXT: JSON data, line 1: ...KEFAKEFAKEFAKEFAKEFAKE123","external_id":"x\u0000...`.
- **Why it matters:**
  - Neither code is in the table of answers, so the caller gets 500 instead of 422 (AC2) and is told to try again, which never works.
  - With a revoked token the answer is also 500 instead of 401 (AC3).
  - Postgres logs the context of an error by default, so the end of the token reaches its log (NFR-2). `seller_code` has the same problem.
- **Fix:** make the schema refuse control characters and lone surrogates in `external_id` and `seller_code`, for example with `/[\p{Cc}\p{Cs}]/u`. The route then follows the "invalid payload" path and sends only the token. Add both texts to the schema tests, and one of them with a revoked token to the handler tests.

#### C2 — MEDIUM (Completeness, tests) — correction — AC6 has no automated test

- **Evidence:** §4 sends AC6 only to §5.4, which is a set of `curl` calls made once by hand. AC16 asks for "new tests covering AC1 to AC12", and the story's Vitest task lists AC1 to AC6.
- **Why it matters:** the fix for AC6 is one regular expression in `src/proxy.ts`. A later change to it would turn every delivery into a redirect, and CI would stay green. A mistake the other way would leave pages out of the proxy.
- **Fix:** add `tests/proxy.test.ts` with `unstable_doesMiddlewareMatch` from `next/experimental/testing/server` (`node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md:736-748`): false for `/api/webhooks/sales`, true for `/org/…`, `/sign-in` and another `/api` path. In plain Node the module needs `globalThis.AsyncLocalStorage` set before it is imported. With that set, it gave the expected results. Comparing the paths with the exported `config.matcher` as a regular expression also works.

#### C3 — MEDIUM (Feasibility, the approach works) — correction — The client without a session leaves a timer running after each call

- **Evidence:** §3.3 says the service "creates a client with the publishable key and no session or cookies", without options. Outside the browser, `createClient` starts the session refresh timer by default (`node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:4787-4791`). Creating 20 clients started 20 intervals; with `autoRefreshToken: false` it started none. `@supabase/ssr` turns it off by itself (`createServerClient.js:38`), so the rest of the app is not affected.
- **Why it matters:** the timers and their clients stay in memory while the server runs. The endpoint is public, and any token in the right format creates a client, even an unknown one.
- **Fix:** state the options: `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`.

#### C4 — LOW (Completeness, sections) — correction — How errors become `fields` is not defined

- **Evidence:**
  - §3.3 says an unknown field "is an error under its own name". In the installed Zod, the issue has an empty path and the names in `keys`, so `z.flattenError`, which the project uses (`src/server/form.ts:20`), puts it in `formErrors` and leaves `fields` empty.
  - The spec does not say which field each database code belongs to, nor its message.
  - `-1` gets the form's message, "Enter an amount like 50000.00, without commas.", which makes no sense for a JSON number.
- **Fix:** say that each name in `keys` becomes a field. Add a short table with the field and message of SG005 (`amount`), SG015 (`currency`), SG016 and SG018 (`seller_code`) and SG019 (`external_id`). Use the JSON message for every format error of `amount`.

#### C5 — LOW (Consistency, no contradiction) — correction — "The right format" of the token is not defined, and it may refuse the tokens of the tests

- **Evidence:** §3.3 answers 401 for a header without a token "in the right format", but no section gives the format. §5.4 says tests "use short false tokens". If the format is `sgb_` plus 43 characters, a short token gets 401 at the first step, and tests of 413, 422 or 409 with it never reach their case.
- **Fix:** define it, for example `/^Bearer (sgb_[\w-]{43})$/i`, with the scheme in any case, as HTTP allows. Say that the handler tests build a token of the right length while running.

#### C6 — LOW (Alignment, code patterns) — correction — "Not granted to anyone" does not close the private functions

- **Evidence:** §3.1 revokes `execute` on the three API functions and says that the private ones "are not granted to anyone". Postgres gives `execute` on every new function to `public`, and `authenticated` can use the `private` schema (`20261224120000_accounts_and_organizations.sql:5`). Earlier migrations revoke it explicitly (`20261227120000_sales_and_permissions.sql:507-522`).
- **Why it matters:** the API does not expose `private`, so nothing opens today, but the pattern of the project would be broken without notice.
- **Fix:** list `new_seller_code`, `create_seller_code` and `lock_organization_as_owner` in the revoke. Extend the check in §5.2: `anon` can execute no function of `private`.

#### C7 — LOW (Accuracy, requirement covered) — correction — Two ways for an external id to be compared wrongly

- **Evidence 1:** the route trims every kind of white space, but `btrim` only removes spaces: `btrim(E'\tA\n')` returned the text unchanged. A direct call can record `"\tA"`, which the endpoint would treat as `"A"`. AC14 says that the function refuses the same values.
- **Evidence 2:** the spec does not say how the body is decoded. By default, `TextDecoder` replaces invalid bytes with `U+FFFD`. If a system sends Latin-1, `"café"` and `"cafè"` become the same id. With the same seller and amount, the second sale would be ignored as a repeated delivery.
- **Fix:** refuse control characters in the function and in the column check too, which matches the fix of C1. Decode with `fatal: true` and treat a failure as malformed JSON (422).

#### C8 — LOW (Completeness, files) — correction — Some affected tests and comments are not listed

- **Evidence:**
  - `supabase/tests/invitations.test.sql:24` points to `tests/server/invitations/token.test.ts`, which moves. The comment in the S1 migration (`:81`) also names `hashInvitationToken`, and applied migrations do not change.
  - `tests/server/actions.test.ts` checks that every action refuses invalid input before its service, but §5.3 does not add `createTokenAction` and `revokeTokenAction`.
- **Fix:** add both files to §3.6 and §5.3. Mention the right place of the Node function in the comment of `src/server/token.ts` or in the new migration.

### Security

- **Order of the checks:** correct in the route and in the function. A bad token gets the same answer in every case, except for C1.
- **What the answers reveal:** only a holder of an active token learns about codes, currency and permissions, as story R3 accepts.
- **Direct calls:** the function enforces the token, external id, currency, seller, amount and permission. A direct call may send the amount as text, because the API converts it; the value is still checked.
- **Tokens:** only the hash is stored, and its column is not granted. Exception messages must not include arguments, because Postgres logs them; the spec should keep the fixed messages of S3a. The query parameters themselves are not logged on errors in the local settings (`log_parameter_max_length_on_error = 0`).
- **Tenant isolation:** the new tables have `organization_id`, RLS and grants in the same migration, and a composite foreign key where they point to a seller. No service role key and no new dependency.

### What is good

- One SQL function checks the token even when the payload is invalid. This solves the conflict between 401 and 422 without a second public function.
- Checking the token again after the lock gives revocation a clear order.
- `seller_codes` avoids the ambiguous relationship found in S3a and says why.
- The "exactly one function" test will fail if a future migration opens another one to `anon`.

## Round 2 — 2026-12-26 — spec rev. 2

**Verdict:** APPROVED (weighted average 4.6) · **Conformance with the story:** CONFORMANT

All eight findings of round 1 are resolved, and the corrections created no blocking problem. The three new findings are LOW, and each needs only a small text or test change.

Method: the expressions of `private.is_external_id` ran in the local Postgres 17 in a read-only session, over every character up to U+FFFF, and were compared with `trim()` and `\p{Cc}` in Node. The new matcher and the client options also ran as installed. The migration itself was only read, not applied.

### Scores by dimension

| Dimension | Weight | Score | Reason |
| --- | --- | --- | --- |
| Accuracy | 25% | 4 | Every requirement is covered; the function and the route differ at two rare edges (C10) |
| Completeness | 25% | 5 | Every FR has a test, and files, messages and risks are listed |
| Consistency | 20% | 4 | Sections agree; two statements are not exact (C11) |
| Feasibility | 15% | 5 | The parts that could be run work as described |
| Alignment | 15% | 5 | Grants, locks, helpers and modules follow S1 to S3a |

### Traceability (story → spec → test)

| Story | Spec | Test | Status |
| --- | --- | --- | --- |
| D1, D2, D16, AC1 | FR-1 | 5.1, 5.3, 5.4 | OK |
| D2, D3, D5, D6, D9, D16, AC2 | FR-2 | 5.1, 5.3, 5.4 | OK, see C11 |
| D14, D15, AC3 | FR-3 | 5.1, 5.3, 5.4 | OK |
| D7, D21, AC4 | FR-4, NFR-3 | 5.1, 5.3, 5.4 | OK |
| D8, AC5 | FR-4 | 5.1, 5.3 | OK |
| AC6 | FR-5 | 5.3, 5.4 | OK |
| D11, D12, AC7 | FR-6, NFR-2 | 5.1, 5.3, 5.5 | OK |
| D13, AC8 | FR-6, NFR-3 | 5.1, 5.4, 5.5 | OK |
| D10, AC9 | FR-8 | 5.1, 5.3, 5.5 | OK |
| D3, D4, AC10 | FR-7 | 5.1, 5.4 | OK |
| D18, AC11 | FR-9, NFR-2 | 5.1 | OK |
| D19, AC12 | FR-1, FR-10 | 5.1, 5.3, 5.5 | OK |
| D5, AC13 | FR-11 | 5.5 | OK |
| D17, AC14 | NFR-1 | 5.1, 5.2 | OK, see C10 |
| D20, AC15 | FR-12, NFR-5 | 5.5 | OK |
| AC16 | all | 5.4 | OK |
| D16, D22, AC17 | NFR-2, NFR-4 | 5.3, 5.4 | OK, see C9 |

The only extension (§2.4) is in story D6, so there is no phantom requirement. AC numbers match the story.

### Check against the code

- **Control characters:** `[[:cntrl:]]` in Postgres and `\p{Cc}` in Node match the same 64 characters above U+0000. U+0000 cannot exist in a Postgres text.
- **White space at the ends:** `^\s|\s$` refuses a final line break, U+00A0 and U+2028. The only character that `trim()` removes and `\s` does not match is U+FEFF (C10).
- **Route and function:** every external id that the Zod schema accepts is also accepted by the function, so the route never gets SG019 for a payload that passed Zod.
- **Nulls:** the function returns null for null. The column check then passes, which manual sales need, and "is not true" in step 3 still refuses it.
- **Privileges of the column check:** nobody receives `execute` on `is_external_id`. This works, because `sales` is only written by `security definer` functions and by the seed, both as `postgres`, the owner of the function.
- **Order of creation:** the function and the type come before the columns that use them.
- **Order of rollback:** the private functions go after the trigger, the type after `source`, and `is_external_id` after `external_id`. No step depends on an object already dropped.
- **Messages:** SG005 and SG015 to SG019 are all in a table with a status and a text, SG014 is the 401, and every Zod error has a field. Unknown fields arrive in `keys` with an empty path, as §3.3 says.
- **Matcher:** `unstable_doesMiddlewareMatch` gave the six results that §5.3 expects.
- **Client:** with the three options, creating clients started no interval.
- **`anon`:** today it can execute no function in `public` or `private`, so the test in §5.2 starts from a clean state.

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | §3.3 refuses `/[\p{Cc}\p{Cs}]/u`. U+0000 and a lone surrogate failed in the installed Zod. Tests in §5.3 and §5.4 |
| C2 | RESOLVED | §5.3, `tests/proxy.test.ts`; §4 points AC6 to it |
| C3 | RESOLVED | §3.3 states the options, and §5.3 tests them |
| C4 | RESOLVED | §3.3 has the rule for `keys` and the table of messages |
| C5 | RESOLVED | §3.3 defines `Bearer` and `sgb_` plus 43 characters; §5.3 builds tokens of that length |
| C6 | RESOLVED | §3.1 revokes the four private functions; §5.2 checks them |
| C7 | RESOLVED | `private.is_external_id` and strict decoding. Two rare differences remain, in C10 |
| C8 | RESOLVED | §3.4, §3.6 and §5.3 list the comment and both tests |

### Findings

#### C9 — LOW (Completeness, tests) — correction — The search for real tokens skips new files

- **Evidence:** §5.4 runs `git grep -E "sgb_[A-Za-z0-9_-]{43}"`. By default, `git grep` only searches tracked files. The agent does not commit, so every new file of the story is untracked when the command runs. In this repository, a text that is in four files of this folder was found only with `--untracked`.
- **Why it matters:** a real token pasted in a new test or document would pass the check (AC17, D22).
- **Fix:** use `git grep --untracked -E …`, which still skips ignored files.

#### C10 — LOW (Accuracy, requirement covered) — correction — The function accepts two kinds of external id that the route refuses or changes

- **Evidence:**
  - Zod counts UTF-16 units and `char_length` counts characters. An id of 60 emoji was refused by the Zod schema and accepted by the expression in Postgres. The message promises "from 1 to 100 characters".
  - U+FEFF at either end is removed by `trim()`, but `\s` does not match it, so a direct call can record it.
- **Why it matters:** NFR-1 and AC14 say that the function refuses the same invalid values. The effect is small: no valid delivery through the route is recorded wrongly.
- **Fix:** count characters in the schema, for example with `[...value].length <= 100`, and add `\ufeff` to the expression of the ends: `'^[\s\ufeff]|[\s\ufeff]$'`. Add one case of each to the tests. Accepting the difference in §6 is also enough.

#### C11 — LOW (Consistency, no contradiction) — correction — Two statements are not exact

- **Evidence:**
  - §3.3 says `amount` "refuses more than two decimals and exponents". `JSON.parse` runs first, so `1e2` arrives as 100 and is accepted, and `1.999999999999999999` arrives as 2. Only numbers that JavaScript prints with an exponent, such as `1e21`, are refused.
  - §2.4 says that broken Unicode is refused and cites story D6, which only mentions control characters.
- **Fix:** say that the check applies to the number after reading the JSON. Add broken Unicode to story D6.

### Security

- **Token first:** texts that Postgres cannot read no longer reach it through the route. A bad token gets 401 with any payload up to 10 KB.
- **Database log:** the fixed exception messages are now a rule in §3.1. The local setting `log_parameter_max_length_on_error` is 0, so parameters are not logged on errors. The remaining case, a direct call with `\u0000`, exposes only the caller's own token, and §6 records it.
- **Access:** RLS, grants and revokes are in the same migration. `anon` gets one function, and `token_hash` is not granted.
- **Project rules:** no service role key, no new dependency, and the rollback stays in the spec.

### What is good

- One SQL function now defines a valid external id for both the column and the API function.
- The table of messages makes the answers testable word by word.
- The proxy test includes `/api/webhooks-other`, which protects against a matcher that is too wide.
