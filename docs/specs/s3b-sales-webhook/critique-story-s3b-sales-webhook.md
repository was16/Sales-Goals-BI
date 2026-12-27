# Critique — Sales webhook (S3b)

## Round 1 — 2026-12-26 — story rev. 1

**Verdict:** NO-GO — score 8/10

The story follows the brief and every answer of the user, marks its own proposals as such, and every `file:line` it cites is correct. Two MEDIUM findings block it: AC2 and AC3 contradict each other when both the token and the payload are wrong (C1), and the payload has no rules for the external id and the type of the amount, although the database function can be called without going through the app (C2). Both are corrections; nothing needs a new answer from the user.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | no | AC2 and AC3 require different answers for the same request (C1) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S3a is merged (`d034725`) |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | no | R3 says less than what a leaked token reveals, and its remedy has no page (C4); R4 is inaccurate (C8) |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | |

### Findings

#### C1 — MEDIUM — correction — AC2 and AC3 contradict each other when the token and the payload are both wrong

- **Evidence:** AC3 says that without a token, or with an unknown or revoked one, "the answer is the same 401". AC2 says that an invalid payload gets 422. No decision says which check comes first.
- **Why it matters:** D17 makes it easy to get this wrong. Only the SQL function can check a token, and it is the only function open to signed-out callers. If the route validates the payload with Zod before calling it, an invalid payload with a revoked token gets 422. A system with a revoked token would then be told to fix its fields, and anyone could explore the payload rules without a token.
- **Fix:** add a decision that the token is checked before the payload, so a bad token always gets 401, and add the combined case to AC3. The story must also leave room for it in D17: the function has to be able to check the token when the payload is invalid. The spec chooses how.

#### C2 — MEDIUM — correction — The payload has no rules for the external id or the type of the amount, and the function can be called without the app

- **Evidence 1:** D6 only says that the external id is required and unique. Nothing says whether it can be a JSON number, its maximum length, whether blank text is refused, whether spaces around it count, or whether `A1` and `a1` are the same. AC2 does not list an invalid external id either. These answers decide what counts as a duplicate (D7, D8).
- **Evidence 2:** §2 notes that `amountSchema` reads text while "JSON sends numbers", but no decision says whether `"100.00"` as text is accepted.
- **Evidence 3:** D17 opens the function to `anon`. The project URL and key are public by design (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `src/server/env.ts:5-6`), so anyone with a token can call the function through the Supabase API and skip Zod. The story does not mention this path.
- **Fix:** add a decision with the type and limits of each field, and one that says the database enforces every rule that protects the data (amount, external id, currency, seller, permission), as S3a AC4 does for amounts. Extend AC2 with an invalid external id, and AC14 with direct calls to the function.

#### C3 — LOW — correction — Some answers of the endpoint are not decided

- **Large bodies:** R1 says they "are refused", but no decision or AC gives the limit or the status, so the rule may get no test.
- **Other errors:** D16 says "every error is JSON". Next.js itself answers 405 to other methods (`node_modules/next/dist/docs/app/getting-started/route-handlers.md:52`), and an unexpected failure has no decided answer. The second matters: the other system must know that it can safely send the sale again (D7), and the answer must not expose internal details.
- **Replays with a second problem:** a known external id sent with another currency, or with an unknown seller code, fits both D8 (409) and D9 or AC2 (422).
- **Fix:** decide the body limit and its status, the answer to an unexpected failure, and which check wins in a replay. Limit D16 to the answers the endpoint itself gives, or cover 405.

#### C4 — LOW — correction — R3 understates what a leaked token reveals, and its remedy has no page

- **Evidence 1:** R3 says that a leaked token can "read nothing except the number and day of a sale" whose four values are already known. The answers reveal more: 409 (D8) confirms that an external id exists, and the different 422 answers (AC2) tell whether a seller code exists, whether that seller has the permission, and which currency is right.
- **Evidence 2:** R3 says the false sales "can be found in `audit_log`". No page shows `audit_log` (S3a §6 leaves it out), and D19 does not show which token recorded a sale. The owner cannot separate false sales from real ones without querying the database. After the day ends, false sales can only be returned (S3a D3).
- **Fix:** correct R3. Then either show the label of the token on the page of the sale, for owners and managers, or state in R3 that finding those sales needs a database query.

#### C5 — LOW — correction — Two places where tokens and seller codes could reach people who should not see them

- **Audit log:** D18 and AC11 put the token in the entry of each sale. Managers read `audit_log` through the API (`supabase/migrations/20261226120000_goals_and_settings.sql:380-382`), while D10 says only the owner sees tokens and AC9 says managers cannot read them. The story must say what the entry holds (for example, the id and the label) and that managers can read that.
- **Seller codes:** §2 does not mention that `memberships` is readable in full by members, with a grant on the whole table (`20261224120000_accounts_and_organizations.sql:187`). A code stored as a new column there would be readable by managers and by sellers with the Members permission, against AC9.
- **Fix:** state the exception for `audit_log` in D18 and AC9, and add the grant on `memberships` to §2, so that the spec keeps the codes out of its reach.

#### C6 — LOW — correction — No rule keeps real-looking tokens out of Git

- **Evidence:** the user is strict about never exposing keys in Git, and `CLAUDE.md` forbids secrets in the repo. This story adds example calls to the README and to a page (D20), and tests that use tokens. No decision, AC or risk covers them.
- **Fix:** add that examples use an obvious placeholder, that tests create their tokens while running or use clearly fake text, and that the seed has no token. Add that the app never writes the token to its logs.

#### C7 — LOW — correction — Parts of the Integrations page have no AC, and the label has no rules

- **Evidence:** D20 promises the address, the codes of the sellers and copy buttons, but AC15 only checks the keyboard, the screen sizes and the example call. AC10 checks that codes exist, not that the owner sees them next to each name. R5 says the page warns that a test call records a real sale; no decision or AC has that warning. Nothing covers an organization without sellers, which S3a AC2 did for sales.
- **Evidence:** D11 gives each token a label, but not whether it is required, how long it can be, or whether two active tokens can share one.
- **Fix:** extend AC15 (or add an AC) with the content of the page, the warning of R5 and the case without sellers. Add the rules of the label to D11 and AC7.

#### C8 — LOW — correction — R4 is inaccurate about sending a refused sale again

- **Evidence:** R4 says that the other system must send refused sales again "on another day, with that day's date". If the permission is turned back on the same day, the sale can be sent on that day, with the right date.
- **Fix:** say that the sale gets the date of the day on which it is finally accepted, and that a refused delivery does not use up its external id.

### What is good

- All citations were opened and match the code, including the redirect of `src/proxy.ts` and the null author in `write_audit`.
- Every decision of the user is present with the right source, and the technical part of mixed decisions is marked.
- D7 and AC4 cover the hard cases of repeated deliveries: canceled sale, lost permission and two at the same time.
- D17 avoids a service role key, and AC14 limits what signed-out callers can run.
- The documentation task already includes the README sentence that this story makes false ("the app always connects as the signed-in user").

## Round 2 — 2026-12-26 — story rev. 2

**Verdict:** GO — score 9/10

All eight findings of round 1 are resolved, and the new citations in §2 match the code. The corrections left three LOW findings, all about the order or the reach of the checks. None needs an answer from the user, and none blocks the spec.

### Checklist (10 points)

| # | Item | OK? | Note |
| --- | --- | --- | --- |
| 1 | Clear title | yes | |
| 2 | Problem or need explained | yes | §1 |
| 3 | Testable ACs | no | AC3 and AC17 give different answers to a large body without a valid token (C9) |
| 4 | Scope IN and OUT | yes | §3 to §6 |
| 5 | Dependencies mapped | yes | S3a is merged (`d034725`) |
| 6 | Complexity estimated | yes | COMPLEX, with reasons |
| 7 | Business value | yes | §1 |
| 8 | Risks | yes | R1 needs one more sentence (C10) |
| 9 | Definition of done | yes | AC16 and the manual test |
| 10 | Aligned with the request and docs | yes | |

### Status of previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| C1 | RESOLVED | D15 gives 401 "also when the payload is invalid", D17 "checks the token before anything else", and AC3 has the combined case. Large bodies remain, see C9 |
| C2 | RESOLVED | D6 has the type and limits of the external id and the amount; AC2 lists the invalid external id; D17 and AC14 cover direct calls |
| C3 | RESOLVED | D16 decides 413 and 500 and speaks only of "the errors of the endpoint"; D21 decides replays with a second problem; AC17 tests 413 and 500 |
| C4 | RESOLVED | R3 lists what the answers confirm, and says that finding false sales "needs a database query" |
| C5 | RESOLVED | D18 and AC9 state what managers can read in `audit_log`; §2 cites the grant on the whole of `memberships` (`20261224120000_accounts_and_organizations.sql:187`) |
| C6 | RESOLVED | D22 and AC17 |
| C7 | RESOLVED | D11 has the rules of the label; D20 has the warning; AC15 checks everything in D20 and the case without sellers |
| C8 | RESOLVED | R4 says that the external id is not used up and that the sale gets the day it is accepted |

### Findings

#### C9 — LOW — correction — A large body without a valid token has two answers

- **Evidence:** AC3 gives 401 without an active token, "whether the payload is valid or not", and D15 says "always". AC17 gives 413 to any body above 10 KB. D16 checks the size "before anything else about it", which can mean before the token or only before the rest of the body.
- **Fix:** say in D15 and AC3 that the size limit comes first and is the only exception to the 401. It reveals nothing about the token.

#### C10 — LOW — correction — The size limit and the limit of calls do not cover direct calls to the database

- **Evidence:** D17 says that anyone can call the function "without the app", and that it "enforces every rule itself". The 10 KB limit is a rule of the endpoint, so a direct call skips it. R1 relies on "large bodies are refused" and on a limit of calls at the hosting service, which does not see calls made straight to the Supabase address.
- **Fix:** in D17, limit the claim to the rules that protect the data. In R1, say that both protections cover only the endpoint, and that direct calls depend on the limits of Supabase.

#### C11 — LOW — correction — D21 leaves out the other invalid fields

- **Evidence:** D21 compares a known external id with the recorded sale "only if its currency and seller code are valid". Read literally, a known external id with an invalid amount, such as `10.999`, is compared and gets 409 (D8), while AC2 requires 422.
- **Fix:** say that the comparison happens only when every field is valid, and that the permission of the seller is checked only for a new sale (D7).

### What is good

- The order of checks is now almost complete, and repeated deliveries stay harmless in every case of AC4.
- R3 is honest about what a leaked token reveals and about the missing page.
- §2 warns about the grant on `memberships`, which prevents an easy leak of the seller codes.
- The user's decisions did not change between revisions, and each keeps the right source.
