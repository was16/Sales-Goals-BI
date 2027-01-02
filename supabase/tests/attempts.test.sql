-- Every refusal by role or permission: refused, recorded in the organization of the data, and told to
-- the right people. Also the names without a visible character.
begin;
create extension if not exists pgtap with schema extensions;
select plan(426);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
-- Every call of the app has its own transaction, and here all of them share one. So each statement
-- starts clean: without the answer of the one before, and with its attempts two minutes older.
create function pg_temp.start_clean() returns void language sql security definer as $$
  select set_config(s, '', true) from unnest(array['response.status', 'response.headers', 'app.direct_write', 'app.direct_call']) s;
  select set_config('app.noted_' || replace(o.id::text, '-', ''), '', true) from public.organizations o;
  update public.audit_log set created_at = created_at - interval '2 minutes' where action = 'access.refused';
$$;
-- Changes when any table does. The attempts do not count.
create function pg_temp.data() returns text language plpgsql security definer as $$
declare
  hash text;
  hashes text := '';
  t text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1 loop
    execute format('select sum(hashtextextended(r::text, 0))::text from public.%I r', t)
      || case t when 'audit_log' then ' where r.action <> ''access.refused''' else '' end into hash;
    hashes := hashes || coalesce(hash, '-');
  end loop;
  return hashes;
end;
$$;
-- Whether the statement raised nothing, answered with a refusal, and changed nothing.
create function pg_temp.refused(statement text, code text default '42501') returns boolean language plpgsql as $$
declare
  before text := pg_temp.data();
begin
  perform pg_temp.start_clean();
  execute statement;
  return current_setting('response.status') = case code when '42501' then '403' else '400' end
    and current_setting('response.headers') = format('[{"x-refusal":"%s"}]', code)
    and pg_temp.data() = before;
exception when others then
  raise warning '% raised %: %', statement, sqlstate, sqlerrm;
  return false;
end;
$$;

-- What was recorded by the last statement: who it was, and what they tried, in which organization.
create function pg_temp.recorded() returns text language sql security definer as $$
  select coalesce(string_agg(concat_ws(' ', o.name, l.payload ->> 'by', l.payload ->> 'target', l.payload ->> 'operation'), ', ' order by o.name), 'nothing')
  from public.audit_log l join public.organizations o on o.id = l.organization_id
  where l.action = 'access.refused' and l.created_at = now();
$$;
-- Both at once. For example, 'Org A seller goals update'.
create function pg_temp.attempt(statement text, code text default '42501') returns text language plpgsql as $$
begin
  return case when pg_temp.refused(statement, code) then pg_temp.recorded() else 'not refused' end;
end;
$$;

-- CI has no Realtime service, so the announcements go to a table.
create temp table sent (channel uuid);
create or replace function private.send_to_managers(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent values (send_to_managers.channel);
$$;
create or replace function private.send_to_tv(channel uuid) returns void language sql as '';

-- People and data ------------------------------------------------------------
-- Tess sells in both organizations. Nobody has the outsider as a member, for now.
create function pg_temp.id(name text) returns uuid language sql immutable as $$
  select md5(name)::uuid;
$$;
insert into auth.users (id, email, email_confirmed_at)
select pg_temp.id(name), lower(name) || '@a.example', now()
from unnest(array['Olga', 'Marta', 'Mauro', 'Ana', 'Tess', 'Oscar', 'Outsider']) name;
insert into public.organizations (id, name, currency, time_zone) values
  (pg_temp.id('A'), 'Org A', 'BRL', 'UTC'), (pg_temp.id('B'), 'Org B', 'USD', 'UTC');
-- One day back, because a member is only the author of entries that are not older than the membership.
insert into public.memberships (id, organization_id, user_id, role, display_name, created_at)
select pg_temp.id(person || ' in ' || org), pg_temp.id(org), pg_temp.id(person), role::public.member_role, person, now() - interval '1 day'
from (values ('A', 'Olga', 'owner'), ('A', 'Marta', 'manager'), ('A', 'Mauro', 'manager'), ('A', 'Ana', 'seller'), ('A', 'Tess', 'seller'),
  ('B', 'Oscar', 'owner'), ('B', 'Tess', 'seller')) v (org, person, role);

-- One row of someone else in every table, in both organizations.
create temp table orgs as select org, pg_temp.id(org) as id, pg_temp.id(owner || ' in ' || org) as owner_id, pg_temp.id(owner) as owner_user, pg_temp.id(seller || ' in ' || org) as seller_id
from (values ('A', 'Olga', 'Ana'), ('B', 'Oscar', 'Ben')) v (org, owner, seller);
insert into auth.users (id, email, email_confirmed_at) values (pg_temp.id('Ben'), 'ben@b.example', now());
insert into public.memberships (id, organization_id, user_id, role, display_name, created_at) values (pg_temp.id('Ben in B'), pg_temp.id('B'), pg_temp.id('Ben'), 'seller', 'Ben', now() - interval '1 day');
insert into public.products (id, organization_id, name, code, price) select pg_temp.id('product ' || org), id, 'Product', 'CODE', 50 from orgs;
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on) select pg_temp.id('sale ' || org), id, 1, seller_id, 100, current_date from orgs;
update public.organizations set sale_count = 1 where id in (select id from orgs);
insert into public.sale_items (id, organization_id, sale_id, position, product_id, name, code, list_price, price) select pg_temp.id('line ' || org), id, pg_temp.id('sale ' || org), 1, pg_temp.id('product ' || org), 'Line', 'CODE', 50, 100 from orgs;
insert into public.sale_returns (id, organization_id, sale_id, amount, returned_on) select pg_temp.id('return ' || org), id, pg_temp.id('sale ' || org), 10, current_date from orgs;
insert into public.sale_return_items (organization_id, return_id, sale_item_id) select id, pg_temp.id('return ' || org), pg_temp.id('line ' || org) from orgs;
insert into public.goals (id, organization_id, period, target_amount) select pg_temp.id('goal ' || org), id, '2099-01-01', 1000 from orgs;
insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from) select id, '2099-12-31', 'Date', 'day_off', false, '2020-01-01' from orgs;
insert into public.invitations (id, organization_id, email, role, token_hash, invited_by) select pg_temp.id('invitation ' || org), id, 'x@x.example', 'seller', private.hash_token(org), owner_user from orgs;
insert into public.webhook_tokens (id, organization_id, label, token_hash) select pg_temp.id('token ' || org), id, 'Token', private.hash_token('token ' || org) from orgs;
insert into public.attempt_dismissals (member_id, organization_id, dismissed_until) select owner_id, id, '2020-01-01' from orgs;
insert into public.audit_log (id, organization_id, actor_id, action, entity, entity_id, payload) select pg_temp.id('entry ' || org), id, owner_user, 'test.done', 'test', id, '{}' from orgs;
update public.tv_settings set token_hash = private.hash_token('tv-a'), link_created_at = now() where organization_id = pg_temp.id('A');
-- With them, a seller can use the dashboard, TV mode and the sales.
create temp table lost_permissions as select * from public.seller_permissions;
delete from public.seller_permissions;
grant select on orgs, sent to public;

-- The helpers ----------------------------------------------------------------
select pg_temp.act_as(pg_temp.id('Marta'));
select ok(pg_temp.refused(format('select public.create_webhook_token(%L, ''Mine'', %L)', pg_temp.id('A'), repeat('c', 64))), 'the helper finds a refusal');
select ok(not pg_temp.refused(format('select public.get_time_zone(%L)', pg_temp.id('A'))), 'and not in a permitted call right after it');
select ok(not pg_temp.refused('select 1 / 0'), 'nor in an error');
select is(current_setting('response.status'), '', 'a permitted call has no status');

-- The catalog ----------------------------------------------------------------
reset role;
create function pg_temp.tables() returns table (name text, org_column text) language sql as $$
  select c.relname::text, case c.relname when 'organizations' then 'id' else 'organization_id' end
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') order by 1;
$$;
select is((select count(*) from pg_temp.tables()), 18::bigint, 'there are 18 tables');
select is_empty(
  $$ select t.name, p from pg_temp.tables() t cross join unnest(array['insert', 'update', 'delete']) p
     where not has_table_privilege('authenticated', format('public.%I', t.name), p) $$,
  'a direct write starts in every table, so that it can be recorded');
select is_empty(
  $$ select t.name, v.trigger from pg_temp.tables() t
     cross join (values
       ('refuse_call', 'BEFORE INSERT OR DELETE OR UPDATE ON public.%I FOR EACH STATEMENT WHEN ((CURRENT_USER = ''authenticated''::name)) EXECUTE FUNCTION private.refuse_write()'),
       ('refuse_row', 'BEFORE INSERT OR DELETE OR UPDATE ON public.%I FOR EACH ROW WHEN ((CURRENT_USER = ''authenticated''::name)) EXECUTE FUNCTION private.refuse_row(%L)'),
       ('never_deleted', 'AFTER DELETE ON public.%I FOR EACH ROW WHEN ((CURRENT_USER = ''authenticated''::name)) EXECUTE FUNCTION private.never_deleted()')
     ) v (trigger, definition)
     where not exists (
       select 1 from pg_trigger g
       where g.tgrelid = format('public.%I', t.name)::regclass and g.tgname = v.trigger and g.tgenabled = 'O'
         and pg_get_triggerdef(g.oid) = 'CREATE TRIGGER ' || v.trigger || ' ' || format(v.definition, t.name, t.org_column)) $$,
  'every table has the three triggers');
select is_empty(
  $$ select t.name, v.policy from pg_temp.tables() t
     cross join (values
       -- The coalesce is what keeps a normal reading from running note_hidden on a new connection.
       ('Direct writes note hidden rows', 'SELECT', '((COALESCE(current_setting(''app.direct_write''::text, true), ''''::text) = ''%1$s''::text) AND private.note_hidden(%2$s))', null),
       ('Nobody changes rows directly', 'UPDATE', 'private.is_member(%2$s)', 'false'),
       ('Direct deletions reach a trigger', 'DELETE', 'private.is_member(%2$s)', null)
     ) v (policy, command, condition, new_rows)
     where not exists (
       select 1 from pg_policies p
       where p.schemaname = 'public' and p.tablename = t.name and p.policyname = v.policy and p.cmd = v.command
         and p.permissive = 'PERMISSIVE' and p.roles = '{authenticated}'
         and p.qual = format(v.condition, t.name, t.org_column) and p.with_check is not distinct from v.new_rows) $$,
  'every table has the three policies');
select is_empty(
  $$ select tablename, policyname from pg_policies
     where schemaname = 'public' and cmd <> 'SELECT' and policyname not in ('Nobody changes rows directly', 'Direct deletions reach a trigger') $$,
  'and no other policy lets anyone write');

-- A new function goes to one of the two lists.
create temp table refusing (name text, call text);
insert into refusing values
  ('add_calendar_date', $$ select public.add_calendar_date(%L, '2099-06-01', 'X', 'day_off', false) $$),
  ('audit_entries', $$ select * from public.audit_entries(%L, 10) $$),
  ('cancel_return', $$ select public.cancel_return(%L, pg_temp.id('return A')) $$),
  ('cancel_sale', $$ select public.cancel_sale(%L, pg_temp.id('sale A')) $$),
  ('create_invitation', $$ select public.create_invitation(%L, 'new@x.example', 'seller', repeat('c', 64)) $$),
  ('create_product', $$ select public.create_product(%L, 'X', 1) $$),
  ('create_tv_link', $$ select public.create_tv_link(%L, repeat('c', 64)) $$),
  ('create_webhook_token', $$ select public.create_webhook_token(%L, 'Mine', repeat('c', 64)) $$),
  ('dashboard', $$ select public.dashboard(%L) $$),
  ('dismiss_attempts', $$ select public.dismiss_attempts(%L, pg_temp.id('entry A')) $$),
  ('end_tv_link', $$ select public.end_tv_link(%L) $$),
  ('get_company_details', $$ select * from public.get_company_details(%L) $$),
  ('get_time_zone', $$ select public.get_time_zone(%L) $$),
  ('record_sale', $$ select public.record_sale(%L, '[]') $$),
  ('remove_calendar_date', $$ select public.remove_calendar_date(%L, gen_random_uuid()) $$),
  ('return_sale', $$ select public.return_sale(%L, pg_temp.id('sale A'), 1) $$),
  ('revoke_invitation', $$ select public.revoke_invitation(%L, pg_temp.id('invitation A')) $$),
  ('revoke_webhook_token', $$ select public.revoke_webhook_token(%L, pg_temp.id('token A')) $$),
  ('set_company_details', $$ select public.set_company_details(%L, 'Mine', '', '', '', '', '') $$),
  ('set_currency', $$ select public.set_currency(%L, 'EUR') $$),
  ('set_goals', $$ select public.set_goals(%L, '2099-01-01', '[]') $$),
  ('set_product_archived', $$ select public.set_product_archived(%L, pg_temp.id('product A'), true) $$),
  ('set_seller_permissions', $$ select public.set_seller_permissions(%L, pg_temp.id('Ana in A'), '{record_sales}') $$),
  ('set_time_zone', $$ select public.set_time_zone(%L, 'Europe/Paris') $$),
  ('set_tv_settings', $$ select public.set_tv_settings(%L, true, true, true, 'net') $$),
  ('set_work_week', $$ select public.set_work_week(%L, '{1}') $$),
  ('tv', $$ select public.tv(%L, true, 'net') $$),
  ('update_product', $$ select public.update_product(%L, pg_temp.id('product A'), 'X', 1, 'X') $$);
grant select on refusing to public;
create temp table without_attempts (name text, reason text);
insert into without_attempts values
  ('tv_by_link', 'records its own attempts'),
  ('accept_invitation', 'needs no role'),
  ('preview_invitation', 'needs no role'),
  ('create_organization', 'needs no role'),
  ('current_day', 'answers with nothing'),
  ('current_month', 'answers with nothing'),
  ('sales_total', 'answers with nothing'),
  ('attempts', 'answers with nothing'),
  ('set_my_name', 'refuses only without a session');
select results_eq(
  $$ select p.proname::text collate "default" from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') order by 1 $$,
  $$ select name from (select name from refusing union all select name from without_attempts) v order by 1 $$,
  'every function for signed-in people records its refusals, or has a reason not to');
select is_empty(
  $$ select r.name from refusing r
     where not exists (
       select 1 from pg_proc outer_one join pg_proc inner_one
         on inner_one.proname = outer_one.proname and inner_one.proargtypes = outer_one.proargtypes and inner_one.proargnames = outer_one.proargnames
         and pg_get_function_result(inner_one.oid) = pg_get_function_result(outer_one.oid)
       where outer_one.proname = r.name and outer_one.pronamespace = 'public'::regnamespace and inner_one.pronamespace = 'private'::regnamespace
         and outer_one.provolatile = 'v' and not has_function_privilege('authenticated', inner_one.oid, 'execute')) $$,
  'the public one can record, and nobody can call the one behind it');
select results_eq(
  $$ select p.proname::text collate "default" from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in (select name from refusing) and p.provolatile = 's' order by 1 $$,
  array['audit_entries', 'dashboard', 'get_company_details', 'get_time_zone', 'tv'],
  'the ones that only read still see one moment');
select results_eq(
  $$ select p.proname::text collate "default" from pg_proc p where p.pronamespace = 'private'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') order by 1 $$,
  array['can', 'can_read_entry', 'has_role', 'is_member', 'is_self', 'note_hidden', 'note_organization', 'refuse'],
  'signed-in people only execute what the triggers and the policies need');
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')
       and p.proname not in ('record_webhook_sale', 'tv_by_link') $$,
  'and signed-out callers execute none of the new functions');

-- Every function -------------------------------------------------------------
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format(call, pg_temp.id('A'))), 'Org A seller ' || name, 'a seller cannot call ' || name) from refusing;
select pg_temp.act_as(pg_temp.id('Outsider'));
select is(pg_temp.attempt(format(call, pg_temp.id('A'))), 'Org A outsider ' || name, 'someone outside cannot call ' || name) from refusing;
select is(pg_temp.attempt(format(call, pg_temp.id('Nothing'))), 'nothing', 'nor for an organization that does not exist: ' || name) from refusing;
select pg_temp.act_as(pg_temp.id('Marta'));
select is(pg_temp.attempt(format(call, pg_temp.id('A'))), 'Org A manager ' || name, 'a manager cannot call ' || name) from refusing
where name in ('create_invitation', 'revoke_invitation', 'create_webhook_token', 'revoke_webhook_token');
select pg_temp.act_as(pg_temp.id('Olga'));
select is(pg_temp.attempt(format(call, pg_temp.id('B'))), 'Org B outsider ' || name, 'the owner of A cannot call it for B: ' || name) from refusing where name in ('create_product', 'dashboard');
select pg_temp.act_as(pg_temp.id('Ana'));
select results_eq(format('select * from public.get_company_details(%L)', pg_temp.id('A')), $$ values (null::text, null::text, null::text, null::text, null::text, null::text) $$, 'a refusal of the details is one row without them');
select is_empty(format('select * from public.audit_entries(%L, 10)', pg_temp.id('A')), 'and one of the log has no rows');
select is(public.get_time_zone(pg_temp.id('A')), null, 'the others give null');

-- Sales of someone else ------------------------------------------------------
reset role;
insert into public.seller_permissions (organization_id, seller_id, permission)
select pg_temp.id('A'), m.id, p from public.memberships m cross join unnest('{record_sales,cancel_sales,return_sales}'::public.seller_permission[]) p
where m.organization_id = pg_temp.id('A') and m.role = 'seller';
select pg_temp.act_as(pg_temp.id('Tess'));
select is(pg_temp.attempt(format(call, pg_temp.id('A'), pg_temp.id(kind || ' A')), 'SG008'), 'Org A seller ' || name, name || ': the ' || kind || ' of a colleague is not found, and recorded')
from (values ('cancel_sale', 'sale', 'select public.cancel_sale(%L, %L)'), ('return_sale', 'sale', 'select public.return_sale(%L, %L, 1)'), ('cancel_return', 'return', 'select public.cancel_return(%L, %L)')) v (name, kind, call);
select is(pg_temp.attempt(format(call, pg_temp.id('A'), pg_temp.id(target)), 'SG008'), 'nothing', name || ': ' || target || ' is not found either, and not recorded')
from (values ('cancel_sale', 'select public.cancel_sale(%L, %L)'), ('return_sale', 'select public.return_sale(%L, %L, 1)'), ('cancel_return', 'select public.cancel_return(%L, %L)')) v (name, call)
cross join (values ('unknown'), ('sale B'), ('return B')) t (target);
select pg_temp.act_as(pg_temp.id('Olga'));
select is(pg_temp.attempt(format('select public.cancel_sale(%L, %L)', pg_temp.id('A'), pg_temp.id('unknown')), 'SG008'), 'nothing', 'an owner only finds an unknown id');

-- Every table ----------------------------------------------------------------
-- As 'update public.goals set organization_id = … where organization_id = …'.
create function pg_temp.direct(operation text, name text, org text, filter text default '') returns text language sql as $$
  select case operation
    when 'insert' then format('insert into public.%I (%I) values (%L)', name, c, pg_temp.id(org))
    when 'update' then format('update public.%I set %I = %L where %I = %L %s', name, c, pg_temp.id(org), c, pg_temp.id(org), filter)
    when 'delete' then format('delete from public.%I where %I = %L %s', name, c, pg_temp.id(org), filter)
  end
  from (select case name when 'organizations' then 'id' else 'organization_id' end as c) v;
$$;
create function pg_temp.operations() returns table (name text, operation text, filters boolean) language sql as $$
  -- No client reads these two, so a filter is refused before the triggers.
  select t.name, o, o = 'insert' or t.name not in ('goal_versions', 'attempt_dismissals')
  from pg_temp.tables() t cross join unnest(array['insert', 'update', 'delete']) o;
$$;
select pg_temp.act_as(pg_temp.id('Ana'));
-- Nobody knows the organization of a new one.
select is(pg_temp.attempt(pg_temp.direct(operation, name, 'A')), case when name = 'organizations' and operation = 'insert' then 'nothing' else format('Org A seller %s %s', name, operation) end, format('a seller: %s in %s', operation, name))
from pg_temp.operations() where filters;
select pg_temp.start_clean();
select throws_ok(pg_temp.direct(operation, name, 'A'), '42501', null, format('a seller: %s in %s, with a filter', operation, name)) from pg_temp.operations() where not filters;
select is(pg_temp.recorded(), 'nothing', 'which leaves no entry');
select pg_temp.act_as(pg_temp.id('Outsider'));
select is(pg_temp.attempt(pg_temp.direct(operation, name, 'A')), case when name <> 'organizations' and operation = 'insert' then format('Org A outsider %s insert', name) else 'nothing' end, format('someone outside: %s in %s', operation, name))
from pg_temp.operations() where filters;
select pg_temp.start_clean();
select throws_ok(pg_temp.direct(operation, name, 'A'), '42501', null, format('someone outside: %s in %s, with a filter', operation, name)) from pg_temp.operations() where not filters;
select is(pg_temp.recorded(), 'nothing', 'which leaves no entry either');
select pg_temp.act_as(pg_temp.id('Olga'));
select is(pg_temp.attempt(pg_temp.direct('update', name, 'A')), format('Org A owner %s update', name), 'not even the owner changes ' || name) from unnest(array['goals', 'memberships', 'organizations']) name;
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format($$ insert into public.products (organization_id, name, code, price) values (%L, 'X', 'CODE', 1) on conflict (id) do update set price = 1 $$, pg_temp.id('A'))), 'Org A seller products update', 'an insert that can change a row is recorded as a change');
select is(pg_temp.attempt($$ insert into public.products (name, code, price) values ('X', 'X', 1) $$), 'nothing', 'a new row without an organization has nowhere to be recorded');
select is(pg_temp.attempt(pg_temp.direct('insert', 'products', 'Nothing')), 'nothing', 'nor one with an organization that does not exist');

-- Each barrier alone ---------------------------------------------------------
-- Changes the schema, tries every operation as the person, and undoes all of it. Gives what was not refused.
create function pg_temp.tried_after(change text, person text, needs_answer boolean) returns text[] language plpgsql as $$
declare
  passed text[] := '{}';
  target record;
  statement text;
  before text := pg_temp.data();
begin
  begin
    for target in select * from pg_temp.tables() loop
      execute format(change, target.name);
    end loop;
    perform pg_temp.act_as(pg_temp.id(person));
    for target in select t.name, t.org_column, o.operation from pg_temp.tables() t cross join unnest(array['insert', 'update', 'delete']) o (operation) loop
      -- Without a filter, so that they also reach the tables that nobody reads.
      statement := case target.operation
        when 'insert' then format('insert into public.%I (%I) values (%L)', target.name, target.org_column, pg_temp.id('A'))
        when 'update' then format('update public.%I set %I = %L', target.name, target.org_column, pg_temp.id('A'))
        else format('delete from public.%I', target.name)
      end;
      perform pg_temp.start_clean();
      begin
        execute statement;
        if not needs_answer or current_setting('response.status') <> '403' then
          passed := passed || (target.name || ' ' || target.operation);
        end if;
      -- A product that was sold stops at its foreign key, before the last trigger.
      exception when insufficient_privilege or foreign_key_violation then
        if needs_answer then
          passed := passed || (target.name || ' raised ' || target.operation);
        end if;
      end;
    end loop;
    if pg_temp.data() <> before then
      passed := passed || 'something changed'::text;
    end if;
    raise exception 'undo' using errcode = 'P0001';
  exception when sqlstate 'P0001' then
    null;
  end;
  return passed;
end;
$$;
reset role;
select is(pg_temp.tried_after('drop trigger refuse_call on public.%1$I; drop trigger refuse_row on public.%1$I', person, false), '{}', 'without the triggers, everything still raises an error for ' || person)
from unnest(array['Ana', 'Olga']) person;
select is(pg_temp.tried_after('drop policy "Nobody changes rows directly" on public.%1$I; drop policy "Direct deletions reach a trigger" on public.%1$I; drop trigger never_deleted on public.%1$I;
  create policy "Anyone writes" on public.%1$I to authenticated using (true) with check (true)', person, true), '{}', 'with policies that let everything pass, the triggers still refuse it to ' || person)
from unnest(array['Ana', 'Olga']) person;

-- The organization of the data -----------------------------------------------
select pg_temp.act_as(pg_temp.id('Tess'));
select is_empty(format('select 1 from public.goals where id in (%L, %L)', pg_temp.id('goal A'), pg_temp.id('goal B')), 'Tess sells in both, and reads no goal');
select is(pg_temp.attempt(format('%s where %s', start, replace(filter, '$', name || ' '))), wanted, format('%s, by %s', start, filter))
from (values ('goal', 'goals', 'target_amount = 1'), ('sale', 'sales', 'amount = 1'), ('invitation', 'invitations', $$role = 'manager'$$), ('entry', 'audit_log', $$action = 'x'$$)) t (name, tbl, change)
cross join lateral (values ('update', format('update public.%s set %s', tbl, change)), ('delete', 'delete from public.' || tbl)) s (operation, start)
cross join lateral (values
  (format('id = pg_temp.id(''$A'')'), 'Org A seller ' || tbl || ' ' || operation),
  ('id = pg_temp.id(''$B'')', 'Org B seller ' || tbl || ' ' || operation),
  ('organization_id = pg_temp.id(''B'')', 'Org B seller ' || tbl || ' ' || operation),
  ('id = pg_temp.id(''$B'') or id = pg_temp.id(''$C'')', 'Org B seller ' || tbl || ' ' || operation),
  ('id = pg_temp.id(''$A'') or id = pg_temp.id(''$B'')', 'Org A seller ' || tbl || ' ' || operation || ', Org B seller ' || tbl || ' ' || operation),
  ('id = pg_temp.id(''$C'')', 'nothing')
) f (filter, wanted);
select is(pg_temp.attempt($$ update public.goals set target_amount = 1 where target_amount = 0.01 $$), 'Org A seller goals update, Org B seller goals update', 'by an amount, every organization with hidden rows');
select is(pg_temp.attempt(format($$ update public.goals set target_amount = 1 where target_amount = 0.01 and organization_id = %L $$, pg_temp.id('B'))), 'Org B seller goals update', 'that passes the simple comparisons');
select is(pg_temp.attempt($$ update public.invitations set role = 'manager' where email like 'nobody%' $$), 'Org A seller invitations update, Org B seller invitations update', 'and so by a part of a text');
select is(pg_temp.attempt(format($$ update public.invitations set role = 'manager' where id = %L and email like 'a\' $$, pg_temp.id('invitation A'))), 'Org A seller invitations update', 'a filter that would fail does not run over a hidden row');
select is(pg_temp.attempt(format('update public.memberships set display_name = ''Mine'' where id = %L', pg_temp.id('Tess in B'))), 'Org B seller memberships update', 'a row that the person reads');
select is(pg_temp.attempt(format('update public.sale_returns set amount = 1 where id = %L', pg_temp.id('return A'))), 'Org A seller sale_returns update', 'a policy that reads another table only notes the one of the call');

-- The comparison with the organization, before the policy.
create function pg_temp.plan_of(statement text) returns text language plpgsql as $$
declare
  line text;
  lines text := '';
begin
  for line in execute 'explain (costs off) ' || statement loop
    lines := lines || line || E'\n';
  end loop;
  return lines;
end;
$$;
select ok(strpos(plan, 'note_hidden') > 0 and strpos(plan, pg_temp.id('A')::text) between 1 and strpos(plan, 'note_hidden'), name || ': the simple comparison runs before the policy')
from (select name, pg_temp.plan_of(pg_temp.direct('update', name, 'A')) as plan from pg_temp.operations() where filters and operation = 'update') v;

-- What is not an attempt -----------------------------------------------------
select pg_temp.start_clean();
select is_empty('select id from public.goals', 'reading a table only hides');
select throws_ok('select token_hash from public.webhook_tokens', '42501', null, 'a column that nobody reads stays refused');
select is(public.current_day(pg_temp.id('B')), current_date, 'her other organization');
select is(pg_temp.recorded(), 'nothing', 'none of them is an attempt');
select pg_temp.act_as(pg_temp.id('Olga'));
select throws_ok(format($$ select public.set_goals(%L, '2020-01-01', '[]') $$, pg_temp.id('A')), 'SG003', null, 'a closed month');
select throws_ok(format($$ select public.set_currency(%L, 'EUR') $$, pg_temp.id('A')), 'SG006', null, 'a currency that is locked');
select throws_ok(format($$ select public.create_product(%L, 'X', -1) $$, pg_temp.id('A')), 'SG005', null, 'an invalid price');
select is(pg_temp.recorded(), 'nothing', 'nor is a rule that is the same for everyone');

-- Limits ---------------------------------------------------------------------
reset role;
create function pg_temp.entries(person text) returns bigint language sql security definer as $$
  select count(*) from public.audit_log where action = 'access.refused' and actor_id = pg_temp.id(person) and created_at = now();
$$;
create function pg_temp.call_as(name text) returns text language plpgsql as $$
begin
  perform set_config('response.status', '', true);
  execute (select format(r.call, pg_temp.id('A')) from refusing r where r.name = call_as.name);
  return current_setting('response.status');
end;
$$;
select pg_temp.act_as(pg_temp.id('Ana'));
select pg_temp.start_clean();
select is(pg_temp.call_as('create_product'), '403', 'an attempt');
select is(pg_temp.call_as('create_product'), '403', 'the same one is refused too');
select is(pg_temp.entries('Ana'), 1::bigint, 'and not recorded again');
select is(pg_temp.call_as('update_product'), '403', 'another one');
select is(pg_temp.entries('Ana'), 2::bigint, 'is recorded');
select is((select array_agg(distinct pg_temp.call_as(name)) from refusing where name not in ('cancel_sale', 'return_sale', 'cancel_return', 'record_sale')), array['403'], 'all the others are refused');
select is(pg_temp.entries('Ana'), 10::bigint, 'and only 10 a minute are recorded');
select pg_temp.act_as(pg_temp.id('Tess'));
select is(pg_temp.call_as('create_product'), '403', 'someone else');
select is(pg_temp.entries('Tess'), 1::bigint, 'has limits of their own');
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format('select public.create_product(%L, ''X'', 1)', pg_temp.id('A'))), 'Org A seller create_product', 'after a minute, it is recorded again');

-- What an entry has ----------------------------------------------------------
reset role;
select results_eq(
  format($$ select payload, entity, entity_id, actor_id from public.audit_log where action = 'access.refused' and created_at = now() and organization_id = %L $$, pg_temp.id('A')),
  format($$ values ('{"target": "create_product", "by": "seller"}'::jsonb, 'attempt', %L::uuid, %L::uuid) $$, pg_temp.id('A'), pg_temp.id('Ana')),
  'an entry has who and what, and nothing that was sent');

-- Who is told ----------------------------------------------------------------
create function pg_temp.told() returns text language sql security definer as $$
  select coalesce(string_agg(case s.channel when t.owner_channel then 'owner' when t.attempts_channel then 'managers' else '?' end || ' of ' || o.name, ', ' order by s.channel = t.attempts_channel), 'nobody')
  from sent s left join public.tv_settings t on s.channel in (t.owner_channel, t.attempts_channel) left join public.organizations o on o.id = t.organization_id;
$$;
-- The notice of each reader: how many, what was the last one, and by whom.
create function pg_temp.notices() returns text language plpgsql as $$
declare
  notices text[] := '{}';
  reader text;
  found text;
begin
  foreach reader in array array['Olga', 'Marta', 'Mauro', 'Ana', 'Oscar', 'Outsider'] loop
    perform pg_temp.act_as(pg_temp.id(reader));
    select string_agg(format('%s %s %s', a.recorded, a.author_kind, coalesce(a.author_name, '-')), '') into found from public.attempts() a where a.recorded > 0;
    if found is not null then notices := notices || (reader || ': ' || found); end if;
  end loop;
  perform set_config('role', 'none', true);
  return array_to_string(notices, ', ');
end;
$$;
create function pg_temp.told_about(person text, statement text, org text default 'A') returns text language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  delete from public.audit_log;
  delete from sent;
  perform pg_temp.act_as(pg_temp.id(person));
  perform pg_temp.start_clean();
  execute format(statement, pg_temp.id(org));
  perform set_config('role', 'none', true);
  return pg_temp.told();
end;
$$;
select is(pg_temp.told_about('Ana', 'select public.create_product(%L, ''X'', 1)'), 'owner of Org A, managers of Org A', 'a seller: the owner and the managers are told');
select is(pg_temp.notices(), 'Olga: 1 member Ana, Marta: 1 member Ana, Mauro: 1 member Ana', 'and get the notice');
select is(pg_temp.told_about('Outsider', 'select public.create_product(%L, ''X'', 1)'), 'owner of Org A, managers of Org A', 'someone outside: the same');
select is(pg_temp.notices(), 'Olga: 1 outsider -, Marta: 1 outsider -, Mauro: 1 outsider -', 'without a name');
select is(pg_temp.told_about('Marta', 'update public.products set price = 1 where organization_id = %L'), 'owner of Org A', 'a manager: only the owner is told');
select is(pg_temp.notices(), 'Olga: 1 member Marta', 'and gets the notice');
select is(pg_temp.told_about('Olga', 'update public.products set price = 1 where organization_id = %L'), 'nobody', 'the owner: nobody is told');
select is(pg_temp.notices(), '', 'nor gets a notice');
select is((select count(*) from public.audit_log where action = 'access.refused'), 1::bigint, 'but it is recorded');
select is(pg_temp.told_about('Oscar', 'select public.create_product(%L, ''X'', 1)'), 'owner of Org A, managers of Org A', 'the owner of another organization is someone outside');
select is(pg_temp.notices(), 'Olga: 1 outsider -, Marta: 1 outsider -, Mauro: 1 outsider -', 'also in the notice');

-- The TV link, with and without a person.
create function pg_temp.told_by_link(person text) returns text language plpgsql as $$
begin
  update public.tv_settings set last_refusal_at = null;
  return pg_temp.told_about(person, 'select public.tv_by_link(''tv-a'', true) where %L is not null');
end;
$$;
select is(pg_temp.told_by_link('Ana'), 'owner of Org A, managers of Org A', 'the TV link, by a seller');
select is(pg_temp.notices(), 'Olga: 1 member Ana, Marta: 1 member Ana, Mauro: 1 member Ana', 'has their name');
select is(pg_temp.told_by_link('Marta'), 'owner of Org A', 'by a manager, only the owner is told');
select is(pg_temp.notices(), 'Olga: 1 member Marta', 'and gets the notice');
select is(pg_temp.told_by_link('Olga'), 'nobody', 'by the owner, nobody is');
select is(pg_temp.told_by_link('Outsider'), 'owner of Org A, managers of Org A', 'by someone outside');
select is(pg_temp.notices(), 'Olga: 1 outsider -, Marta: 1 outsider -, Mauro: 1 outsider -', 'there is no name');
delete from public.audit_log;
delete from sent;
update public.tv_settings set last_refusal_at = null;
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select is(public.tv_by_link('tv-a', true), '{"status": "refused"}'::jsonb, 'nobody signed in: the answer of before');
reset role;
select is(pg_temp.told(), 'owner of Org A, managers of Org A', 'and everyone is told');
select is(pg_temp.notices(), 'Olga: 1 tv -, Marta: 1 tv -, Mauro: 1 tv -', 'about the TV link');

-- The own attempts of a manager ----------------------------------------------
delete from public.audit_log;
insert into public.audit_log (id, organization_id, actor_id, action, entity, entity_id, payload, created_at)
select pg_temp.id(v.id), pg_temp.id('A'), pg_temp.id(v.person), v.action, 'attempt', pg_temp.id('A'), v.payload::jsonb, now() - v.minutes * interval '1 minute'
from (values
  ('1', 'Ana', 'access.refused', '{"target": "create_product", "by": "seller"}', 6),
  ('2', 'Marta', 'access.refused', '{"target": "goals", "operation": "update", "by": "manager"}', 5),
  ('3', 'Marta', 'tv.amounts_refused', '{}', 4),
  ('4', 'Marta', 'goal.created', '{"seller_id": null}', 3),
  ('5', 'Outsider', 'access.refused', '{"target": "dashboard", "by": "outsider"}', 2),
  ('6', null, 'tv.amounts_refused', '{}', 1)
) v (id, person, action, payload, minutes);
create function pg_temp.ids(done_by text default null) returns text language sql as $$
  select string_agg(n::text, ' ' order by n) from generate_series(1, 9) n
  where pg_temp.id(n::text) in (select id from public.audit_entries(pg_temp.id('A'), 100, done_by => ids.done_by));
$$;
create function pg_temp.table_ids() returns text language sql as $$
  select string_agg(n::text, ' ' order by n) from generate_series(1, 9) n where pg_temp.id(n::text) in (select id from public.audit_log);
$$;
select pg_temp.act_as(pg_temp.id('Marta'));
select is(pg_temp.ids(), '1 4 5 6', 'a manager does not find their own attempts in the log');
select is(pg_temp.ids('' || pg_temp.id('Marta in A')), '4', 'not even by their name');
select is(pg_temp.table_ids(), '1 4 5 6', 'nor in the table');
select results_eq('select recorded, last_attempt, action, payload, author_kind from public.attempts()', format($$ values (3::bigint, %L::uuid, 'tv.amounts_refused', '{}'::jsonb, 'tv') $$, pg_temp.id('6')), 'nor in the notice, which has the last one');
select lives_ok(format('select public.dismiss_attempts(%L, %L)', pg_temp.id('A'), pg_temp.id('2')), 'dismissing up to their own');
select is((select recorded from public.attempts()), 3::bigint, 'does nothing');
select lives_ok(format('select public.dismiss_attempts(%L, %L)', pg_temp.id('A'), pg_temp.id('5')), 'dismissing up to one that they see');
select is((select recorded from public.attempts()), 1::bigint, 'leaves the later one');
select pg_temp.act_as(pg_temp.id('Mauro'));
select is(pg_temp.ids(), '1 2 3 4 5 6', 'another manager finds all');
select is((select recorded from public.attempts()), 3::bigint, 'without a notice of the ones of a manager');
select pg_temp.act_as(pg_temp.id('Olga'));
select is(pg_temp.ids(), '1 2 3 4 5 6', 'and so does the owner');
select is((select recorded from public.attempts()), 5::bigint, 'who gets a notice of all');
select is(pg_temp.ids('outsider'), '5', 'someone outside can be searched');
select is(pg_temp.ids('tv'), '6', 'and so can the link, without a person');
select is(pg_temp.table_ids(), '1 2 3 4 5 6', 'the table has all');
select is_empty(format('select 1 from public.audit_entries(%L, 100) e where strpos(e::text, %L) > 0', pg_temp.id('A'), pg_temp.id('Outsider')), 'nothing identifies who is outside');

-- Someone outside who joins --------------------------------------------------
reset role;
insert into public.audit_log (id, organization_id, actor_id, action, entity, entity_id, payload, created_at) values
  (pg_temp.id('7'), pg_temp.id('A'), pg_temp.id('Outsider'), 'tv.amounts_refused', 'tv_settings', pg_temp.id('A'), '{}', now() - interval '30 seconds');
insert into public.memberships (id, organization_id, user_id, role, display_name) values (pg_temp.id('Joined'), pg_temp.id('A'), pg_temp.id('Outsider'), 'manager', 'Joined');
select pg_temp.act_as(pg_temp.id('Olga'));
select is(pg_temp.ids('outsider'), '5 7', 'joining later gives no name to the old entries');
select is(pg_temp.ids('' || pg_temp.id('Joined')), null, 'nor are they found by it');
select results_eq(format('select author_kind, author_name from public.audit_entries(%L, 1)', pg_temp.id('A')), $$ values ('outsider', null::text) $$, 'also the one of the TV link');
select pg_temp.act_as(pg_temp.id('Mauro'));
select is((select recorded || ' ' || author_kind from public.attempts()), '4 outsider', 'which still counts for the other managers');
reset role;

-- Names ----------------------------------------------------------------------
-- The same as tests/visible-names.json. A unit test compares them.
create temp table names as select $names${
  "visible": [
    "José",
    "李雷",
    "Ana 🌻",
    "\u200bAna",
    "An\u2800a",
    "42",
    "..",
    "👩‍👩‍👧 Home"
  ],
  "invisible": [
    "  ",
    "\t\t",
    "\n \r",
    "\u00a0\u00a0",
    "\u00ad\u00ad",
    "\u034f\u034f",
    "\u061c\u061c",
    "\u115f\u1160",
    "\u1680\u1680",
    "\u17b4\u17b5",
    "\u180b\u180e",
    "\u2003\u2009",
    "\u200b\u200b",
    "\u200c\u200d\u200e\u200f",
    "\u2028\u2029",
    "\u202e\u202c",
    "\u2060\u2064",
    "\u2800\u2800",
    "\u3000\u3000",
    "\u3164\u3164",
    "\ufe0f\ufe0f",
    "\ufeff\ufeff",
    "\uffa0\uffa0",
    "\ufff9\ufffb",
    "\ud82f\udca0\ud82f\udca3",
    "\ud834\udd59\ud834\udd59",
    "\ud834\udd73\ud834\udd7a",
    "\udb40\udc20\udb40\udc7f",
    "\udb40\udd00\udb43\udfff",
    "\u200b \ufeff \u3164"
  ]
}$names$::jsonb as examples;
grant select on names to public;
select ok(private.has_visible_text(n), 'is visible: ' || to_json(n)) from names, jsonb_array_elements_text(examples -> 'visible') n;
select ok(not private.has_visible_text(n), 'is not visible: ' || n.value::text) from names, jsonb_array_elements(examples -> 'invisible') n (value) cross join lateral (select n.value #>> '{}') t (n);
select pg_temp.act_as(pg_temp.id('Olga'));
select throws_ok(format('select public.%s', call), 'SG045', 'The name needs a visible character', call)
from (values
  (E'set_my_name(\'\u200b\u200b\')'), (E'create_organization(\'\u200b\u200b\', \'Olga\', \'USD\', \'UTC\')'), (E'create_organization(\'New\', \'\u3164\u3164\', \'USD\', \'UTC\')'),
  (format(E'set_company_details(%L, \'\u2800\u2800\', \'\', \'\', \'\', \'\', \'\')', pg_temp.id('A')))
) v (call);
create function pg_temp.refused_name(name text, display_name text) returns text language plpgsql as $$
declare
  found text;
begin
  perform public.create_organization(name, display_name, 'USD', 'UTC');
  return null;
exception when sqlstate 'SG045' then
  get stacked diagnostics found = pg_exception_detail;
  return found;
end;
$$;
select is(pg_temp.refused_name(E'\u200b\u200b', 'Olga'), 'name', 'the detail says which name');
select is(pg_temp.refused_name('New', E'\u200b\u200b'), 'display_name', 'also the other one');
select lives_ok($$ select public.set_my_name('李雷') $$, 'a short name that is visible');
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format(E'update public.memberships set display_name = \'\u200b\u200b\' where id = %L', pg_temp.id('Ana in A'))), 'Org A seller memberships update', 'a direct write of an invisible name is an attempt like the others');
select is(pg_temp.attempt(E'insert into public.organizations (name) values (\'\u200b\u200b\')'), 'nothing', 'and so is a new organization');

-- An organization from before the rule goes on selling.
reset role;
alter table public.organizations disable trigger check_visible_name;
update public.organizations set name = E'\u200b\u200b' where id = pg_temp.id('A');
alter table public.organizations enable trigger check_visible_name;
select pg_temp.act_as(pg_temp.id('Ana'));
select lives_ok(format($$ select public.record_sale(%L, jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('product A'), 'price', 10))) $$, pg_temp.id('A')), 'with a blank name, an organization still records sales');
select pg_temp.act_as(pg_temp.id('Olga'));
select throws_ok(format(E'select public.set_company_details(%L, \'\u200b\u200b\', \'Legal\', \'\', \'\', \'\', \'\')', pg_temp.id('A')), 'SG045', null, 'its details wait for a visible one');
select lives_ok(format('select public.set_company_details(%L, ''Org A'', ''Legal'', '''', '''', '''', '''')', pg_temp.id('A')), 'and are saved with it');

-- Failures -------------------------------------------------------------------
reset role;
set local client_min_messages = error;
create or replace function private.send_to_managers(channel uuid) returns void language plpgsql
security definer set search_path = '' as $$ begin raise exception 'Realtime is down'; end; $$;
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format('select public.create_product(%L, ''X'', 1)', pg_temp.id('A'))), 'Org A seller create_product', 'without announcements, an attempt is refused and recorded');
reset role;
create or replace function private.write_audit(org_id uuid, action text, entity text, entity_id uuid, payload jsonb) returns void language plpgsql
security definer set search_path = '' as $$ begin raise exception 'The log is full'; end; $$;
select pg_temp.act_as(pg_temp.id('Ana'));
select is(pg_temp.attempt(format('select public.create_product(%L, ''X'', 1)', pg_temp.id('A'))), 'nothing', 'without the record, a function still refuses');
select is(pg_temp.attempt(pg_temp.direct(operation, 'goals', 'A')), 'nothing', 'and so does a table: ' || operation) from unnest(array['insert', 'update', 'delete']) operation;

reset role;
select * from finish();
rollback;
