-- The goals of a month, saved together, the rule of their total, and the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(100);

-- The demo --------------------------------------------------------------------
-- Before the data of this file.
select is_empty(
  $$ select 1 from public.goals group by organization_id, period
     having sum(target_amount) filter (where seller_id is not null) < sum(target_amount) filter (where seller_id is null) $$,
  'in the demo, no month has the sellers below the company');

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

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

-- First day of a month relative to Org A's current one, so that the tests pass on any date.
create function pg_temp.month(months_ahead int) returns date language sql security definer as $$
  select (private.month_at('America/Sao_Paulo', now()) + make_interval(months => months_ahead))::date;
$$;

-- CI has no Realtime service. The announcements go to a table, and everything before them is real.
create temp table sent (channel uuid);
create or replace function private.send_to_tv(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent values (send_to_tv.channel);
$$;

-- B has one seller, and C has none.
insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('a0000000-0000-0000-0000-000000000005', 'caio@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'seller@b.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC'),
  ('cccccccc-0000-0000-0000-000000000000', 'Org C', 'USD', 'America/Sao_Paulo');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004', 'seller', 'Bia'),
  ('a1000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000005', 'seller', 'Caio'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'seller', 'Seller B'),
  ('c1000000-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner');

-- Short names for the targets of the calls, and the changes as the API gets them:
--   pg_temp.list('company', 1000, 'ana', null)
create function pg_temp.id_of(target text) returns uuid language sql as $$
  select case target
    when 'ana' then 'a1000000-0000-0000-0000-000000000003'
    when 'bia' then 'a1000000-0000-0000-0000-000000000004'
    when 'caio' then 'a1000000-0000-0000-0000-000000000005'
    when 'owner' then 'a1000000-0000-0000-0000-000000000001'
    when 'manager' then 'a1000000-0000-0000-0000-000000000002'
    when 'seller of B' then 'b1000000-0000-0000-0000-000000000001'
  end::uuid;
$$;
create function pg_temp.list(variadic pairs text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('seller_id', pg_temp.id_of(pairs[i]), 'amount', pairs[i + 1]::numeric) order by i)
  from generate_series(1, cardinality(pairs), 2) i;
$$;
create function pg_temp.save(months_ahead int, variadic pairs text[]) returns void language sql as $$
  select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(months_ahead), pg_temp.list(variadic pairs));
$$;
-- The goals of a month of A, like "company 100.00, ana 60.00".
create function pg_temp.saved(months_ahead int) returns text language sql security definer as $$
  select coalesce(string_agg(coalesce(lower(m.display_name), 'company') || ' ' || g.target_amount, ', ' order by m.display_name nulls first), '')
  from public.goals g left join public.memberships m on m.id = g.seller_id
  where g.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and g.period = pg_temp.month(months_ahead);
$$;
create function pg_temp.entries() returns bigint language sql security definer as $$
  select count(*) from public.audit_log where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
$$;
-- How much is missing, from the detail of SG042. Null when the call is accepted.
create function pg_temp.missing(months_ahead int, variadic pairs text[]) returns text language plpgsql as $$
declare
  detail text;
begin
  perform pg_temp.save(months_ahead, variadic pairs);
  return null;
exception when sqlstate 'SG042' then
  get stacked diagnostics detail = pg_exception_detail;
  return detail;
end;
$$;

-- Months ---------------------------------------------------------------------
select is(private.month_at('America/Sao_Paulo', '2027-01-01 02:59:59+00'), '2026-12-01'::date, 'one second before local midnight is still December');
select is(private.month_at('America/Sao_Paulo', '2027-01-01 03:00:00+00'), '2027-01-01'::date, 'January starts at local midnight');

-- A valid month --------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.save(0, 'company', '100000', 'ana', '60000.50', 'bia', '50000') $$, 'owner saves a month');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select pg_temp.save(1, 'company', '110000', 'ana', '110000') $$, 'manager saves a future month');
select is(pg_temp.saved(0), 'company 100000.00, ana 60000.50, bia 50000.00', 'the goals of the month are saved');
select is(pg_temp.saved(1), 'company 110000.00, ana 110000.00', 'and so are the ones of the other month');
select set_eq(
  $$ select pg_temp.author(id), entity, payload from public.audit_log where action = 'goal.created' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'goal', jsonb_build_object('period', pg_temp.month(0), 'seller_id', null, 'currency', 'BRL', 'old_amount', null, 'new_amount', 100000)),
    ('a0000000-0000-0000-0000-000000000001', 'goal', jsonb_build_object('period', pg_temp.month(0), 'seller_id', pg_temp.id_of('ana'), 'currency', 'BRL', 'old_amount', null, 'new_amount', 60000.50)),
    ('a0000000-0000-0000-0000-000000000001', 'goal', jsonb_build_object('period', pg_temp.month(0), 'seller_id', pg_temp.id_of('bia'), 'currency', 'BRL', 'old_amount', null, 'new_amount', 50000)),
    ('a0000000-0000-0000-0000-000000000002', 'goal', jsonb_build_object('period', pg_temp.month(1), 'seller_id', null, 'currency', 'BRL', 'old_amount', null, 'new_amount', 110000)),
    ('a0000000-0000-0000-0000-000000000002', 'goal', jsonb_build_object('period', pg_temp.month(1), 'seller_id', pg_temp.id_of('ana'), 'currency', 'BRL', 'old_amount', null, 'new_amount', 110000)) $$,
  'each new goal is logged with its author, month, seller, currency and amounts');
select is(pg_temp.entries(), 5::bigint, 'with one entry each');
select is_empty(
  $$ select l.id from public.audit_log l where not exists (select 1 from public.goals g where g.id = l.entity_id) $$,
  'each entry points to its goal');

select lives_ok($$ select pg_temp.save(0, 'company', '100000.00', 'ana', '61000', 'bia', null, 'caio', '45000') $$, 'manager changes, removes, creates and repeats goals in one call');
select is(pg_temp.saved(0), 'company 100000.00, ana 61000.00, caio 45000.00', 'and the month has the result');
select set_eq(
  $$ select pg_temp.author(id), action, payload -> 'seller_id' as seller, payload -> 'old_amount' as old, payload -> 'new_amount' as new from public.audit_log
     where payload ->> 'period' = pg_temp.month(0)::text and pg_temp.author(id) = 'a0000000-0000-0000-0000-000000000002' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, 'goal.updated', to_jsonb(pg_temp.id_of('ana')), '60000.50'::jsonb, '61000'::jsonb),
    ('a0000000-0000-0000-0000-000000000002', 'goal.removed', to_jsonb(pg_temp.id_of('bia')), '50000.00', 'null'),
    ('a0000000-0000-0000-0000-000000000002', 'goal.created', to_jsonb(pg_temp.id_of('caio')), 'null', '45000') $$,
  'with one entry for each goal that changed, and none for the same amount');
select is(pg_temp.entries(), 8::bigint, 'and nothing else is logged');
select lives_ok($$ select pg_temp.save(0, 'company', '100000', 'bia', null) $$, 'the same month, and removing a goal that does not exist');
select lives_ok($$ select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), '[]') $$, 'and an empty list');
select is(pg_temp.entries(), 8::bigint, 'log nothing');

-- The rule of the total ------------------------------------------------------
select is(pg_temp.missing(2, 'company', '100000.00', 'ana', '99999.99'), '0.01', 'one cent below is refused, and the detail says how much is missing');
select throws_ok($$ select pg_temp.save(2, 'company', '100000.00', 'ana', '99999.99') $$, 'SG042', 'The goals of the sellers are below the goal of the company', 'with its own code');
select is(pg_temp.saved(2), '', 'nothing is saved');
select is(pg_temp.entries(), 8::bigint, 'and nothing is logged');
select is(pg_temp.missing(2, 'company', '100000.00', 'ana', '40000', 'bia', '60000'), null, 'the same amount is accepted');
select is(pg_temp.missing(2, 'bia', '60000.01'), null, 'and so is one cent above');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.missing(3, 'company', '1000'), '1000.00', 'the company alone is refused while there are sellers');
select lives_ok($$ select public.set_goals('cccccccc-0000-0000-0000-000000000000', pg_temp.month(0), pg_temp.list('company', '1000')) $$, 'and accepted in an organization without sellers');
select is(pg_temp.missing(3, 'ana', '10'), null, 'sellers without a company goal are accepted');
select is(pg_temp.missing(3, 'company', '11'), '1.00', 'the goals that the call does not change count too');

select is(pg_temp.missing(2, 'bia', '70000', 'ana', '30000'), null, 'one up and another down is accepted when the result is enough');
select is(pg_temp.missing(2, 'bia', '60000', 'ana', '40000'), null, 'whatever the order of the list');
select is(pg_temp.missing(2, 'company', '120000', 'caio', '20000'), null, 'and so is a higher company goal with the sellers after it');
select is(pg_temp.missing(2, 'caio', null), '20000.00', 'removing a goal that is needed is refused');
select is(pg_temp.saved(2), 'company 120000.00, ana 40000.00, bia 60000.00, caio 20000.00', 'and the goal stays');

-- Two people with the page open, each one sending only what they changed.
select is(pg_temp.missing(2, 'ana', '50000'), null, 'one person changes a goal');
select is(pg_temp.missing(2, 'bia', '55000'), null, 'and another one a different goal');
select is(pg_temp.saved(2), 'company 120000.00, ana 50000.00, bia 55000.00, caio 20000.00', 'both changes stay');

-- A month from before the rule.
reset role;
insert into public.goals (organization_id, period, seller_id, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(4), null, 1000),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(4), pg_temp.id_of('ana'), 300),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(5), null, 1000),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(5), pg_temp.id_of('ana'), 300);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.missing(4, 'ana', '900'), '100.00', 'a month that was already below still needs the rule');
select is(pg_temp.saved(4), 'company 1000.00, ana 300.00', 'and stays as it was');
select is(pg_temp.missing(4, 'bia', '700'), null, 'a change that is enough is accepted');
select is(pg_temp.missing(5, 'company', null), null, 'and so is removing the company goal');
select is(pg_temp.saved(5), 'ana 300.00', 'which leaves the sellers');

-- Refused goals --------------------------------------------------------------
create temporary table goals_before as
  select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
create temporary table entries_before as select pg_temp.entries() as count;

select throws_ok($$ select pg_temp.save(-1, 'ana', '1000') $$, 'SG003', null, 'a past month cannot change');
select throws_ok($$ select pg_temp.save(-1, 'ana', null) $$, 'SG003', null, 'not even to remove a goal');
select throws_ok(format('select pg_temp.save(0, %L, %L)', v.target, '1000'), 'SG004', null, 'the ' || v.target || ' cannot have a goal')
from (values ('owner'), ('manager'), ('seller of B')) as v (target);
select throws_ok(format('select pg_temp.save(0, %L, null)', 'manager'), 'SG004', null, 'nor a goal to remove');
select throws_ok(
  format('select public.set_goals(%L, pg_temp.month(0), %L)', 'aaaaaaaa-0000-0000-0000-000000000000', format('[{"seller_id": null, "amount": %s}]', v.amount)),
  'SG005', null, 'refused amount: ' || v.amount)
from (values ('0'), ('-1'), ('10.005'), ('10000000000'), ('"NaN"'), ('"Infinity"')) as v (amount);

select throws_ok(
  format('select public.set_goals(%L, %s, %L)', 'aaaaaaaa-0000-0000-0000-000000000000', v.period, v.changes),
  v.code, null, v.code || ': ' || v.name)
from (values
  ('22023', 'no list', 'pg_temp.month(0)', null),
  ('22023', 'the null of JSON', 'pg_temp.month(0)', 'null'),
  ('22023', 'an object', 'pg_temp.month(0)', '{"seller_id": null, "amount": 1}'),
  ('22023', 'an empty object', 'pg_temp.month(0)', '[{}]'),
  ('22023', 'a number in the list', 'pg_temp.month(0)', '[1]'),
  ('22023', 'a null in the list', 'pg_temp.month(0)', '[null]'),
  ('22023', 'no amount', 'pg_temp.month(0)', '[{"seller_id": null}]'),
  ('22023', 'no seller', 'pg_temp.month(0)', '[{"amount": null}]'),
  ('22023', 'the company twice', 'pg_temp.month(0)', '[{"seller_id": null, "amount": 1}, {"seller_id": null, "amount": 2}]'),
  ('22023', 'a seller twice', 'pg_temp.month(0)', '[{"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 1}, {"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 1}]'),
  ('22023', 'a seller twice, once in capital letters', 'pg_temp.month(0)', '[{"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 1}, {"seller_id": "A1000000-0000-0000-0000-000000000003", "amount": 1}]'),
  ('22023', 'the second day of a month', 'pg_temp.month(1) + 1', '[{"seller_id": null, "amount": null}]'),
  ('22023', 'no period', 'null', '[{"seller_id": null, "amount": null}]'),
  ('22023', 'an infinite period', '''infinity''', '[{"seller_id": null, "amount": null}]'),
  ('22P02', 'a seller that is only text', 'pg_temp.month(0)', '[{"seller_id": "ana", "amount": 1}]'),
  ('22P02', 'an amount that is only text', 'pg_temp.month(0)', '[{"seller_id": null, "amount": "a lot"}]')
) as v (code, name, period, changes);

select throws_ok($$ select pg_temp.save(0, 'ana', '70000', 'bia', '0') $$, 'SG005', null, 'an invalid amount refuses the whole list');
select set_eq(
  $$ select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$,
  'select * from goals_before', 'nothing that was refused changed a goal');
select is(pg_temp.entries(), (select count from entries_before), 'nor was logged');

select lives_ok($$ select pg_temp.save(6, 'company', '0.01', 'ana', '9999999999.99') $$, 'the smallest and the largest amounts are accepted');
select is(pg_temp.saved(6), 'company 0.01, ana 9999999999.99', 'and stored exactly');

-- The versions of past days ---------------------------------------------------
reset role;
update public.goal_versions set effective_from = pg_temp.month(0) - 40
where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and period = pg_temp.month(0) and seller_id = pg_temp.id_of('ana');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(0, 'ana', '62000');
reset role;
select results_eq(
  $$ select target_amount from public.goal_versions where period = pg_temp.month(0) and seller_id = pg_temp.id_of('ana') order by effective_from $$,
  array[61000.00, 62000.00], 'the goal of a past day stays when it changes today');

-- The TV ----------------------------------------------------------------------
select set_config('app.tv_announced', '', true);
delete from sent;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(7, 'company', '4', 'ana', '1', 'bia', '1', 'caio', '2');
select pg_temp.save(7, 'company', '5', 'ana', '2', 'bia', '2', 'caio', '3');
reset role;
select is((select count(*) from sent), 1::bigint, 'the TV hears once, however many goals change');

-- One goal per target, whoever writes it -------------------------------------
select throws_ok($$ insert into public.goals (organization_id, period, seller_id, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), pg_temp.id_of('ana'), 1) $$, '23505', null, 'only one goal per seller and month');
select throws_ok($$ insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1) $$, '23505', null, 'only one company goal per month');
select throws_ok($$ insert into public.goals (organization_id, period, seller_id, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), pg_temp.id_of('seller of B'), 1) $$, '23503', null, 'a goal cannot reference a seller of another organization');

-- The goals and their entries succeed or fail together -----------------------
create function private.refuse_audit() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is unavailable' using errcode = 'P0001';
end;
$$;
create trigger refuse_audit before insert on public.audit_log
  for each row execute function private.refuse_audit();
drop table goals_before;
create temporary table goals_before as
  select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.save(8, 'ana', '1000') $$, 'P0001', null, 'a goal is not created without its entry');
select throws_ok($$ select pg_temp.save(0, 'ana', '99000') $$, 'P0001', null, 'a goal is not changed without its entry');
select throws_ok($$ select pg_temp.save(0, 'company', null) $$, 'P0001', null, 'a goal is not removed without its entry');
reset role;
select set_eq(
  $$ select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$,
  'select * from goals_before', 'the goals are unchanged');
drop trigger refuse_audit on public.audit_log;

-- No direct writes, not even for the owner -----------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select ok(pg_temp.refused($$ insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(9), 1) $$), 'goals: no direct insert');
select ok(pg_temp.refused('update public.goals set target_amount = 1'), 'goals: no direct update');
select ok(pg_temp.refused('delete from public.goals'), 'goals: no direct delete');
select ok(pg_temp.refused($$ insert into public.audit_log (organization_id, actor_id, action, entity, entity_id, payload) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'goal.created', 'goal', gen_random_uuid(), '{}') $$), 'audit_log: no direct insert');
select ok(pg_temp.refused($$ update public.audit_log set payload = '{}' $$), 'audit_log: no direct update');
select ok(pg_temp.refused('delete from public.audit_log'), 'audit_log: no direct delete');
select throws_ok($$ select private.write_audit('aaaaaaaa-0000-0000-0000-000000000000', 'goal.created', 'goal', gen_random_uuid(), '{}') $$, '42501', null, 'audit_log: the internal function is not callable');

-- Reading, and who cannot ----------------------------------------------------
select isnt_empty($$ select id from public.audit_log where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'owner reads the audit log');
select isnt_empty($$ select id from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'and the goals');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select isnt_empty('select id from public.audit_log', 'manager reads the audit log');
select isnt_empty('select id from public.goals', 'and the goals');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select id from public.audit_log', 'seller cannot read the audit log');
select is_empty('select id from public.goals', 'nor any goal, not even their own');
select ok(pg_temp.refused($$ select pg_temp.save(0, 'ana', '1') $$), 'seller cannot save goals');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select ok(pg_temp.refused($$ select pg_temp.save(0, 'ana', '1') $$), 'nor can someone of another organization');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select throws_ok($$ select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', '2099-01-01', '[]') $$, '42501', 'permission denied for function set_goals', 'nor someone signed out');

reset role;
select hasnt_function('public', 'set_goal', 'one goal at a time, which would be a way around the rule, is not possible');
select hasnt_function('public', 'remove_goal', 'not even to remove it');
select * from finish();
rollback;
