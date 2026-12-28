-- Setting and removing monthly goals, and the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

-- First day of a month relative to Org A's current one, so that the tests pass on any date.
create function pg_temp.month(months_ahead int) returns date language sql security definer as $$
  select (private.month_at('America/Sao_Paulo', now()) + make_interval(months => months_ahead))::date;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'seller@b.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'seller', 'Seller B');

-- Months ---------------------------------------------------------------------
select is(private.month_at('America/Sao_Paulo', '2027-01-01 02:59:59+00'), '2026-12-01'::date, 'one second before local midnight is still December');
select is(private.month_at('America/Sao_Paulo', '2027-01-01 03:00:00+00'), '2027-01-01'::date, 'January starts at local midnight');

-- Setting goals --------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 100000) $$, 'owner sets the company goal');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 40000.50, 'a1000000-0000-0000-0000-000000000003') $$, 'owner sets a seller goal');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1), 110000) $$, 'manager sets the company goal of a future month');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1), 50000, 'a1000000-0000-0000-0000-000000000003') $$, 'manager sets a seller goal of a future month');
select set_eq(
  $$ select period, seller_id, target_amount from public.goals $$,
  $$ values
    (pg_temp.month(0), null::uuid, 100000.00),
    (pg_temp.month(0), 'a1000000-0000-0000-0000-000000000003', 40000.50),
    (pg_temp.month(1), null, 110000.00),
    (pg_temp.month(1), 'a1000000-0000-0000-0000-000000000003', 50000.00) $$,
  'all four goals exist');

select set_eq(
  $$ select pg_temp.author(id), entity, payload from public.audit_log where action = 'goal.created' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'goal', jsonb_build_object('period', pg_temp.month(0), 'seller_id', null, 'currency', 'BRL', 'old_amount', null, 'new_amount', 100000)),
    ('a0000000-0000-0000-0000-000000000001', 'goal', jsonb_build_object('period', pg_temp.month(0), 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'currency', 'BRL', 'old_amount', null, 'new_amount', 40000.50)),
    ('a0000000-0000-0000-0000-000000000002', 'goal', jsonb_build_object('period', pg_temp.month(1), 'seller_id', null, 'currency', 'BRL', 'old_amount', null, 'new_amount', 110000)),
    ('a0000000-0000-0000-0000-000000000002', 'goal', jsonb_build_object('period', pg_temp.month(1), 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'currency', 'BRL', 'old_amount', null, 'new_amount', 50000)) $$,
  'each new goal is logged with its author, month, seller, currency and amounts');
select is((select count(*) from public.audit_log), 4::bigint, 'with one entry each');
select is_empty(
  $$ select l.id from public.audit_log l where not exists (select 1 from public.goals g where g.id = l.entity_id) $$,
  'each entry points to its goal');

-- Changing and removing ------------------------------------------------------
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 45000, 'a1000000-0000-0000-0000-000000000003') $$, 'manager changes a goal');
select results_eq(
  $$ select target_amount from public.goals where period = pg_temp.month(0) and seller_id = 'a1000000-0000-0000-0000-000000000003' $$,
  array[45000.00], 'setting a goal again replaces its amount');
select results_eq(
  $$ select pg_temp.author(id), payload from public.audit_log where action = 'goal.updated' $$,
  $$ values ('a0000000-0000-0000-0000-000000000002'::uuid, jsonb_build_object('period', pg_temp.month(0), 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'currency', 'BRL', 'old_amount', 40000.50, 'new_amount', 45000)) $$,
  'the change is logged once with both amounts');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 45000.00, 'a1000000-0000-0000-0000-000000000003') $$, 'the same amount is accepted');
select is((select count(*) from public.audit_log), 5::bigint, 'but not logged');

select lives_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1), 'a1000000-0000-0000-0000-000000000003') $$, 'manager removes a seller goal');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1)) $$, 'owner removes the company goal');
select is_empty($$ select id from public.goals where period = pg_temp.month(1) $$, 'both goals are gone');
select set_eq(
  $$ select pg_temp.author(id), payload from public.audit_log where action = 'goal.removed' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, jsonb_build_object('period', pg_temp.month(1), 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'currency', 'BRL', 'old_amount', 50000.00, 'new_amount', null)),
    ('a0000000-0000-0000-0000-000000000001', jsonb_build_object('period', pg_temp.month(1), 'seller_id', null, 'currency', 'BRL', 'old_amount', 110000.00, 'new_amount', null)) $$,
  'each removal is logged with the old amount');
select lives_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1)) $$, 'removing a missing goal does nothing');
select is((select count(*) from public.audit_log), 7::bigint, 'and is not logged');

-- Refused goals --------------------------------------------------------------
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(-1), 1000) $$, 'SG003', null, 'a goal of a past month cannot be set');
select throws_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(-1)) $$, 'SG003', null, 'a goal of a past month cannot be removed');

select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1000, 'a1000000-0000-0000-0000-000000000001') $$, 'SG004', null, 'an owner cannot have a goal');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1000, 'a1000000-0000-0000-0000-000000000002') $$, 'SG004', null, 'a manager cannot have a goal');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1000, 'b1000000-0000-0000-0000-000000000001') $$, 'SG004', null, 'a seller of another organization cannot have a goal');

select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 0) $$, 'SG005', null, 'zero is refused');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), -1) $$, 'SG005', null, 'a negative amount is refused');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 10.005) $$, 'SG005', null, 'a third decimal is refused, not rounded');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 10000000000) $$, 'SG005', null, 'an amount over the limit is refused');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 'NaN') $$, 'SG005', null, 'NaN is refused');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), null) $$, 'SG005', null, 'a missing amount is refused');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(1) + 1, 1000) $$, '23514', null, 'a period must be the first day of a month');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', 'infinity', 1000) $$, '23514', null, 'an infinite period is refused');
select results_eq(
  $$ select target_amount from public.goals where period = pg_temp.month(0) and seller_id is null $$,
  array[100000.00], 'refused amounts change nothing');

select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(2), 0.01) $$, 'the smallest amount is accepted');
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(3), 9999999999.99) $$, 'the largest amount is accepted');
select results_eq(
  $$ select target_amount from public.goals where period > pg_temp.month(1) order by period $$,
  array[0.01, 9999999999.99], 'both are stored exactly');

-- One goal per target, whoever writes it -------------------------------------
reset role;
select throws_ok($$ insert into public.goals (organization_id, period, seller_id, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 'a1000000-0000-0000-0000-000000000003', 1) $$, '23505', null, 'only one goal per seller and month');
select throws_ok($$ insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1) $$, '23505', null, 'only one company goal per month');
select throws_ok($$ insert into public.goals (organization_id, period, seller_id, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 'b1000000-0000-0000-0000-000000000001', 1) $$, '23503', null, 'a goal cannot reference a seller of another organization');

-- The goal and its entry succeed or fail together ----------------------------
create function private.refuse_audit() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is unavailable' using errcode = 'P0001';
end;
$$;
create trigger refuse_audit before insert on public.audit_log
  for each row execute function private.refuse_audit();
create temporary table goals_before as
  select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(4), 1000) $$, 'P0001', null, 'a goal is not created without its entry');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1000) $$, 'P0001', null, 'a goal is not changed without its entry');
select throws_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0)) $$, 'P0001', null, 'a goal is not removed without its entry');
reset role;
select set_eq(
  $$ select * from public.goals where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$,
  'select * from goals_before', 'the goals are unchanged');
drop trigger refuse_audit on public.audit_log;

-- No direct writes, not even for the owner -----------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(5), 1) $$, '42501', null, 'goals: no direct insert');
select throws_ok('update public.goals set target_amount = 1', '42501', null, 'goals: no direct update');
select throws_ok('delete from public.goals', '42501', null, 'goals: no direct delete');
select throws_ok($$ insert into public.audit_log (organization_id, actor_id, action, entity, entity_id, payload) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'goal.created', 'goal', gen_random_uuid(), '{}') $$, '42501', null, 'audit_log: no direct insert');
select throws_ok($$ update public.audit_log set payload = '{}' $$, '42501', null, 'audit_log: no direct update');
select throws_ok('delete from public.audit_log', '42501', null, 'audit_log: no direct delete');
select throws_ok($$ select private.write_audit('aaaaaaaa-0000-0000-0000-000000000000', 'goal.created', 'goal', gen_random_uuid(), '{}') $$, '42501', null, 'audit_log: the internal function is not callable');

-- Reading --------------------------------------------------------------------
select is((select count(*) from public.audit_log), 9::bigint, 'owner reads the audit log');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is((select count(*) from public.audit_log), 9::bigint, 'manager reads the audit log');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select id from public.audit_log', 'seller cannot read the audit log');
select is((select count(*) from public.goals), 4::bigint, 'seller reads every goal');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0), 1, 'a1000000-0000-0000-0000-000000000003') $$, '42501', null, 'seller cannot set a goal');
select throws_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(0)) $$, '42501', null, 'seller cannot remove a goal');

reset role;
select * from finish();
rollback;
