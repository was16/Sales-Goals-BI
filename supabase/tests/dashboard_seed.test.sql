-- Compares the dashboard with numbers calculated from the text of supabase/seed.sql, without the
-- database. Only works while the sales, returns and goals are the ones of the seed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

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

create function pg_temp.numbers(month date) returns table (
  name text, sold numeric, returned numeric, net numeric,
  sale_count bigint, return_count bigint, full_return_count bigint, goal numeric
) language sql as $$
  with d as (select pg_temp.dashboard(month) as data)
  select 'Company', c.sold, c.returned, c.sold - c.returned, c.sale_count, c.return_count,
    c.full_return_count, c.goal
  from d, jsonb_to_record(d.data -> 'company') as c (sold numeric, returned numeric, sale_count bigint, return_count bigint, full_return_count bigint, goal numeric)
  union all
  select s.name, s.sold, s.returned, s.sold - s.returned, s.sale_count, s.return_count, s.full_return_count, s.goal
  from d, jsonb_to_recordset(d.data -> 'ranking') as s (name text, sold numeric, returned numeric, sale_count bigint, return_count bigint, full_return_count bigint, goal numeric);
$$;

create function pg_temp.full_returns_of_sellers(month date) returns bigint language sql as $$
  select sum(n.full_return_count)::bigint from pg_temp.numbers(month) n where n.name <> 'Company';
$$;
create function pg_temp.products(month date) returns table (name text, sale_count bigint, amount numeric) language sql as $$
  select * from jsonb_to_recordset(pg_temp.dashboard(month) -> 'products') as p (name text, sale_count bigint, amount numeric);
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
    ('Aurora Home Stores', 398::bigint, 340173.48, 22::bigint, 22::bigint, 11674.29, 0::bigint, 144::bigint, 9663500.00),
    ('Harbor Sports', 246, 208912.00, 11, 16, 8001.83, 0, 96, 5876000.00) $$,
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

-- The products --------------------------------------------------------------
-- Only the sales of the first three days have none.
select is_empty(
  $$ select s.id
     from public.sales s
     join public.organizations o on o.id = s.organization_id
     left join (select sale_id, sum(price) as amount from public.sale_items group by sale_id) i on i.sale_id = s.id
     where o.name in ('Aurora Home Stores', 'Harbor Sports')
       and case
         when s.sold_on < (select min(f.sold_on) + 3 from public.sales f where f.organization_id = s.organization_id) then i.amount is not null
         else i.amount is distinct from s.amount
       end $$,
  'the amount of each sale is the sum of its lines');
select is_empty(
  $$ select r.id
     from public.sale_returns r
     join public.organizations o on o.id = r.organization_id
     left join (
       select u.return_id, sum(i.price) as amount
       from public.sale_return_items u join public.sale_items i on i.id = u.sale_item_id
       group by u.return_id
     ) v on v.return_id = r.id
     where o.name in ('Aurora Home Stores', 'Harbor Sports')
       and case
         when exists (select 1 from public.sale_items i where i.sale_id = r.sale_id) then v.amount is distinct from r.amount
         else v.amount is not null
       end $$,
  'and the one of each return is the value of its products');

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
  ('Company', 156641.25, 7746.10, 148895.15, 177::bigint, 15::bigint, 13::bigint, 175000.00),
  ('Dorthy Dibbert', 30240.75, 250.00, 29990.75, 43, 1, 1, 49000),
  ('Hulda Nicolas', 32539.05, 2208.60, 30330.45, 42, 4, 3, 29500),
  ('Alena Boehm', 33139.95, 2885.00, 30254.95, 32, 6, 6, 46500),
  ('Maxie Ferry', 27402.35, 2125.00, 25277.35, 29, 2, 2, 28000),
  ('Ophelia West', 33319.15, 277.50, 33041.65, 31, 2, 1, 20000) $$,
  'Aurora, December 2026');
select results_eq(
  $$ select sold, returned, sale_count, return_count, goal from pg_temp.numbers('2026-11-01') where name = 'Company' $$,
  $$ values (161937.00, 3928.19, 199::bigint, 7::bigint, 240000.00) $$, 'Aurora, November 2026');
select results_eq(
  $$ select pg_temp.net_of(d) from unnest(array['2026-12-05', '2026-12-12', '2026-12-24']::date[]) d $$,
  array[7989.55, 5206.20, 5538.80], 'Aurora, three days');
select is((select sum((d ->> 'net')::numeric) from jsonb_array_elements(pg_temp.dashboard('2026-12-01') -> 'charts' -> 'days') d),
  148895.15, 'Aurora, the days add up to the net of the company');
select is(pg_temp.full_returns_of_sellers('2026-12-01'), 13::bigint, 'Aurora, the sales returned in full of the sellers add up to the ones of the company');
select set_eq($$ select * from pg_temp.products('2026-12-01') $$, $$ values
  ('Delivery and assembly', 55::bigint, 2438.55),
  ('Home consultation', 70, 17197.50),
  ('Installation', 59, 24355.80),
  ('Decor plan, 1 month', 61, 13156.00),
  ('Decor plan, 6 months', 49, 57917.30),
  ('Decor plan, 12 months', 17, 33830.00) $$,
  'Aurora, products of December 2026');
select set_eq($$ select * from pg_temp.products('2026-11-01') $$, $$ values
  ('Delivery and assembly', 60::bigint, 2683.80),
  ('Home consultation', 67, 16537.50),
  ('Installation', 62, 25716.60),
  ('Decor plan, 1 month', 58, 12526.80),
  ('Decor plan, 6 months', 35, 40888.40),
  ('Decor plan, 12 months', 13, 25332.70),
  ('Holiday decoration', 48, 15203.20) $$,
  'Aurora, products of November 2026, one of them archived since then');

reset role;
select pg_temp.act_as_owner('Harbor Sports');
select set_eq($$ select * from pg_temp.numbers('2026-12-01') $$, $$ values
  ('Company', 90029.51, 4202.21, 85827.30, 105::bigint, 7::bigint, 4::bigint, 100000.00),
  ('Evalyn Schultz', 29860.30, 1945.00, 27915.30, 37, 2, 1, 40500),
  ('Opal Klocko', 30539.47, 1638.40, 28901.07, 39, 1, 1, 32000),
  ('Gerson Hermiston', 29629.74, 618.81, 29010.93, 29, 4, 2, 26000) $$,
  'Harbor, December 2026');
select results_eq(
  $$ select sold, returned, sale_count, return_count, goal from pg_temp.numbers('2026-11-01') where name = 'Company' $$,
  $$ values (113724.49, 3799.62, 130::bigint, 9::bigint, 145000.00) $$, 'Harbor, November 2026');
select results_eq(
  $$ select pg_temp.net_of(d) from unnest(array['2026-12-11', '2026-12-12', '2026-12-24']::date[]) d $$,
  array[6819.10, 5223.02, 5814.41], 'Harbor, three days');
select is(pg_temp.net_of('2026-11-17'), -1415.30, 'Harbor, a day with more returns than sales');
select is((select sum((d ->> 'net')::numeric) from jsonb_array_elements(pg_temp.dashboard('2026-12-01') -> 'charts' -> 'days') d),
  85827.30, 'Harbor, the days add up to the net of the company');
select is(pg_temp.full_returns_of_sellers('2026-12-01'), 4::bigint, 'Harbor, the sales returned in full of the sellers add up to the ones of the company');
select set_eq($$ select * from pg_temp.products('2026-12-01') $$, $$ values
  ('Racket stringing', 29::bigint, 1154.00),
  ('Bike service', 26, 2451.00),
  ('Running shoes', 36, 4990.24),
  ('Tennis racket', 33, 7387.62),
  ('Training plan, 3 months', 37, 17419.20),
  ('Yoga mat', 21, 1235.74),
  ('Road bike', 28, 51189.50) $$,
  'Harbor, products of December 2026');
select set_eq($$ select * from pg_temp.products('2026-11-01') $$, $$ values
  ('Racket stringing', 29::bigint, 1133.60),
  ('Bike service', 32, 2981.10),
  ('Running shoes', 40, 5514.88),
  ('Tennis racket', 21, 4693.28),
  ('Training plan, 3 months', 43, 20385.60),
  ('Yoga mat', 18, 1070.41),
  ('Road bike', 34, 61272.00) $$,
  'Harbor, products of November 2026');

reset role;
\else
select skip('the data is not the one of the seed', 22);
\endif
select * from finish();
rollback;
