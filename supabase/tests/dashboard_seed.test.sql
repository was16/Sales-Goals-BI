-- Compares the dashboard with numbers calculated from the text of supabase/seed.sql, without the
-- database. Only works while the sales, returns and goals are the ones of the seed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function pg_temp.act_as_owner(organization_name text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', m.user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true)
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  where o.name = organization_name and m.role = 'owner';
$$;

-- For the seeded organization that the owner can see.
create function pg_temp.dashboard(month date) returns jsonb language sql as $$
  select public.dashboard(o.id, month) from public.organizations o
  where o.name in ('Aurora Home Stores', 'Harbor Sports');
$$;

-- "In full" of the company is the sum of its sellers, because the function only returns it for them.
create function pg_temp.numbers(month date) returns table (
  name text, sold numeric, returned numeric, net numeric,
  sale_count bigint, return_count bigint, full_return_count bigint, goal numeric
) language sql as $$
  with d as (select pg_temp.dashboard(month) as data)
  select 'Company', c.sold, c.returned, c.sold - c.returned, c.sale_count, c.return_count,
    (select sum((s ->> 'full_return_count')::bigint)::bigint from jsonb_array_elements(d.data -> 'ranking') s), c.goal
  from d, jsonb_to_record(d.data -> 'company') as c (sold numeric, returned numeric, sale_count bigint, return_count bigint, goal numeric)
  union all
  select s.name, s.sold, s.returned, s.sold - s.returned, s.sale_count, s.return_count, s.full_return_count, s.goal
  from d, jsonb_to_recordset(d.data -> 'ranking') as s (name text, sold numeric, returned numeric, sale_count bigint, return_count bigint, full_return_count bigint, goal numeric);
$$;

create function pg_temp.net_of(day date) returns numeric language sql as $$
  select d.net
  from jsonb_to_recordset(pg_temp.dashboard(net_of.day) -> 'charts' -> 'days') as d (day date, net numeric)
  where d.day = net_of.day;
$$;

-- The data of the seed -------------------------------------------------------
select results_eq(
  $$ select o.name, s.count, s.amount, s.canceled, r.count, r.amount, r.canceled, g.count, g.amount
     from public.organizations o
     cross join lateral (select count(*), sum(amount) as amount, count(canceled_at) as canceled from public.sales where organization_id = o.id) s
     cross join lateral (select count(*), sum(amount) as amount, count(canceled_at) as canceled from public.sale_returns where organization_id = o.id) r
     cross join lateral (select count(*), sum(target_amount) as amount from public.goals where organization_id = o.id) g
     where o.name in ('Aurora Home Stores', 'Harbor Sports')
     order by o.name $$,
  $$ values
    ('Aurora Home Stores', 386::bigint, 345674.75, 17::bigint, 20::bigint, 14684.84, 0::bigint, 144::bigint, 9663500.00),
    ('Harbor Sports', 248, 213807.50, 8, 15, 8816.98, 0, 96, 5876000.00) $$,
  'the data is the one of the seed. If not: Run `npx supabase db reset` first');
-- With other data, that is the only failure.
select num_failed() = 0 as is_seed \gset
\if :is_seed

-- Loading the seed moves its dates -------------------------------------------
select results_eq(
  $$ select max(s.sold_on) - min(s.sold_on) from public.sales s join public.organizations o on o.id = s.organization_id
     where o.name in ('Aurora Home Stores', 'Harbor Sports') group by o.id $$,
  array[53, 53], 'the first sale is 53 days before the last one');
select is_empty(
  $$ select 1
     from public.organizations o
     join (
       select organization_id, sold_on as day, greatest(occurred_at, canceled_at) as time from public.sales
       union all
       select organization_id, returned_on, greatest(returned_at, canceled_at) from public.sale_returns
     ) v on v.organization_id = o.id
     where v.day > private.day_at(o.time_zone, now()) or v.time > now() $$,
  'nothing is in the future');

-- The calendars -------------------------------------------------------------
select results_eq(
  $$ select o.name, w.effective_from, w.weekdays::text from public.work_weeks w join public.organizations o on o.id = w.organization_id
     where o.name in ('Aurora Home Stores', 'Harbor Sports') order by o.name $$,
  $$ values ('Aurora Home Stores', '2000-01-01'::date, '{1,2,3,4,5,6}'), ('Harbor Sports', '2000-01-01', '{1,2,3,4,5}') $$,
  'Aurora also works on Saturdays');
select results_eq(
  $$ select o.name, c.day, c.name, c.kind::text, c.repeats, c.effective_from, c.effective_until
     from public.calendar_dates c join public.organizations o on o.id = c.organization_id
     where o.name in ('Aurora Home Stores', 'Harbor Sports') order by c.day $$,
  $$ values
    ('Aurora Home Stores', '2000-01-01'::date, 'New Year''s Day', 'day_off', true, '2000-01-01'::date, null::date),
    ('Aurora Home Stores', '2000-12-25', 'Christmas', 'day_off', true, '2000-01-01', null) $$,
  'and has two yearly days off');
select set_eq(
  $$ select v.organization_id, v.period, v.seller_id, v.effective_from, v.target_amount from public.goal_versions v $$,
  $$ select g.organization_id, g.period, g.seller_id, g.period as effective_from, g.target_amount from public.goals g $$,
  'each goal has one version, from the first day of its month');

-- Back to the dates of the file, only in this transaction.
create temp table moved as
  select organization_id, max(sold_on) - date '2026-12-24' as days from public.sales group by organization_id;
update public.sales s set sold_on = s.sold_on - m.days from moved m where m.organization_id = s.organization_id;
update public.sale_returns r set returned_on = r.returned_on - m.days from moved m where m.organization_id = r.organization_id;

-- The expected numbers -------------------------------------------------------
select pg_temp.act_as_owner('Aurora Home Stores');
select set_eq($$ select * from pg_temp.numbers('2026-12-01') $$, $$ values
  ('Company', 138273.00, 6611.53, 131661.47, 159::bigint, 11::bigint, 5::bigint, 175000.00),
  ('Dorthy Dibbert', 35441.96, 1990.20, 33451.76, 39, 4, 2, 49000),
  ('Hulda Nicolas', 26674.14, 52.95, 26621.19, 31, 1, 0, 29500),
  ('Maxie Ferry', 26927.88, 2497.19, 24430.69, 32, 3, 1, 28000),
  ('Alena Boehm', 23785.33, 120.07, 23665.26, 26, 1, 0, 46500),
  ('Ophelia West', 25443.69, 1951.12, 23492.57, 31, 2, 2, 20000) $$,
  'Aurora, December 2026');
select results_eq(
  $$ select sold, returned, sale_count, return_count, goal from pg_temp.numbers('2026-11-01') where name = 'Company' $$,
  $$ values (193654.35, 8073.31, 210::bigint, 9::bigint, 240000.00) $$, 'Aurora, November 2026');
select results_eq(
  $$ select pg_temp.net_of(d) from unnest(array['2026-12-01', '2026-12-05', '2026-12-24']::date[]) d $$,
  array[368.16, 10933.82, 1557.85], 'Aurora, three days');
select is((select sum((d ->> 'net')::numeric) from jsonb_array_elements(pg_temp.dashboard('2026-12-01') -> 'charts' -> 'days') d),
  131661.47, 'Aurora, the days add up to the net of the company');

reset role;
select pg_temp.act_as_owner('Harbor Sports');
select set_eq($$ select * from pg_temp.numbers('2026-12-01') $$, $$ values
  ('Company', 91810.18, 2617.27, 89192.91, 107::bigint, 4::bigint, 2::bigint, 100000.00),
  ('Evalyn Schultz', 34397.34, 857.10, 33540.24, 36, 1, 0, 40500),
  ('Gerson Hermiston', 32979.15, 1135.56, 31843.59, 43, 1, 1, 26000),
  ('Opal Klocko', 24433.69, 624.61, 23809.08, 28, 2, 1, 32000) $$,
  'Harbor, December 2026');
select results_eq(
  $$ select sold, returned, sale_count, return_count, goal from pg_temp.numbers('2026-11-01') where name = 'Company' $$,
  $$ values (114328.15, 6199.71, 133::bigint, 11::bigint, 145000.00) $$, 'Harbor, November 2026');
select results_eq(
  $$ select pg_temp.net_of(d) from unnest(array['2026-12-11', '2026-12-12', '2026-12-24']::date[]) d $$,
  array[134.63, 9668.69, 3216.81], 'Harbor, three days');
select is(pg_temp.net_of('2026-11-24'), -376.27, 'Harbor, a day with more returns than sales');
select is((select sum((d ->> 'net')::numeric) from jsonb_array_elements(pg_temp.dashboard('2026-12-01') -> 'charts' -> 'days') d),
  89192.91, 'Harbor, the days add up to the net of the company');

reset role;
\else
select skip('the data is not the one of the seed', 14);
\endif
select * from finish();
rollback;
