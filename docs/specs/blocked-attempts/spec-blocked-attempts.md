# Spec — Notice of every blocked attempt

> **Story:** [story-blocked-attempts.md](story-blocked-attempts.md) (approved by analysis, rev. 5)
> **Status:** IMPLEMENTED (2027-01-02). Approved: rev. 4, score 4.6. Approved in round 3; rev. 4 only settles its LOW findings
> **Branch:** `feat/blocked-attempts`
> **Complexity:** COMPLEX. 1 migration (28 functions, 18 tables), no new route, no new dependency, 1 card and 1 page changed.

---

## 1. Overview

Refusals by role or permission stop being exceptions, which undo the record, and become answers: the call changes nothing, records the attempt and returns 403. Functions get a thin public layer that turns the exception of the function of today into that answer. Direct writes to tables are allowed to start, and two independent barriers stop them. The notice and the audit of S5b then show both kinds of attempt.

### 1.1 What was proved

With Postgres 17.12 and PostgREST 16.8, in throwaway containers, on 2027-01-02. The SQL of §3 follows the last version tried.

| Question | Result |
| --- | --- |
| Is the record kept when the call is refused? | Yes, for functions and for `POST`, `PATCH` and `DELETE` on tables. The writes of the inner function are undone |
| Hidden row, caller in two organizations: id, text, date, whole number, `in` | Only the organization of the row |
| `like`, comparison of `numeric` (and of enums, by `explain`) | The organizations of the person with hidden rows that pass the simple comparisons |
| `like` ending in a backslash, value of the wrong type, `return=representation`, count, related tables | Same 403, headers and body with and without a hidden row that matches |
| Related tables that come back to the same table; a table whose policy reads another one | Only the table that was called |
| Address written as `/%67oals` | Recorded, because the trigger says the table, and not the address |
| Direct change over 20,000 hidden rows, real schema, through PostgREST | 1.0 s, with the limit at 8 s |
| Reading the sales of the seed on a new connection, as a seller | 20 ms, as before |
| Policy that uses `actor_id`, which the caller cannot select | Works, and hides the own attempts |
| First barrier off | The second refuses the insert, the change and the deletion |
| The SQL of §3.1 and §3.3 as written, on a copy of the real schema and seed, with a seller added to two organizations | 27 cases, all as expected: the organization of the data, none for a filter without rows, nothing raised for a null or unknown organization, and the second barrier alone on insert, update and delete |
| Cost of reading, with 24,000 more sales | Estimated 19,240, far from the 100,000 that turns on JIT |
| `GET`, `.single()` on a table, `PUT`, no filter | Refused, without a record (known limits) |
| Header `x-refusal` | Arrives with the answer |

The critique also ran, on a copy of the real schema with PostgREST, all of §3.2, §3.4, §3.5, §3.7 and the rollback, and 162 pairs of calls with and without a hidden row, all with equal answers. Not tried yet, and checked first in the implementation (§5.1): Kong, Realtime, the application, and the existing database tests with the new helper.

## 2. Requirements

### 2.1 Functional
- **FR-1** Every function that refuses by role or permission answers 403 with `x-refusal: 42501` and records the attempt. *(D1, D2, D6, AC1, AC2)*
- **FR-2** Insert, change and deletion straight in any table of `public` are refused the same way, by two barriers, and recorded in the organization of the data. *(D2, D11, D17, AC1, AC2, AC11, R1)*
- **FR-3** Hidden rows stay hidden from everything that the caller wrote. *(AC11, R1a)*
- **FR-4** A sale or return of another seller answers like an unknown id, and is recorded. *(D6, AC7)*
- **FR-5** One entry a minute for each person, organization and action, and 10 a minute for each person and organization. A failure to record never changes the answer. *(D8, D13, AC8, AC13)*
- **FR-6** The notice reaches the right people, for both kinds of attempt. *(D4, D5, D9, AC4, AC6, AC9)*
- **FR-7** The audit has the subject "Blocked attempts", the filter for someone outside, the sentences of each attempt, and hides from a manager their own. *(D4, D5, D7, D10, D18, AC4, AC5, AC10)*
- **FR-8** Invitations are created and revoked by functions. *(D15, AC3)*
- **FR-9** The four sales services check the permission first. *(D16, AC14)*
- **FR-10** The app treats a refusal as an error with its code. *(D6, AC14, R2)*
- **FR-11** Names need a visible character. *(D14, AC15)*
- **FR-12** Documentation. *(story §5)*

### 2.2 Non-functional
- **NFR-1** Reading a table costs one comparison more for each hidden row, and the numbers stay the same. *(R4, AC3)*
- **NFR-2** Both languages, both themes, 360, 1024 and 1440 px, like S5b and V5. *(AC16)*
- **NFR-3** No new request from the pages, and no new runtime dependency. *(CLAUDE.md)*

### 2.3 Constraints
- **CON-1** `src/server/webhooks`, `src/app/api`, `record_webhook_sale` and `tv_by_link` do not change. *(AC16)*
- **CON-2** Function signatures of today stay, except the two of the notices, so that the app calls them as before.

### 2.4 Extensions to the story
None.

## 3. Technical approach

Migration `supabase/migrations/20270106120000_blocked_attempts.sql`.

### 3.1 Recording (FR-5)

```sql
create index audit_log_refusals_idx on public.audit_log (organization_id, actor_id, created_at) where action = 'access.refused';

create function private.record_attempt(org_id uuid, what jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  author_role text;
begin
  -- Two calls at the same time must not both pass the limits.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || org_id::text, 0));

  if (select count(*) >= 10 or coalesce(bool_or(l.payload @> what), false)
      from public.audit_log l
      where l.organization_id = org_id and l.actor_id = auth.uid()
        and l.action = 'access.refused' and l.created_at > now() - interval '1 minute') then
    return;
  end if;

  select m.role::text into author_role from public.memberships m
  where m.organization_id = org_id and m.user_id = auth.uid();
  perform private.write_audit(org_id, 'access.refused', 'attempt', org_id,
    what || jsonb_build_object('by', coalesce(author_role, 'outsider')));
exception when others then
  -- No organization, an unknown one, or any failure: the call is refused anyway.
  raise warning 'An attempt was not recorded: %', sqlstate;
end;
$$;
```

- `what` is `{"target": "create_product"}` for a function, or `{"target": "products", "operation": "insert"}` for a table. Nothing that the caller sent is in it (D7). `by` is the role at that moment (D5).
- An organization that is null or does not exist fails in the insert, inside the block, so nothing is recorded and nothing is raised. PostgREST does not send the warning to the caller.

```sql
-- The answer of a refused call. Not an exception, which would undo the record.
create function private.refuse(code text default '42501') returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('response.status', case code when '42501' then '403' else '400' end, true);
  perform set_config('response.headers', format('[{"x-refusal":"%s"}]', code), true);
end;
$$;
```

**Grants.** Every new function of the migration starts with `revoke execute … from public, anon, authenticated`. Then `authenticated` gets the public ones of §3.2 and §3.4, and only these of `private`, which triggers and policies need: `refuse`, `note_organization`, `note_hidden` and the condition of §3.5. `anon` gets none, so the check of `supabase/tests/tenant_isolation.test.sql:349-354` stays as it is.

### 3.2 Functions (FR-1, FR-4, FR-8)

Each function of the list that exists today moves to `private` with `alter function … set schema private`, keeping its name and body, and loses the grant of `authenticated`. A public one with the same signature, defaults and result calls it:

```sql
create function public.create_product(organization_id uuid, name text, price numeric, code text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.create_product(create_product.organization_id, create_product.name,
    create_product.price, create_product.code);
exception when insufficient_privilege then
  perform private.record_attempt(create_product.organization_id, '{"target":"create_product"}');
  perform private.refuse();
end;
$$;
```

- **List (28):** `add_calendar_date`, `audit_entries`, `cancel_return`, `cancel_sale`, `create_invitation`, `create_product`, `create_tv_link`, `create_webhook_token`, `dashboard`, `dismiss_attempts`, `end_tv_link`, `get_company_details`, `get_time_zone`, `record_sale`, `remove_calendar_date`, `return_sale`, `revoke_invitation`, `revoke_webhook_token`, `set_company_details`, `set_currency`, `set_goals`, `set_product_archived`, `set_seller_permissions`, `set_time_zone`, `set_tv_settings`, `set_work_week`, `tv`, `update_product`.
- **Results:** with a scalar or `jsonb`, the refusal returns null. `get_company_details` returns one row of nulls, because the app asks for exactly one. `audit_entries` returns no rows.
- **Reading functions** (`dashboard`, `tv`, `audit_entries`, `get_company_details`, `get_time_zone`): the public one is `volatile`, and the one in `private` stays `stable`, so an answer never mixes two moments.
- **Sales of someone else:** `cancel_sale`, `return_sale` and `cancel_return` also catch `SG008`. If the sale (or the return) exists in that organization, they record the attempt. In both cases they answer with `private.refuse('SG008')`. An owner or a manager reaches it only with an unknown id, which records nothing.
- **Other errors** keep being raised (D3).
- **Invitations:** `private.create_invitation(organization_id, email, role, token_hash)` removes the open one for the same email and inserts the new one, and `private.revoke_invitation(organization_id, invitation_id)` removes an open one. Both start with `lock_organization_as_owner`. The checks of the table stay. The policies "Owners create invitations" and "Owners revoke pending invitations" are dropped.
- **Not in the list, each with its reason in the test:** `tv_by_link` (records its own attempts), `accept_invitation`, `preview_invitation` and `create_organization` (no role is needed), `current_day`, `current_month`, `sales_total` and `attempts` (answer with nothing), `set_my_name` (refuses only without a session).

### 3.3 Tables (FR-2, FR-3)

For the 18 tables of `public`, in a loop over an explicit list. `org` is `organization_id`, or `id` in `organizations`.

```sql
-- Once for each organization and call. Never raises: an error would tell that a row was there.
create function private.note_organization(org_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  noted text := 'app.noted_' || replace(org_id::text, '-', '');
begin
  if org_id is null or current_setting(noted, true) = '1' then
    return;
  end if;
  perform set_config(noted, '1', true);
  perform private.record_attempt(org_id, current_setting('app.direct_call')::jsonb);
exception when others then
  raise warning 'An attempt was not recorded: %', sqlstate;
end;
$$;

-- Always false, so the row stays hidden. The cost makes Postgres run simple comparisons first.
create function private.note_hidden(org_id uuid) returns boolean
language plpgsql volatile security definer cost 100 set search_path = '' as $$
begin
  -- Cheaper than is_member, for a call over many rows.
  if current_setting('app.noted_' || replace(org_id::text, '-', ''), true) = '1' then
    return false;
  end if;
  if private.is_member(org_id) then
    perform private.note_organization(org_id);
  end if;
  return false;
exception when others then
  return false;
end;
$$;

create function private.refuse_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform private.refuse();
  perform set_config('app.direct_call',
    jsonb_build_object('target', tg_table_name, 'operation', lower(tg_op))::text, true);
  perform set_config('app.direct_write', case tg_op when 'INSERT' then '' else tg_table_name end, true);
  return null;
end;
$$;

create function private.refuse_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not (tg_op = 'INSERT' and tg_table_name = 'organizations') then
    perform private.note_organization(
      (to_jsonb(case tg_op when 'INSERT' then new else old end) ->> tg_argv[0])::uuid);
  end if;
  return null;
end;
$$;

create function private.never_deleted() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Nobody deletes rows directly' using errcode = '42501';
end;
$$;

-- For each table, here `goals`. The argument is the column with the organization.
grant insert, update, delete on public.goals to authenticated;
create trigger refuse_call before insert or update or delete on public.goals
  for each statement when (current_user = 'authenticated') execute function private.refuse_write();
create trigger refuse_row before insert or update or delete on public.goals
  for each row when (current_user = 'authenticated') execute function private.refuse_row('organization_id');
create policy "Direct writes note hidden rows" on public.goals for select to authenticated
  using (coalesce(current_setting('app.direct_write', true), '') = 'goals' and private.note_hidden(organization_id));

-- Second barrier. Without a policy for inserting, an insert is refused too.
create policy "Nobody changes rows directly" on public.goals for update to authenticated
  using (private.is_member(organization_id)) with check (false);
create policy "Direct deletions reach a trigger" on public.goals for delete to authenticated
  using (private.is_member(organization_id));
create trigger never_deleted after delete on public.goals
  for each row when (current_user = 'authenticated') execute function private.never_deleted();
```

- `when (current_user = 'authenticated')` is in the trigger, because inside a `security definer` function the current user is always the owner. The functions of the app, the webhook and the seed run as the owner, and do not fire these triggers.
- Without a direct write, `note_hidden` does not run: the policy compares one setting first. On a new connection that setting is null, and null does not stop an `and`, so the `coalesce` is necessary. Without it, every reading runs `note_hidden` for each hidden row: counting the sales of the seed took 169 ms instead of 20 ms.
- An insert that changes the row when it exists (`on conflict`) is recorded as a change, because both triggers of the statement run.
- A filter with a list of more than about 200 values can run after `note_hidden`, and is then not exact, like the ones of D11.
- GraphQL stays as it is: the extension is not installed by this project. The README says to keep it off.

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| All 18 | as today | always refused | always refused | always refused |

### 3.4 Notices (FR-6)

- `tv_settings.owner_channel uuid not null default gen_random_uuid()`. Without a grant, like `attempts_channel`.
- `private.announce_attempt()` also runs for `access.refused`. To the channel of the owner: every attempt, except with `by` = `owner`. To the one of the managers: only the ones by a seller, someone outside, or nobody signed in. An entry of the TV link has no `by`, because `tv_by_link` does not change, so its role comes from the membership of `actor_id`, if it is not newer than the entry (§3.5). Without one, it counts as someone outside.
- `public.attempts()` replaces `tv_attempts()`: for each organization of the caller, its channel (the owner gets `owner_channel`), how many were recorded, and the id, day, time, `action`, `payload`, author kind and author name of the last one. It counts `tv.amounts_refused` and `access.refused`, with the same rule by role.
- `dismiss_attempts(organization_id, last_attempt)` replaces `dismiss_tv_attempts`, and accepts only an entry that the caller gets notices about.
- `audit_log_attempts_idx` is created again with both actions.
- `Notice`: `organizationId`, `organizationName`, `recorded`, `lastAttempt`, `lastDay`, `lastTime`, as today, and two new ones: `author` and `text`, both already in the language of the person. The service makes them with the same functions as the audit (`src/server/audit/view.ts`), so the card gets no texts of the audit and no payload.
- Card, in three lines. No sentence joins the pieces, so each language keeps its order:

| Line | English | Portuguese |
| --- | --- | --- |
| Title | Blocked attempt in **Aurora** | Tentativa bloqueada em **Aurora** |
| `author`, then `text` | **Carlos Lima** · Tried to create a product. It was blocked. | **Carlos Lima** · Tentou criar um produto. A tentativa foi bloqueada. |
| Number and time | as today | as today |

- For who is outside, `author` is "Someone outside the organization" / "Alguém de fora da empresa", and for the TV link without a person, "TV link" / "Link da TV": the texts of the audit, checked against its glossary.
- Link: `/org/<id>/audit?subject=attempts&period=all`.

### 3.5 Audit (FR-7)

- **Policy of `audit_log`:** owners and managers, and a manager only if `action not in ('access.refused', 'tv.amounts_refused') or actor_id is distinct from (select auth.uid())`. `audit_entries` and `attempts` are `security definer` and do not go through the policy, so they have the same condition, from one function in `private`.
- **Author:** a member only if their membership is not newer than the entry. An entry of `access.refused` or `tv.amounts_refused` with `actor_id` and no such member is `outsider`.
- **`done_by`:** new value `outsider`. `tv` becomes only the attempts without a person.
- `ACTIONS_BY_SUBJECT`: new subject `attempts` with `access.refused` and `tv.amounts_refused`, which leaves `tv`. `isBlocked` is for both. The card that turns the link off appears with `tv` and `attempts`.
- `src/texts/audit.ts`: one sentence for each of the 28 functions, and one for each operation with the name of the table, in both languages. A test checks that every target of the database has one. An unknown target shows its technical name (S5b D14).

| Target | English | Portuguese |
| --- | --- | --- |
| `create_product` | Tried to create a product. It was blocked. | Tentou criar um produto. A tentativa foi bloqueada. |
| `dashboard` | Tried to see the dashboard. It was blocked. | Tentou ver o dashboard. A tentativa foi bloqueada. |
| `goals`, `update` | Tried to change goals directly in the database. It was blocked. | Tentou alterar metas direto no banco de dados. A tentativa foi bloqueada. |

### 3.6 Application

- **`src/server/supabase/refusal.ts` (FR-10):** a `fetch` for both clients. With the header `x-refusal`, it returns `{ code, message, details, hint }` with the status of the answer, and `postgrest-js` gives the same `error.code` as today. Without it, the answer passes untouched.
- **Sales services (FR-9):** `record_sales`, `cancel_sales` and `return_sales` (also to cancel a return) are checked with the permissions of `requireOrganization`. Without it, they return the message of today, and do not call the database.
- **Invitations (FR-8):** `createInvitation` and `revokeInvitation` call the functions, with the same arguments and messages.

### 3.7 Names (FR-11)

- One list of invisible characters: controls and spaces (`U+0000–0020`, `007F–00A0`, `1680`, `2000–200F`, `2028–202F`, `205F–206F`, `3000`, `FEFF`), and the ones that show nothing (`00AD`, `034F`, `061C`, `115F–1160`, `17B4–17B5`, `180B–180F`, `2800`, `3164`, `FE00–FE0F`, `FFA0`, `FFF0–FFFB`, `1BCA0–1BCA3`, `1D159`, `1D173–1D17A`, `E0000–E0FFF`).
- `src/lib/visible.ts` with `hasVisibleText`, used by `nameSchema`, with the message "Use at least one visible character." / "Use pelo menos um caractere visível."
- `private.has_visible_text(text)`, and a trigger `before insert or update of` `display_name` on `memberships` and `name` on `organizations`, which raises `SG045` with the column in `detail`, because creating an organization sends two names. It has `when (current_user <> 'authenticated')`, so a direct write reaches the barrier of §3.3, and is recorded. Only when the name is written, so sales go on in an organization that already has such a name. Not a check of the table, which would also run for them.
- `settingsError`, the profile and the invitation translate `SG045` to the same message on the field.
- The examples are in one file, `tests/visible-names.json`. The unit test reads it, and checks that the pgTAP test has the same ones.

### 3.8 Rollback SQL

Kept here only. In one transaction, in this order:

```sql
-- 1. Tables: for each of the 18
drop trigger refuse_call on public.goals; drop trigger refuse_row on public.goals; drop trigger never_deleted on public.goals;
drop policy "Direct writes note hidden rows" on public.goals;
drop policy "Nobody changes rows directly" on public.goals;
drop policy "Direct deletions reach a trigger" on public.goals;
revoke insert, update, delete on public.goals from authenticated;
-- 2. Functions: for each of the 25 that existed with the same name
drop function public.create_product(uuid, text, numeric, text);
alter function private.create_product(uuid, text, numeric, text) set schema public;
grant execute on function public.create_product(uuid, text, numeric, text) to authenticated;
-- 3. Invitations: drop the two new functions in both schemas; grant insert (organization_id, email, role, token_hash)
--    and delete on public.invitations; create the two policies of 20261224120000 again.
-- 4. Notices and audit: drop audit_log_refusals_idx and the trigger announce_attempt; drop attempts and dismiss_attempts; create tv_attempts, dismiss_tv_attempts, announce_attempt and its trigger,
--    audit_log_attempts_idx and the policy of audit_log of 20270101120000, and audit_entries of 20270104120000 again;
--    drop column tv_settings.owner_channel.
-- 5. Names: drop the two triggers and private.has_visible_text.
-- 6. Drop the new functions of private.
```

The entries of `access.refused` stay in the audit, which shows them by their technical name. The implementation writes it in full for all tables and functions, runs it on a copy of the local database, and compares the catalog with the one before the migration.

### 3.9 Files

| File | New/changed | Why |
| --- | --- | --- |
| `supabase/migrations/20270106120000_blocked_attempts.sql` | new | FR-1 to FR-8, FR-11 |
| `src/types/database.ts` | generated | |
| `src/server/supabase/refusal.ts`, `server.ts`, `public.ts` | new, changed | FR-10 |
| `src/server/sales/service.ts` | changed | FR-9 |
| `src/server/invitations/{service,actions}.ts`, `src/app/invite/[token]/accept-invitation-form.tsx` | changed | FR-8, FR-11: accepting can now show an error on the name |
| `src/server/notices/{schema,service}.ts`, `src/components/attempt-notices-client.tsx`, `src/texts/notices.tsx` | changed | FR-6 |
| `src/server/audit/{schema,service,view}.ts`, `src/app/org/[orgId]/audit/page.tsx`, `src/texts/audit.ts` | changed | FR-7 |
| `src/lib/visible.ts`, `src/server/organizations/{schema,service}.ts`, `src/server/profile/service.ts`, `src/texts/messages.ts` | new, changed | FR-11 |
| `supabase/tests/attempts.test.sql`, `tests/visible-names.json`, `tests/server/supabase/refusal.test.ts`, `tests/lib/visible.test.ts` | new | §5 |
| `tests/server/{notices,audit,sales,invitations,organizations,profile}/` | changed | §5.4 |
| `supabase/tests/*.sql` | changed | §5.2 |
| `README.md`, `docs/PROJECT_BRIEF.md` | changed | FR-12 |

## 4. Acceptance criteria (story numbering)

| AC | Covered by | Verified by |
| --- | --- | --- |
| AC1, AC2 | FR-1, FR-2 | §5.1, §5.2, §5.3 |
| AC3 | FR-1, FR-2, FR-8 | §5.2, §5.5 |
| AC4, AC6, AC9 | FR-6, FR-7 | §5.3, §5.4, §5.5 |
| AC5 | FR-6, FR-7 | §5.3, §5.4 |
| AC7 | FR-4 | §5.1, §5.3 |
| AC8, AC13 | FR-5 | §5.3 |
| AC10 | FR-7 | §5.4, §5.5 |
| AC11 | FR-2, FR-3 | §5.1, §5.3 |
| AC12 | FR-1, FR-2 | §5.3, §5.5 |
| AC14 | FR-9, FR-10 | §5.4, §5.5 |
| AC15 | FR-11 | §5.3, §5.4 |
| AC16 | FR-6, FR-7, CON-1 | §5.4, §5.5 |
| AC17 | all | §5.6 |

## 5. Test plan

### 5.1 Through the API, before anything else
A script against the local Supabase, through Kong, with the real schema. It prints only statuses, lengths and true or false. If one of these fails, stop and bring it to the user.
- The script first creates what the seed does not have: a seller who also sells in a second organization, and rows in `audit_log`, `invitations`, `webhook_tokens` and `attempt_dismissals`. At the end, `supabase db reset`.
- Each row of §1.1, as that seller, on `goals`, `sales`, `invitations` and `audit_log` → as in the table. Before each pair, the script confirms that the seller cannot read the row: on a visible row, a filter that fails answers 400, which is not a leak. *(FR-2, FR-3)*
- For each table, the pairs "hidden row that matches" and "no row" → same status, headers (without the date) and body. *(AC11)*
- Id of a sale and of a return of another seller, and unknown ones; an organization that exists and one that does not → identical answers. *(AC7)*

### 5.2 Existing pgTAP tests
- Each file is one transaction, while in the app each call has its own. The helper `pg_temp.refused(sql)` therefore starts each statement clean: it empties `response.status`, `response.headers`, `app.direct_write`, `app.direct_call` and every `app.noted_*`, and moves the entries of `access.refused` two minutes back. The tests create their memberships one day back, because a member is only the author of entries that are not older than the membership. It is true when the statement raised nothing and `response.status` became 403. A first test shows that it is false for a permitted call right after a refused one.
- That nothing changed: a second helper compares a hash of all the tables, except the entries of `access.refused`, before and after.
- They replace `throws_ok(…, '42501', …)` only where a refusal became an answer. Signed-out callers and reads without a grant keep raising.
- No assertion is removed: the number of tests of each file does not go down.

### 5.3 `supabase/tests/attempts.test.sql`
- The catalog: every table of `public` has the grants, the three triggers and the three policies; every function that `authenticated` can call is in the list of §3.2 or in the one with reasons. *(AC2)*
- Every function of the list as seller and as someone outside, and the three operations on every table → refused, one entry, with the right target and `by`. On `goal_versions` and `attempt_dismissals`, which no client can read, a change or deletion with a filter raises `42501` and leaves no entry (known limit of the story), so only the insert is recorded. Two more leave no entry: inserting an organization, and a change or deletion by someone outside (D17). `record_sale`, `dashboard` and `tv` refuse a seller only without the permissions, so the test removes them first. *(AC1, AC2)*
- On a new connection, a reading as a seller never runs `note_hidden`: the test reads the text of each policy, and the script of §5.1 measures it. *(NFR-1)*
- Each barrier alone, with the other dropped inside the test → still refused. *(R1)*
- Two organizations, hidden and visible rows, by id, by organization, and filters joined by `or`; the plan keeps the simple comparisons before the policy in every table. *(AC11, R1b)*
- Limits of a minute, for an action and for a person; a failing `write_audit` → refused, nothing raised. *(AC8, AC13)*
- Who gets the notice and the announcement, for each role; the manager does not find their own, in the function and in the table. *(AC4, AC5, AC6)*
- Someone outside who joins later stays outside in the old entries, also of the TV link. *(AC5)*
- Names, a sale in an organization with a blank name, and a direct write with an invisible name → 403 and recorded. *(AC2, AC15)*
- `anon` can execute none of the new functions.

### 5.4 Unit tests
- `refusal.ts`: body null, empty, `[]` and one row of nulls → error with the code; other answers untouched, also a 403 without the header. *(AC14)*
- Sales services without the permission → message, no call. Invitations → functions.
- Notices and audit in both languages; a sentence for every target; subject, filter and link of the notice. *(AC9, AC10, AC16)*
- `hasVisibleText` with the examples. *(AC15)*

### 5.5 In the browser
Production build, port 3123, as owner, manager and seller, in both languages and themes, at 360, 1024 and 1440 px.
- A call with the session of a seller → the notice appears to the owner and the manager without reloading. One of the manager → only to the owner.
- The whole app used by every role, also someone who owns one organization and sells in another → no new entry of `access.refused`. *(AC3, AC12)*
- Permission removed with the sale form open → message, no entry. *(AC14)*

### 5.6 Commands
`npm run lint`, `typecheck`, `npm test`, `build`, `supabase db reset`, `test:db`, `test:parity`. The migration also over a seeded database of the previous version, and the rollback (§3.8).

### 5.7 Manual (user)
Open the app as owner in one browser and as manager in another. With the commands that the delivery gives, call the database as a seller to create a product and to change a goal: both get the notice. Repeat as the manager: only the owner gets it, and the manager does not find it in the audit. Open the audit from the notice. Create and revoke an invitation, record and cancel a sale: no new notice. Try to save a name made only of invisible characters.

## 6. Risks and points of attention

- Story R1 to R5.
- **A new table or function** must follow §3.2 or §3.3. The test of the catalog fails until it does, and the README says so.
- **Planner:** the cost of `note_hidden` only matters while a direct write runs, but Postgres also counts it when it plans readings. §5.1 compares the time and the estimated cost of the pages' queries before and after, also with 24,000 sales in a throwaway copy, and always on a new connection: after a direct write the settings exist, and a mistake like the one of C14 does not show. If one gets slower, lower the cost, which only has to be above the one of the comparisons.
- **Remote project:** the user applies the migration. Nothing to configure. The migration and the app go together: first the migration, and the deploy right after it. In between, the app of before gets no notices, cannot create invitations, and would show success for a refused call. Nothing is published yet, so today this affects nobody.
- **Two calls at once** by the same person that reach two organizations can block each other. Postgres ends one of the waits, one record is lost, and both calls are refused.
- **The time limit of a call** (8 s) is not caught. A direct write that takes longer gives another error and leaves no record. 20,000 hidden rows took 1.0 s.

## 7. Out of scope

Story §6.

## 8. Critique resolution

**Round 1** (BLOCKED, 3.6)
- C1 → fixed: §3.3 has the bodies, without hyphens in the setting, and `note_organization` and `note_hidden` never raise. Run on a copy of the real schema (§1.1).
- C2 → fixed: "Grants" in §3.1, §5.3. Run too: `anon` cannot execute the new `create_product`.
- C3 → fixed: §5.2.
- C4 → fixed: §3.7, §5.3.
- C5 → fixed: §3.4, with one line for the organization and the sentence of the audit below.
- C6 → fixed: §3.2. C7 → fixed: §3.8. C8 → fixed: §3.6, §3.9. C9 → fixed: §3.7. C12 → fixed: §3.7.
- C10 → fixed in the text: §3.1, §3.3, §6.
- C11 → fixed: cost 100, measured in §1.1; §6.
- C13 → fixed: §6.

**Round 2** (BLOCKED, 4.0; C1 to C13 solved)
- C14 → fixed: §3.3, with the correction that the critique tried; §5.1, §5.3, §6.
- C15 → fixed: `note_hidden` leaves early, §1.1, §6.
- C16, C17 → fixed: §3.4. C18 → fixed: §5.2, §5.3.

**Round 3** (APPROVED, 4.6; C14 to C18 solved)
- C19 → fixed: §5.1, §5.3. C20 → fixed: §1.1. C21 → fixed: §3.9.
