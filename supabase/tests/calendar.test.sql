-- Working days, the list of dates, and the history of the calendar and of the monthly goals.
begin;
create extension if not exists pgtap with schema extensions;
select plan(83);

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

-- Org A uses UTC, and now() does not change during the file.
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'UTC')::date;
$$;
-- The first day of the month that is `months` months after the current one.
create function pg_temp.month(months int default 0) returns date language sql as $$
  select (date_trunc('month', now() at time zone 'UTC') + make_interval(months => months))::date;
$$;

-- The versions of org A, read as postgres.
create function pg_temp.weeks() returns table (effective_from date, weekdays text) language sql security definer as $$
  select w.effective_from, w.weekdays::text from public.work_weeks w
  where w.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' order by 1;
$$;
create function pg_temp.goal_versions(period date) returns table (effective_from date, target_amount numeric) language sql security definer as $$
  select v.effective_from, v.target_amount from public.goal_versions v
  where v.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000'
    and v.period = goal_versions.period and v.seller_id is null order by 1;
$$;
create function pg_temp.date_id(name text) returns uuid language sql security definer as $$
  select c.id from public.calendar_dates c
  where c.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and c.name = date_id.name and c.effective_until is null;
$$;
create function pg_temp.add_date(day date, name text, kind text default 'day_off', repeats boolean default false) returns void language sql as $$
  select public.add_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', day, name, kind::public.calendar_date_kind, repeats);
$$;

-- The company goal of org A alone, which set_goals refuses while it has a seller. What is tested
-- here is the history that the triggers of the table write.
create function pg_temp.write_goal(period date, amount numeric) returns void language plpgsql security definer as $$
begin
  update public.goals g set target_amount = amount
  where g.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and g.period = write_goal.period and g.seller_id is null;
  if not found then
    insert into public.goals (organization_id, period, target_amount)
    values ('aaaaaaaa-0000-0000-0000-000000000000', write_goal.period, amount);
  end if;
end;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('d0000000-0000-0000-0000-000000000001', 'new@d.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B');
insert into public.calendar_dates (id, organization_id, day, name, kind, repeats, effective_from) values
  ('b5000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', '2099-12-31', 'Of B', 'day_off', false, '2000-01-01');

-- New organizations ----------------------------------------------------------
select results_eq('select * from pg_temp.weeks()', $$ values ('2000-01-01'::date, '{1,2,3,4,5}') $$, 'a new organization works from Monday to Friday');
select is_empty($$ select 1 from public.calendar_dates where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'and has no dates');
select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select isnt(public.create_organization('Org D', 'Dora', 'EUR', 'UTC'), null, 'someone creates an organization');
select results_eq('select effective_from, weekdays::text from public.work_weeks', $$ values ('2000-01-01'::date, '{1,2,3,4,5}') $$, 'which also works from Monday to Friday');

-- The days of the week -------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_work_week('aaaaaaaa-0000-0000-0000-000000000000', '{5,4,3,2,1,1}') $$, 'the same days are accepted');
select results_eq('select * from pg_temp.weeks()', $$ values ('2000-01-01'::date, '{1,2,3,4,5}') $$, 'without a new version');
select is_empty('select id from public.audit_log', 'and without an entry in the log');
select lives_ok($$ select public.set_work_week('aaaaaaaa-0000-0000-0000-000000000000', '{7,1,6,1}') $$, 'an owner changes the days');
select results_eq('select * from pg_temp.weeks()', $$ values ('2000-01-01'::date, '{1,2,3,4,5}'), (pg_temp.today(), '{1,6,7}') $$, 'they are sorted, without repetition, and count from today');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_work_week('aaaaaaaa-0000-0000-0000-000000000000', '{2,3}') $$, 'a manager changes them on the same day');
select results_eq('select * from pg_temp.weeks()', $$ values ('2000-01-01'::date, '{1,2,3,4,5}'), (pg_temp.today(), '{2,3}') $$, 'and only the last change stays');
select throws_ok(format($$ select public.set_work_week('aaaaaaaa-0000-0000-0000-000000000000', %L) $$, v.days), 'SG020', null, 'refused: ' || v.name)
from (values ('null', null), ('no days', '{}'), ('day 0', '{0,1}'), ('day 8', '{1,8}'), ('a null', '{1,null}')) as v (name, days);
select results_eq('select * from pg_temp.weeks()', $$ values ('2000-01-01'::date, '{1,2,3,4,5}'), (pg_temp.today(), '{2,3}') $$, 'and nothing changes');

-- Adding dates ---------------------------------------------------------------
select lives_ok($$ select pg_temp.add_date(pg_temp.today(), '  Stock count  ') $$, 'a single day off, today');
select lives_ok($$ select pg_temp.add_date(pg_temp.today() + 1, 'Extra day', 'work_day') $$, 'a single work day');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.add_date('2020-12-25', 'Christmas', 'day_off', true) $$, 'a yearly day off that started in the past');
select results_eq(
  $$ select day, name, kind::text, repeats, effective_from, effective_until from public.calendar_dates order by day $$,
  $$ values
    ('2020-12-25'::date, 'Christmas', 'day_off', true, pg_temp.today(), null::date),
    (pg_temp.today(), 'Stock count', 'day_off', false, pg_temp.today(), null),
    (pg_temp.today() + 1, 'Extra day', 'work_day', false, pg_temp.today(), null) $$,
  'they count from today, with trimmed names');

select throws_ok(format('select pg_temp.add_date(%L, %L, %L, %L)', v.day, v.name, v.kind, v.repeats), v.code, null, 'refused: ' || v.description)
from (values
  ('no date', null, 'X', 'day_off', false, 'SG021'),
  ('1999', '1999-12-31', 'X', 'day_off', true, 'SG021'),
  ('2100', '2100-01-01', 'X', 'day_off', false, 'SG021'),
  ('infinity', 'infinity', 'X', 'day_off', false, 'SG021'),
  ('a single date yesterday', (pg_temp.today() - 1)::text, 'X', 'day_off', false, 'SG022'),
  ('no name', '2099-01-01', null, 'day_off', false, 'SG023'),
  ('a blank name', '2099-01-01', '   ', 'day_off', false, 'SG023'),
  ('81 characters', '2099-01-01', repeat('x', 81), 'day_off', false, 'SG023'),
  ('a yearly work day', '2099-01-01', 'X', 'work_day', true, 'SG024'),
  ('no type', '2099-01-01', 'X', null, false, 'SG024'),
  ('no repetition', '2099-01-01', 'X', 'day_off', null, 'SG024'),
  ('a second single date for a day', pg_temp.today()::text, 'X', 'work_day', false, 'SG025'),
  ('a second yearly date, with another year', '2030-12-25', 'X', 'day_off', true, 'SG025')
) as v (description, day, name, kind, repeats, code);
select is((select count(*) from public.calendar_dates), 3::bigint, 'and nothing is added');
select is((select count(*) from public.audit_log where entity = 'calendar_date'), 3::bigint, 'or logged');

select lives_ok($$ select pg_temp.add_date('2099-01-01', 'x') $$, 'a name of 1 character');
select lives_ok($$ select pg_temp.add_date('2099-12-31', repeat('y', 80)) $$, 'a name of 80 characters, on the last day');
select lives_ok($$ select pg_temp.add_date('2000-01-01', 'New year', 'day_off', true) $$, 'the first day');
select lives_ok($$ select pg_temp.add_date('2098-12-25', 'Open on Christmas', 'work_day') $$, 'a single date on the day of a yearly one');

-- Removing dates -------------------------------------------------------------
create temp table ids as select pg_temp.date_id('Extra day') as extra_day, pg_temp.date_id('Christmas') as christmas;
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', (select extra_day from ids)) $$, 'a date added today is removed');
select is_empty($$ select 1 from public.calendar_dates where name = 'Extra day' $$, 'without a trace');
reset role;
update public.calendar_dates set effective_from = pg_temp.today() - 1 where name = 'Christmas';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', (select christmas from ids)) $$, 'a date added yesterday is removed');
select results_eq(
  $$ select effective_from, effective_until from public.calendar_dates where name = 'Christmas' $$,
  $$ values (pg_temp.today() - 1, pg_temp.today()) $$, 'and stays for the past days');
select lives_ok($$ select pg_temp.add_date('2020-12-25', 'Christmas', 'day_off', true) $$, 'it can be added again');
create temp table before_nothing as select count(*) as entries from public.audit_log;
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', (select christmas from ids)) $$, 'removing it twice does nothing');
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', gen_random_uuid()) $$, 'nor does an unknown id');
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', 'b5000000-0000-0000-0000-000000000001') $$, 'nor one of another organization');
select is((select count(*) from public.audit_log), (select entries from before_nothing), 'and nothing is logged');
select results_eq(
  $$ select effective_from, effective_until from public.calendar_dates where name = 'Christmas' order by effective_from $$,
  $$ values (pg_temp.today() - 1, pg_temp.today()), (pg_temp.today(), null) $$, 'the dates stay as they were');
reset role;
select results_eq(
  $$ select name, effective_until from public.calendar_dates where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$,
  $$ values ('Of B', null::date) $$, 'also the one of the other organization');

-- The log --------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select pg_temp.author(id), entity, entity_id, payload from public.audit_log where action = 'organization.work_week_changed' order by payload ->> 'old' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'organization', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, '{"old": [1, 2, 3, 4, 5], "new": [1, 6, 7]}'::jsonb),
    ('a0000000-0000-0000-0000-000000000002', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": [1, 6, 7], "new": [2, 3]}') $$,
  'each change of the week is logged with its author and both values');
select results_eq(
  $$ select pg_temp.author(id), payload from public.audit_log where action = 'calendar_date.added' and payload ->> 'name' = 'Stock count' $$,
  $$ values ('a0000000-0000-0000-0000-000000000002'::uuid, jsonb_build_object('day', pg_temp.today(), 'name', 'Stock count', 'kind', 'day_off', 'repeats', false)) $$,
  'so is each new date');
select results_eq(
  $$ select pg_temp.author(id), entity_id, payload from public.audit_log where action = 'calendar_date.removed' order by payload ->> 'name' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, (select christmas from ids), '{"day": "2020-12-25", "name": "Christmas", "kind": "day_off", "repeats": true}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', (select extra_day from ids), jsonb_build_object('day', pg_temp.today() + 1, 'name', 'Extra day', 'kind', 'work_day', 'repeats', false)) $$,
  'and each removed one');

-- Who can write --------------------------------------------------------------
create function pg_temp.all_refused(person text, org_id uuid) returns setof text language sql as $$
  select ok(pg_temp.refused(format(call, org_id)), person || ': ' || split_part(call, '(', 1))
  from (values
    ($q$select public.set_work_week(%L, '{1}')$q$),
    ($q$select public.add_calendar_date(%L, '2099-06-01', 'X', 'day_off', false)$q$),
    ($q$select public.remove_calendar_date(%L, 'b5000000-0000-0000-0000-000000000001')$q$)
  ) as v (call);
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select pg_temp.all_refused('a seller', 'aaaaaaaa-0000-0000-0000-000000000000');
select is_empty('select 1 from public.work_weeks', 'a seller cannot read the working days');
select is_empty('select 1 from public.calendar_dates', 'or the dates');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.all_refused('a member of another organization', 'bbbbbbbb-0000-0000-0000-000000000000');
select pg_temp.all_refused('an unknown organization', '99999999-0000-0000-0000-000000000000');

-- The history of the goals ---------------------------------------------------
select lives_ok($$ select pg_temp.write_goal(pg_temp.month(1), 100) $$, 'a goal of next month');
select results_eq('select * from pg_temp.goal_versions(pg_temp.month(1))', $$ values (pg_temp.month(1), 100.00) $$, 'counts from the first day of its month');
select lives_ok($$ select pg_temp.write_goal(pg_temp.month(), 1000) $$, 'a goal of this month');
select results_eq('select * from pg_temp.goal_versions(pg_temp.month())', $$ values (pg_temp.today(), 1000.00) $$, 'counts from today');
select pg_temp.write_goal(pg_temp.month(), 1100);
select results_eq('select * from pg_temp.goal_versions(pg_temp.month())', $$ values (pg_temp.today(), 1100.00) $$, 'the last change of a day wins');

reset role;
insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(-1), 900);
select results_eq('select * from pg_temp.goal_versions(pg_temp.month(-1))', $$ values (pg_temp.month(-1), 900.00) $$, 'a goal inserted in a closed month counts from its first day');
update public.goal_versions set effective_from = pg_temp.today() - 1
where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and period = pg_temp.month();
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.write_goal(pg_temp.month(), 1200);
select results_eq('select * from pg_temp.goal_versions(pg_temp.month())',
  $$ values (pg_temp.today() - 1, 1100.00), (pg_temp.today(), 1200.00) $$, 'a change on another day keeps the old version');
select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(), '[{"seller_id": null, "amount": null}]');
select results_eq('select * from pg_temp.goal_versions(pg_temp.month())',
  $$ values (pg_temp.today() - 1, 1100.00), (pg_temp.today(), null) $$, 'and so does removing the goal');

-- The goal of a seller has its own versions.
select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(), '[{"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 50}]');
reset role;
select results_eq(
  $$ select effective_from, target_amount from public.goal_versions where seller_id = 'a1000000-0000-0000-0000-000000000003' $$,
  $$ values (pg_temp.today(), 50.00) $$, 'the goal of a seller has its own versions');
select is((select count(*) from pg_temp.goal_versions(pg_temp.month())), 2::bigint, 'and does not change the ones of the company');

-- The time zone moves today back ---------------------------------------------
-- 25 hours apart, so in the second time zone it is always an earlier day.
create function pg_temp.today_in(time_zone text) returns date language sql as $$
  select (now() at time zone time_zone)::date;
$$;
create temp table zones as select
  pg_temp.today_in('Pacific/Kiritimati') as first_today,
  pg_temp.today_in('Pacific/Pago_Pago') as second_today,
  date_trunc('month', pg_temp.today_in('Pacific/Kiritimati'))::date as period;
grant select on zones to authenticated;
insert into public.organizations (id, name, currency, time_zone) values
  ('cccccccc-0000-0000-0000-000000000000', 'Org C', 'BRL', 'Pacific/Kiritimati');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('cccccccc-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner');
create function pg_temp.versions_of_c() returns table (kind text, effective_from date, value text) language sql security definer as $$
  select 'goal', v.effective_from, v.target_amount::text from public.goal_versions v where v.organization_id = 'cccccccc-0000-0000-0000-000000000000'
  union all
  select 'week', w.effective_from, w.weekdays::text from public.work_weeks w where w.organization_id = 'cccccccc-0000-0000-0000-000000000000'
  order by 1, 2;
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select public.set_goals('cccccccc-0000-0000-0000-000000000000', (select period from zones), '[{"seller_id": null, "amount": 100}]');
select public.set_work_week('cccccccc-0000-0000-0000-000000000000', '{1}');
select results_eq('select * from pg_temp.versions_of_c()',
  $$ select 'goal', first_today, '100.00' from zones union all select 'week', '2000-01-01', '{1,2,3,4,5}' union all select 'week', first_today, '{1}' from zones $$,
  'the changes count from today');
select public.set_time_zone('cccccccc-0000-0000-0000-000000000000', 'Pacific/Pago_Pago');
select public.set_goals('cccccccc-0000-0000-0000-000000000000', (select period from zones), '[{"seller_id": null, "amount": 200}]');
select public.set_work_week('cccccccc-0000-0000-0000-000000000000', '{2}');
select results_eq('select * from pg_temp.versions_of_c()',
  $$ select 'goal', greatest(second_today, period), '200.00' from zones union all select 'week', '2000-01-01', '{1,2,3,4,5}' union all select 'week', second_today, '{2}' from zones $$,
  'when today goes back, the last change still wins');

-- Changing the currency ------------------------------------------------------
select public.set_goals('cccccccc-0000-0000-0000-000000000000', (select period from zones), '[{"seller_id": null, "amount": null}]');
select is((select count(*) from pg_temp.versions_of_c() where kind = 'goal'), 1::bigint, 'a removed goal leaves a version');
select lives_ok($$ select public.set_currency('cccccccc-0000-0000-0000-000000000000', 'EUR') $$, 'without goals, the currency changes');
select is((select count(*) from pg_temp.versions_of_c() where kind = 'goal'), 0::bigint, 'and the versions in the old one are deleted');
select isnt((select count(*) from pg_temp.goal_versions(pg_temp.month())), 0::bigint, 'but not the ones of other organizations');

-- Deleting an organization ---------------------------------------------------
reset role;
select lives_ok($$ delete from public.organizations where id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'an organization with goals, versions and dates can be deleted');
select is_empty(
  $$ select organization_id from public.goal_versions where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000'
     union all select organization_id from public.work_weeks where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000'
     union all select organization_id from public.calendar_dates where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$,
  'and nothing of it stays');

select * from finish();
rollback;
