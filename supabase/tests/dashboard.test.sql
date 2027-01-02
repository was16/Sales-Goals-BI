-- The totals of the dashboard, and who sees each part of it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(100);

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

-- A day of the month that was `months_ago` months before the current one, so that the tests pass on
-- any date. Org A uses UTC.
create function pg_temp.day(months_ago int, day_number int default 1) returns date language sql as $$
  select (date_trunc('month', now() at time zone 'UTC')::date - make_interval(months => months_ago))::date
    + day_number - 1;
$$;
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'UTC')::date;
$$;

create function pg_temp.dashboard(month date default null) returns jsonb language sql as $$
  select public.dashboard('aaaaaaaa-0000-0000-0000-000000000000', month);
$$;
create function pg_temp.seller(month date, seller_name text) returns jsonb language sql as $$
  select s from jsonb_array_elements(pg_temp.dashboard(month) -> 'ranking') s where s ->> 'name' = seller_name;
$$;
create function pg_temp.visible_parts() returns setof text language sql as $$
  select key from jsonb_each(pg_temp.dashboard())
  where key not in ('today', 'month', 'calendar') and value <> 'null' order by key;
$$;
-- In UTC, like org A. The `until` of a date that is still in the list is null.
create function pg_temp.dates(month date default null) returns table (day date, kind text, repeats boolean, "from" date, until date) language sql as $$
  select * from jsonb_to_recordset(pg_temp.dashboard(month) -> 'calendar' -> 'dates')
    as d (day date, kind text, repeats boolean, "from" date, until date);
$$;
-- Replaces the permissions of Ana, and continues as her.
create function pg_temp.act_as_ana_with(permissions public.seller_permission[]) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  delete from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000003';
  insert into public.seller_permissions (organization_id, seller_id, permission)
  select 'aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', unnest(permissions);
  perform pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
end;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('a0000000-0000-0000-0000-000000000005', 'caio@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('d0000000-0000-0000-0000-000000000001', 'guest@d.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004', 'seller', 'Bia'),
  ('a1000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000005', 'seller', 'Caio'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B');

-- Two months ago: sales, a canceled sale, and partial, full and canceled returns.
-- Last month: only returns, both of sales from the month before. Three months ago: nothing.
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on, canceled_at) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000003', 100, pg_temp.day(2, 5), null),
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 2, 'a1000000-0000-0000-0000-000000000003', 200, pg_temp.day(2, 5), now()),
  ('a2000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 3, 'a1000000-0000-0000-0000-000000000004', 300.10, pg_temp.day(2, 10), null),
  ('a2000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 4, 'a1000000-0000-0000-0000-000000000004', 80, pg_temp.day(2, 11), null),
  ('a2000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 5, 'a1000000-0000-0000-0000-000000000003', 60, pg_temp.day(2, 20), null),
  ('a2000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000000', 6, 'a1000000-0000-0000-0000-000000000003', 90, pg_temp.day(2, 22), null),
  ('a2000000-0000-0000-0000-000000000007', 'aaaaaaaa-0000-0000-0000-000000000000', 7, 'a1000000-0000-0000-0000-000000000005', 40, pg_temp.day(1) - 1, null),
  ('a2000000-0000-0000-0000-000000000008', 'aaaaaaaa-0000-0000-0000-000000000000', 8, 'a1000000-0000-0000-0000-000000000003', 500, pg_temp.today(), null);
insert into public.sale_returns (id, organization_id, sale_id, amount, returned_on, canceled_at) values
  ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000003', 50, pg_temp.day(2, 12), null),
  ('a3000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000004', 80, pg_temp.day(2, 15), null),
  ('a3000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000005', 60, pg_temp.day(2, 21), now()),
  ('a3000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000006', 40, pg_temp.day(2, 25), null),
  ('a3000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000006', 50, pg_temp.day(1), null),
  ('a3000000-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000007', 40, pg_temp.day(1, 5), null),
  ('a3000000-0000-0000-0000-000000000007', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 20, pg_temp.today(), null);
insert into public.goals (organization_id, period, seller_id, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2), null, 1000),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2), 'a1000000-0000-0000-0000-000000000003', 400),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(0), null, 2000),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(-1), null, 9999),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(-1), 'a1000000-0000-0000-0000-000000000003', 999);

-- Totals ---------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'company',
  '{"sold": 670.10, "returned": 170, "sale_count": 6, "return_count": 3, "full_return_count": 1, "goal": 1000, "net_before_today": 500.10}',
  'the company has the sales and returns of the month, without canceled ones');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'ranking', '[
    {"name": "Ana", "sold": 250, "returned": 40, "sale_count": 3, "return_count": 1, "full_return_count": 0, "goal": 400},
    {"name": "Bia", "sold": 380.10, "returned": 130, "sale_count": 2, "return_count": 2, "full_return_count": 1, "goal": null},
    {"name": "Caio", "sold": 40, "returned": 0, "sale_count": 1, "return_count": 0, "full_return_count": 0, "goal": null}
  ]', 'so has each seller, and a partial return is not a full one');
select results_eq(
  $$ select d.day, d.net from jsonb_to_recordset(pg_temp.dashboard(pg_temp.day(2)) -> 'charts' -> 'days') as d (day date, net numeric) $$,
  $$ values
    (pg_temp.day(2, 5), 100.00), (pg_temp.day(2, 10), 300.10), (pg_temp.day(2, 11), 80.00),
    (pg_temp.day(2, 12), -50.00), (pg_temp.day(2, 15), -80.00), (pg_temp.day(2, 20), 60.00),
    (pg_temp.day(2, 22), 90.00), (pg_temp.day(2, 25), -40.00), (pg_temp.day(1) - 1, 40.00) $$,
  'the days have the net amount, in order');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'charts' -> 'goals',
  jsonb_build_array(jsonb_build_object('from', pg_temp.day(2), 'amount', 1000.00)), 'and the versions of the goal of the company');
select is(pg_temp.dashboard(pg_temp.day(1)) -> 'company',
  '{"sold": 0, "returned": 90, "sale_count": 0, "return_count": 2, "full_return_count": 2, "goal": null, "net_before_today": -90}',
  'a return counts in its own month, so a month can be negative');
select is(pg_temp.seller(pg_temp.day(1), 'Caio'),
  '{"name": "Caio", "sold": 0, "returned": 40, "sale_count": 0, "return_count": 1, "full_return_count": 1, "goal": null}',
  'against the seller of the sale');

select is(v.sold - v.returned, 500.10, 'the net of the company')
from jsonb_to_record(pg_temp.dashboard(pg_temp.day(2)) -> 'company') as v (sold numeric, returned numeric);
select is(sum(v.sold - v.returned), 500.10, 'is the sum of the sellers')
from jsonb_to_recordset(pg_temp.dashboard(pg_temp.day(2)) -> 'ranking') as v (sold numeric, returned numeric);
select is(sum(v.net), 500.10, 'and the sum of the days')
from jsonb_to_recordset(pg_temp.dashboard(pg_temp.day(2)) -> 'charts' -> 'days') as v (net numeric);
select is(public.sales_total('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2)), 500.10, 'and the total of the Sales page');

select is(pg_temp.dashboard(pg_temp.day(3)) -> 'company',
  '{"sold": 0, "returned": 0, "sale_count": 0, "return_count": 0, "full_return_count": 0, "goal": null, "net_before_today": 0}', 'an empty month has zeros');
select is(jsonb_array_length(pg_temp.dashboard(pg_temp.day(3)) -> 'ranking'), 3, 'all sellers');
select is(pg_temp.dashboard(pg_temp.day(3)) -> 'charts', '{"goals": [], "days": []}', 'and no days');

-- A sale returned in two parts counts as returned in full in the month of the second one.
select is(pg_temp.seller(pg_temp.day(1), 'Ana') -> 'full_return_count', '1', 'the last part completes the return');
select is(pg_temp.seller(pg_temp.day(2), 'Ana') -> 'full_return_count', '0', 'but not in the month of the first part');
reset role;
update public.sale_returns set canceled_at = now() where id = 'a3000000-0000-0000-0000-000000000005';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(pg_temp.seller(pg_temp.day(1), 'Ana') -> 'full_return_count', '0', 'canceling it makes the return partial again');

-- The month ------------------------------------------------------------------
select is(pg_temp.dashboard() ->> 'today', pg_temp.today()::text, 'tells the current day');
select is(pg_temp.dashboard() -> 'company',
  '{"sold": 500, "returned": 20, "sale_count": 1, "return_count": 1, "full_return_count": 0, "goal": 2000, "net_before_today": 0}', 'without a month, it is the current one');
select is(pg_temp.dashboard(m.month), pg_temp.dashboard(), 'and also with ' || m.name)
from (values
  ('next month', pg_temp.day(-1)), ('1999', '1999-12-31'), ('infinity', 'infinity'), ('-infinity', '-infinity')
) as m (name, month);
select is(pg_temp.dashboard() ->> 'month', pg_temp.day(0)::text, 'given by its first day');
select is(pg_temp.dashboard(pg_temp.day(2, 17)), pg_temp.dashboard(pg_temp.day(2)), 'any day of a month gives that month');

-- After a time zone change, a sale can be from tomorrow. On the last day of a month, tomorrow is in
-- the next one, and there is nothing to add.
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on)
select 'aaaaaaaa-0000-0000-0000-000000000000', 9, 'a1000000-0000-0000-0000-000000000003', 7, pg_temp.today() + 1
where pg_temp.today() + 1 < pg_temp.day(-1);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is((pg_temp.dashboard() -> 'company' ->> 'sold')::numeric,
  case when pg_temp.today() + 1 < pg_temp.day(-1) then 507 else 500 end::numeric, 'a sale from tomorrow is in the totals');
select is(pg_temp.dashboard() -> 'charts' -> 'days' -> -1 ->> 'day',
  case when pg_temp.today() + 1 < pg_temp.day(-1) then pg_temp.today() + 1 else pg_temp.today() end::text, 'and in the days');

-- On the first day of a month there is no yesterday in it, and nothing to add.
reset role;
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on)
select 'a2000000-0000-0000-0000-000000000010', 'aaaaaaaa-0000-0000-0000-000000000000', 10, v.seller_id::uuid, 30, pg_temp.today() - 1
from (values ('a1000000-0000-0000-0000-000000000003')) as v (seller_id)
where pg_temp.today() > pg_temp.day(0);
insert into public.sales (organization_id, number, seller_id, amount, sold_on)
select 'aaaaaaaa-0000-0000-0000-000000000000', 11, 'a1000000-0000-0000-0000-000000000004', 4, pg_temp.today() - 1
where pg_temp.today() > pg_temp.day(0);
insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
select 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000010', 5, pg_temp.today() - 1
where pg_temp.today() > pg_temp.day(0);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is((pg_temp.dashboard() -> 'company' ->> 'net_before_today')::numeric,
  case when pg_temp.today() > pg_temp.day(0) then 29 else 0 end::numeric, 'the net before today leaves out the sales and returns of today and tomorrow');

-- The calendar and the versions of the goal ----------------------------------
reset role;
-- Before, on and after the first day of the last month.
insert into public.work_weeks (organization_id, effective_from, weekdays) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2, 10), '{1}'),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2, 20), '{2}'),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(1, 10), '{3}'),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(0), '{4}');
insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from, effective_until) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(1, 5), 'Secret single', 'day_off', false, '2000-01-01', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(1, 28), 'Secret work', 'work_day', false, '2000-01-02', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', (pg_temp.day(1, 7) - interval '3 years')::date, 'Secret yearly', 'day_off', true, '2000-01-03', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', (pg_temp.day(1, 8) + interval '1 year')::date, 'Secret first next year', 'day_off', true, '2000-01-04', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(1, 9), 'Secret removed later', 'day_off', false, '2000-01-05', pg_temp.day(1, 2)),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(1, 11), 'Secret removed before', 'day_off', false, '2000-01-06', pg_temp.day(1)),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2, 5), 'Secret other month', 'day_off', false, '2000-01-07', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', (pg_temp.day(2, 6) - interval '1 year')::date, 'Secret yearly of another month', 'day_off', true, '2000-01-08', null),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(0), 'Secret this month', 'day_off', false, '2000-01-09', null),
  ('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.day(1, 5), 'Of B', 'day_off', false, '2000-01-01', null);
-- The company goal of two months ago changed twice, and one of a seller too.
insert into public.goal_versions (organization_id, period, seller_id, effective_from, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2), null, pg_temp.day(2, 20), 1500),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2), null, pg_temp.day(2, 10), null),
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.day(2), 'a1000000-0000-0000-0000-000000000003', pg_temp.day(2, 15), 777);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(pg_temp.dashboard(pg_temp.day(1)) -> 'calendar' -> 'weeks', jsonb_build_array(
    jsonb_build_object('from', pg_temp.day(2, 20), 'weekdays', '[2]'::jsonb),
    jsonb_build_object('from', pg_temp.day(1, 10), 'weekdays', '[3]'::jsonb),
    jsonb_build_object('from', pg_temp.day(0), 'weekdays', '[4]'::jsonb)
  ), 'the weeks start with the version in force on the first day of the month');
select is(pg_temp.dashboard(pg_temp.day(0)) -> 'calendar' -> 'weeks', jsonb_build_array(
    jsonb_build_object('from', pg_temp.day(0), 'weekdays', '[4]'::jsonb)
  ), 'also when it starts on that day');
select results_eq('select * from pg_temp.dates(pg_temp.day(1))', $$ values
    (pg_temp.day(1, 5), 'day_off', false, '2000-01-01'::date, null::date),
    (pg_temp.day(1, 28), 'work_day', false, '2000-01-02', null),
    ((pg_temp.day(1, 7) - interval '3 years')::date, 'day_off', true, '2000-01-03', null),
    (pg_temp.day(1, 9), 'day_off', false, '2000-01-05', pg_temp.day(1, 2)) $$,
  'the dates are the ones that count in the month, oldest version first');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'charts' -> 'goals', jsonb_build_array(
    jsonb_build_object('from', pg_temp.day(2), 'amount', 1000.00),
    jsonb_build_object('from', pg_temp.day(2, 10), 'amount', null),
    jsonb_build_object('from', pg_temp.day(2, 20), 'amount', 1500.00)
  ), 'the goals are the versions of the company, oldest first');
select is(pg_temp.dashboard() -> 'charts' -> 'goals',
  jsonb_build_array(jsonb_build_object('from', pg_temp.today(), 'amount', 2000.00)), 'a goal set today counts from today');

create function pg_temp.sees_calendar() returns boolean language sql as $$
  select pg_temp.dashboard() -> 'calendar' <> 'null' and pg_temp.dashboard(pg_temp.day(1)) -> 'calendar' <> 'null';
$$;
create function pg_temp.has_names() returns boolean language sql as $$
  select concat(pg_temp.dashboard(), pg_temp.dashboard(pg_temp.day(1)), pg_temp.dashboard(pg_temp.day(2))) like '%Secret%';
$$;
select is(pg_temp.sees_calendar(), true, 'a manager gets the calendar');
select is(pg_temp.has_names(), false, 'without names');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.sees_calendar(), true, 'so does an owner');
select is(pg_temp.has_names(), false, 'without names');
select pg_temp.act_as_ana_with('{view_ranking}');
select is(pg_temp.dashboard() -> 'calendar', 'null', 'with only the ranking, there is no calendar');
select pg_temp.act_as_ana_with('{view_own_progress}');
select is(pg_temp.sees_calendar(), true, 'view_own_progress needs the calendar');
select is(pg_temp.has_names(), false, 'without names');
select is((pg_temp.dashboard() -> 'own' ->> 'net_before_today')::numeric,
  case when pg_temp.today() > pg_temp.day(0) then 25 else 0 end::numeric, 'and has only the net before today of the seller');
select pg_temp.act_as_ana_with('{view_company_progress}');
select is(pg_temp.sees_calendar(), true, 'view_company_progress needs the calendar');
select is(pg_temp.has_names(), false, 'without names');
select pg_temp.act_as_ana_with('{view_charts}');
select is(pg_temp.sees_calendar(), true, 'view_charts needs the calendar');
select is(pg_temp.has_names(), false, 'without names');
select is(pg_temp.dashboard(pg_temp.day(2))::text like '%777%', false, 'and no version of the goal of a seller');
select throws_ok('select * from public.goal_versions', '42501', null, 'the table with the versions stays closed');
select is_empty('select 1 from public.work_weeks', 'so do the working days');
select is_empty('select 1 from public.calendar_dates', 'and the dates');

-- Who sees what --------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select pg_temp.visible_parts()', array['charts', 'company', 'products', 'ranking'], 'a manager sees all but own');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq('select pg_temp.visible_parts()', array['charts', 'company', 'products', 'ranking'], 'so does an owner');

select pg_temp.act_as_ana_with('{view_own_progress}');
select results_eq('select pg_temp.visible_parts()', array['own'], 'view_own_progress shows only own');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'own',
  '{"sold": 250, "returned": 40, "sale_count": 3, "return_count": 1, "full_return_count": 0, "goal": 400, "net_before_today": 210}', 'with the numbers of the seller');
select is_empty('select id from public.goals', 'the goals table stays closed');
select results_eq('select display_name from public.memberships', array['Ana'], 'so do the other members');
select results_eq('select distinct seller_id from public.sales', array['a1000000-0000-0000-0000-000000000003'::uuid], 'and the sales of others');
select pg_temp.act_as_ana_with('{view_company_progress}');
select results_eq('select pg_temp.visible_parts()', array['company'], 'view_company_progress shows only company');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'company' -> 'goal', '1000', 'with its goal');
select is_empty('select id from public.goals', 'the goals table stays closed');
select results_eq('select display_name from public.memberships', array['Ana'], 'so do the other members');
select results_eq('select distinct seller_id from public.sales', array['a1000000-0000-0000-0000-000000000003'::uuid], 'and the sales of others');
select pg_temp.act_as_ana_with('{view_ranking}');
select results_eq('select pg_temp.visible_parts()', array['ranking'], 'view_ranking shows only the ranking');
select results_eq(
  $$ select s ->> 'name' from jsonb_array_elements(pg_temp.dashboard() -> 'ranking') s $$,
  array['Ana', 'Bia', 'Caio'], 'with the names of all sellers');
select is_empty('select id from public.goals', 'the goals table stays closed');
select results_eq('select display_name from public.memberships', array['Ana'], 'so do the other members');
select results_eq('select distinct seller_id from public.sales', array['a1000000-0000-0000-0000-000000000003'::uuid], 'and the sales of others');
select pg_temp.act_as_ana_with('{view_charts}');
select results_eq('select pg_temp.visible_parts()', array['charts'], 'view_charts shows only the charts');
select is_empty('select id from public.goals', 'the goals table stays closed');
select results_eq('select display_name from public.memberships', array['Ana'], 'so do the other members');
select results_eq('select distinct seller_id from public.sales', array['a1000000-0000-0000-0000-000000000003'::uuid], 'and the sales of others');

select pg_temp.act_as_ana_with('{record_sales,cancel_sales,return_sales}');
select ok(pg_temp.refused('select pg_temp.dashboard()'), 'refused without any of the five');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select ok(pg_temp.refused('select pg_temp.dashboard()'), 'refused for a member of another organization');
select ok(pg_temp.refused($$ select public.dashboard('99999999-0000-0000-0000-000000000000') $$), 'refused for an unknown organization');

-- An organization without sellers. Its only date is from another month.
select is(public.dashboard('bbbbbbbb-0000-0000-0000-000000000000') - 'today' - 'month', '{
    "own": null, "ranking": [], "products": [], "charts": {"goals": [], "days": []},
    "calendar": {"weeks": [{"from": "2000-01-01", "weekdays": [1, 2, 3, 4, 5]}], "dates": []},
    "company": {"sold": 0, "returned": 0, "sale_count": 0, "return_count": 0, "full_return_count": 0, "goal": null, "net_before_today": 0}
  }', 'an organization without sellers has empty lists');

-- The best-selling products -------------------------------------------------
reset role;
insert into public.products (id, organization_id, name, code, price) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Alpha', 'ALPHA', 10),
  ('a6000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'Beta', 'BETA', 100),
  ('a6000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'Gamma', 'GAMMA', 20),
  ('a6000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'Delta', 'DELTA', 50),
  ('a6000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 'Old name', 'OLD', 5),
  ('b6000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Of B', 'OFB', 10);

-- A sale of org A. For example, with the lines '{"1": 10}': the product 1 for 10.00.
create function pg_temp.sell(sale_number int, seller_number int, day date, lines jsonb) returns void language plpgsql as $$
declare
  org_id constant uuid := 'aaaaaaaa-0000-0000-0000-000000000000';
  new_id uuid;
begin
  insert into public.sales (organization_id, number, seller_id, amount, sold_on)
  select org_id, sale_number, ('a1000000-0000-0000-0000-00000000000' || seller_number)::uuid, sum(l.value::numeric), day
  from jsonb_each_text(lines) l
  returning id into new_id;
  insert into public.sale_items (organization_id, sale_id, position, product_id, name, code, list_price, price)
  select org_id, new_id, row_number() over (order by l.key), p.id, p.name, p.code, p.price, l.value::numeric
  from jsonb_each_text(lines) l
  join public.products p on p.id = ('a6000000-0000-0000-0000-00000000000' || l.key)::uuid;
end;
$$;
-- The product comes back.
create function pg_temp.bring_back(sale_number int, product_number int, day date) returns void language sql as $$
  with line as (
    select i.organization_id, i.sale_id, i.id, i.price
    from public.sale_items i join public.sales s on s.id = i.sale_id
    where s.number = sale_number and i.product_id = ('a6000000-0000-0000-0000-00000000000' || product_number)::uuid
  ), new_return as (
    insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
    select l.organization_id, l.sale_id, l.price, day from line l
    returning id
  )
  insert into public.sale_return_items (organization_id, return_id, sale_item_id)
  select l.organization_id, r.id, l.id from line l, new_return r;
$$;
create function pg_temp.products(month date) returns table (name text, sale_count bigint, amount numeric) language sql as $$
  select * from jsonb_to_recordset(pg_temp.dashboard(month) -> 'products') as p (name text, sale_count bigint, amount numeric);
$$;

-- Four months ago, the seller 3 is Ana, and the 4 is Bia.
select pg_temp.sell(101, 3, pg_temp.day(4, 5), '{"1": 10}');
select pg_temp.sell(102, 3, pg_temp.day(4, 6), '{"1": 10, "2": 100}');
select pg_temp.sell(103, 4, pg_temp.day(4, 7), '{"1": 12.50, "2": 90}');
select pg_temp.sell(104, 4, pg_temp.day(4, 8), '{"1": 10, "3": 20}');
update public.sales set canceled_at = now() where number = 104;
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on) values
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000001', 10, pg_temp.day(4, 5));
insert into public.sale_items (organization_id, sale_id, position, product_id, name, code, list_price, price) values
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1, 'b6000000-0000-0000-0000-000000000001', 'Of B', 'OFB', 10, 10);

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select * from pg_temp.products(pg_temp.day(4))', $$ values ('Alpha', 3::bigint, 32.50), ('Beta', 2, 190.00) $$,
  'a sale with two products counts once in each, and a canceled sale does not count');
reset role;
select pg_temp.bring_back(101, 1, pg_temp.day(4, 20));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select * from pg_temp.products(pg_temp.day(4))', $$ values ('Alpha', 2::bigint, 22.50), ('Beta', 2, 190.00) $$,
  'a product that came back loses the sale and its price');
select is(pg_temp.dashboard(pg_temp.day(4)) -> 'company' -> 'full_return_count', '1', 'the company has its sales returned in full');

-- The month after has returns of sales of the month before.
reset role;
select pg_temp.sell(105, 3, pg_temp.day(3, 5), '{"1": 10, "4": 50}');
select pg_temp.sell(106, 4, pg_temp.day(3, 5), '{"1": 15, "3": 20}');
select pg_temp.sell(107, 4, pg_temp.day(3, 6), '{"5": 5}');
select pg_temp.bring_back(102, 1, pg_temp.day(3, 7));
select pg_temp.bring_back(106, 3, pg_temp.day(3, 8));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select * from pg_temp.products(pg_temp.day(3))', $$ values ('Alpha', 1::bigint, 15.00), ('Delta', 1, 50.00), ('Old name', 1, 5.00) $$,
  'a return counts in its own month, and a product at zero is not there');
select results_eq('select * from pg_temp.products(pg_temp.day(4))', $$ values ('Alpha', 2::bigint, 22.50), ('Beta', 2, 190.00) $$,
  'the month of the sale does not change');
select is(pg_temp.dashboard(pg_temp.day(3)) -> 'company' -> 'full_return_count', '0', 'a product of two is not the whole sale');
reset role;
select pg_temp.bring_back(102, 2, pg_temp.day(3, 9));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(pg_temp.dashboard(pg_temp.day(3)) -> 'company' -> 'full_return_count', '1', 'the last one completes it, in the month of its return');
select is_empty($$ select 1 from pg_temp.products(pg_temp.day(3)) where name = 'Beta' $$, 'a product below zero is not there either');
select pg_temp.act_as_ana_with('{view_own_progress}');
select is(pg_temp.dashboard(pg_temp.day(3)) -> 'own' -> 'full_return_count', '1', 'it is in the numbers of its seller');
select is(pg_temp.dashboard(pg_temp.day(4)) -> 'own' -> 'full_return_count', '1', 'in each month');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(jsonb_path_query_array(pg_temp.dashboard(pg_temp.day(3)) -> 'ranking', '$[*].full_return_count'), '[1, 0, 0]', 'and not in the ones of the others');

reset role;
update public.sale_returns r set canceled_at = now() from public.sales s where s.id = r.sale_id and s.number = 102;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select * from pg_temp.products(pg_temp.day(3))', $$ values ('Alpha', 2::bigint, 25.00), ('Delta', 1, 50.00), ('Old name', 1, 5.00) $$,
  'after a return is canceled, its product counts again');

reset role;
select pg_temp.sell(108, 4, pg_temp.day(3, 10), '{"5": 7}');
update public.products set name = 'New name', archived_at = now() where code = 'OLD';
update public.sale_items set price = 60 where product_id = 'a6000000-0000-0000-0000-000000000004';
select pg_temp.sell(109, 4, pg_temp.day(4, 9), '{"4": 45}');
select pg_temp.bring_back(109, 4, pg_temp.day(3, 11));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq($$ select * from pg_temp.products(pg_temp.day(3)) where name like '%name' $$, $$ values ('New name', 2::bigint, 12.00) $$,
  'a renamed and archived product appears once, with its new name');
select results_eq($$ select * from pg_temp.products(pg_temp.day(3)) where name = 'Delta' $$, $$ values ('Delta', 0::bigint, 15.00) $$,
  'one above zero in only one number is there');
select is(pg_temp.dashboard(pg_temp.day(2)) -> 'products', '[]', 'sales without lines add nothing');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select is(public.dashboard('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.day(4)) -> 'products', '[{"name": "Of B", "amount": 10, "sale_count": 1}]',
  'org B has only its own products, and the lists above do not have it');

select pg_temp.act_as_ana_with('{view_top_products}');
select results_eq('select pg_temp.visible_parts()', array['products'], 'view_top_products shows only the products');
select results_eq('select name from pg_temp.products(pg_temp.day(4))', array['Alpha', 'Beta', 'Delta'], 'of the whole company');
select is(pg_temp.dashboard() -> 'calendar', 'null', 'without the calendar');
select is_empty('select id from public.products', 'the list of products stays closed');
select results_eq('select distinct seller_id from public.sales', array['a1000000-0000-0000-0000-000000000003'::uuid], 'so do the sales of others');
select results_eq(
  'select distinct s.number from public.sale_items i left join public.sales s on s.id = i.sale_id order by s.number',
  array[101, 102, 105], 'and their lines');
select pg_temp.act_as_ana_with('{view_own_progress,view_company_progress,view_ranking,view_charts}');
select is(pg_temp.dashboard() -> 'products', 'null', 'without the permission, the products are null');

-- New sellers ----------------------------------------------------------------
reset role;
insert into public.invitations (organization_id, email, role, token_hash, invited_by) values
  ('bbbbbbbb-0000-0000-0000-000000000000', 'guest@d.example', 'seller', encode(sha256('guest-token'), 'hex'), 'b0000000-0000-0000-0000-000000000001');
select set_eq(
  $$ select permission::text from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000004' $$,
  array['record_sales', 'view_own_progress', 'view_company_progress', 'view_ranking', 'view_charts', 'view_top_products'],
  'a new seller has every part of the dashboard');
select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select is(public.accept_invitation('guest-token', 'Guest'), 'bbbbbbbb-0000-0000-0000-000000000000'::uuid, 'a seller accepts an invitation');
select is(
  (select count(*) from jsonb_each(public.dashboard('bbbbbbbb-0000-0000-0000-000000000000')) where value <> 'null'),
  8::bigint, 'and sees every part of the dashboard');

-- Existing sellers -----------------------------------------------------------
-- The insert of the migration 20270103120100_top_products.sql, on two sellers from before it.
reset role;
delete from public.seller_permissions where permission = 'view_top_products';
delete from public.seller_permissions
where seller_id = 'a1000000-0000-0000-0000-000000000005' and permission = 'view_company_progress';
insert into public.seller_permissions (organization_id, seller_id, permission)
select p.organization_id, p.seller_id, 'view_top_products'
from public.seller_permissions p
where p.permission = 'view_company_progress';
select results_eq(
  $$ select seller_id from public.seller_permissions
     where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and permission = 'view_top_products' order by seller_id $$,
  array['a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004']::uuid[],
  'existing sellers only get the products if they already see the company');

select * from finish();
rollback;
