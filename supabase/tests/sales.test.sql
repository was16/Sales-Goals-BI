-- Recording and canceling sales and returns, who can do it, and the monthly total.
begin;
create extension if not exists pgtap with schema extensions;
select plan(144);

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

-- Days and months relative to Org A's current ones, so that the tests pass on any date.
create function pg_temp.day(days_ahead int) returns date language sql security definer as $$
  select private.day_at('America/Sao_Paulo', now()) + days_ahead;
$$;
create function pg_temp.month(months_ahead int) returns date language sql security definer as $$
  select (private.month_at('America/Sao_Paulo', now()) + make_interval(months => months_ahead))::date;
$$;

-- Org A's sale with the number, whoever asks, and the latest return of a sale.
create function pg_temp.sale(sale_number int) returns uuid language sql security definer as $$
  select id from public.sales
  where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and number = sale_number;
$$;
create function pg_temp.return_of(sale_number int) returns uuid language sql security definer as $$
  select id from public.sale_returns
  where sale_id = pg_temp.sale(sale_number) and canceled_at is null;
$$;
create function pg_temp.total(months_ahead int) returns numeric language sql as $$
  select public.sales_total('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.month(months_ahead));
$$;

-- One line of a sale.
create function pg_temp.items(price numeric, product_id uuid default 'a6000000-0000-0000-0000-000000000001')
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', product_id, 'price', price));
$$;
-- The same line in the log.
create function pg_temp.logged(price numeric) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('name', 'Consultation', 'price', price, 'list_price', 100));
$$;
-- The code of the error of a call, with its detail and its hint.
create function pg_temp.refusal(call text) returns text language plpgsql as $$
declare
  detail text;
  hint text;
begin
  execute call;
  return 'accepted';
exception when others then
  get stacked diagnostics detail = pg_exception_detail, hint = pg_exception_hint;
  return concat_ws(' ', sqlstate, nullif(detail, ''), nullif(hint, ''));
end;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'seller@b.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004', 'seller', 'Bia'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Seller B');
insert into public.products (id, organization_id, name, code, price, archived_at) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Consultation', 'CONSULT', 100, null),
  ('a6000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'Installation', 'INSTALL', 250.10, null),
  ('a6000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'Old course', 'OLD', 80, now()),
  ('a6000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'Delivery', 'DELIVERY', 250, null),
  ('b6000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Product B', 'CONSULT', 10, null);
-- For a sale with 50 lines.
insert into public.products (id, organization_id, name, code, price)
select ('a6000000-0000-0000-0000-000000000' || n)::uuid, 'aaaaaaaa-0000-0000-0000-000000000000', 'Service ' || n, 'SERVICE-' || n, 1
from generate_series(101, 150) n;
-- Ana can do everything with her sales. Bia keeps the defaults, so she can only record.
insert into public.seller_permissions (organization_id, seller_id, permission) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', 'cancel_sales'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', 'return_sales');

-- Days -----------------------------------------------------------------------
select is(private.day_at('America/Sao_Paulo', '2026-12-16 02:59:59+00'), '2026-12-15'::date, 'one second before local midnight is still the same day');
select is(private.day_at('America/Sao_Paulo', '2026-12-16 03:00:00+00'), '2026-12-16'::date, 'the next day starts at local midnight');
select is(private.day_at('America/Sao_Paulo', '2027-01-01 02:59:59+00'), '2026-12-31'::date, 'one second before local midnight is still December');
select is(private.day_at('America/Sao_Paulo', '2027-01-01 03:00:00+00'), '2027-01-01'::date, 'January starts at local midnight');

-- Recording ------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is(public.current_day('aaaaaaaa-0000-0000-0000-000000000000'), pg_temp.day(0), 'a seller gets the current day');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(100.50)), 1, 'the first sale of an organization has number 1');
select results_eq(
  $$ select seller_id, amount, sold_on, occurred_at, canceled_at from public.sales $$,
  $$ values ('a1000000-0000-0000-0000-000000000003'::uuid, 100.50, pg_temp.day(0), now(), null::timestamptz) $$,
  'a seller records in their own name, today');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(50), 'a1000000-0000-0000-0000-000000000003'), 2, 'the next one has number 2, and a seller can name themselves');
select ok(pg_temp.refused($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(50), 'a1000000-0000-0000-0000-000000000004') $$), 'a seller cannot record for a colleague');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select is(public.record_sale('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.items(10, 'b6000000-0000-0000-0000-000000000001')), 1, 'another organization has its own numbers');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(200), 'a1000000-0000-0000-0000-000000000004'), 3, 'a manager records for a seller');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(300), 'a1000000-0000-0000-0000-000000000003'), 4, 'and so does an owner');
select results_eq(
  $$ select number, seller_id, amount from public.sales where number > 2 order by number $$,
  $$ values (3, 'a1000000-0000-0000-0000-000000000004'::uuid, 200.00), (4, 'a1000000-0000-0000-0000-000000000003', 300.00) $$,
  'both sales count for the chosen seller');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1), 'a1000000-0000-0000-0000-000000000001') $$, 'SG004', null, 'an owner cannot be credited');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1), 'a1000000-0000-0000-0000-000000000002') $$, 'SG004', null, 'a manager cannot be credited');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1)) $$, 'SG004', null, 'an owner must choose a seller');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1), 'b1000000-0000-0000-0000-000000000002') $$, 'SG004', null, 'a seller of another organization cannot be credited');

-- Lines and amounts ----------------------------------------------------------
reset role;
-- A sale of last month, which can be returned.
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1001, 'a1000000-0000-0000-0000-000000000003', 500, pg_temp.month(-1));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is(pg_temp.refusal(format('select public.record_sale(%L, %L)', 'aaaaaaaa-0000-0000-0000-000000000000', v.items)), v.refusal, 'sale: ' || v.name)
from (values
  (null, 'SG027', 'no list'),
  ('{}', 'SG027', 'an object'),
  ('[]', 'SG027', 'no lines'),
  ((select jsonb_agg(pg_temp.items(1) -> 0)::text from generate_series(1, 51)), 'SG027', '51 lines'),
  ('[1]', 'SG028 0 product_id', 'a line that is not an object'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":7,"price":1}]', 'SG028 1 product_id', 'a number as product'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001"}]', 'SG028 0 price', 'no price'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":"1"}]', 'SG028 0 price', 'a text as price'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":0}]', 'SG028 0 price', 'a price of zero'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":10.005}]', 'SG028 0 price', 'a price with a third decimal, which is not rounded'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"a6000000-0000-0000-0000-000000000001","price":10000000000}]', 'SG028 1 price', 'a price over the limit'),
  ('[{"product_id":"b6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"x","price":1}]', 'SG029 0,2', 'an unknown product and one of another organization'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"a6000000-0000-0000-0000-000000000003","price":1}]', 'SG030 1', 'an archived product'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000003","price":1}, {"product_id":"x","price":1}]', 'SG029 1', 'an archived and an unknown product'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":9999999999.99}, {"product_id":"a6000000-0000-0000-0000-000000000002","price":0.01}]', 'SG031', 'a total over the limit'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"a6000000-0000-0000-0000-000000000001","price":2}, {"product_id":"a6000000-0000-0000-0000-000000000001","price":1}]', 'SG041 1,2', 'the same product three times'),
  ('[{"product_id":"a6000000-0000-0000-0000-000000000001","price":1}, {"product_id":"a6000000-0000-0000-0000-000000000002","price":1}, {"product_id":"A6000000-0000-0000-0000-000000000001","price":1}]', 'SG041 2', 'the same product, with its id in capital letters')
) as v (items, refusal, name);
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), null) $$, 'SG005', null, 'return: a missing amount is refused');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 'NaN') $$, 'SG005', null, 'return: NaN is refused');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 0) $$, 'SG005', null, 'return: zero is refused');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), -1) $$, 'SG005', null, 'return: a negative amount is refused');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 10.005) $$, 'SG005', null, 'return: a third decimal is refused, not rounded');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 10000000000) $$, 'SG005', null, 'return: an amount over the limit is refused');
reset role;
select is((select sale_count from public.organizations where id = 'aaaaaaaa-0000-0000-0000-000000000000'), 4, 'refused sales do not use a number');
select is_empty($$ select id from public.sale_returns where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'and refused returns leave nothing behind');

-- Canceling a sale -----------------------------------------------------------
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1002, 'a1000000-0000-0000-0000-000000000003', 80, pg_temp.day(-1));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select set_config('test.total', pg_temp.total(0)::text, true);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(2)) $$, 'a seller cancels their own sale of today');
select results_eq(
  $$ select amount, canceled_at from public.sales where number = 2 $$,
  $$ values (50.00, now()) $$, 'it stays, marked as canceled');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.total(0), current_setting('test.total')::numeric - 50, 'and leaves the total');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(2)) $$, 'SG009', null, 'it cannot be canceled again');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1002)) $$, 'SG010', null, 'a sale of yesterday cannot be canceled, not even by the owner');

-- Only a time zone change can leave a return on a sale of today.
reset role;
insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(4), 10, pg_temp.day(0));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(4)) $$, 'SG011', null, 'a sale with a return cannot be canceled');
select lives_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(4)) $$, 'a manager cancels the return');
select lives_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(4)) $$, 'and then any sale of today');

-- Returning ------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1), 1) $$, 'SG012', null, 'a sale of today cannot be returned');
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on, canceled_at) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1003, 'a1000000-0000-0000-0000-000000000003', 70, pg_temp.day(-1), now());
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1003), 1) $$, 'SG009', null, 'a canceled sale cannot be returned');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 500.01) $$, 'SG013', null, 'a first return cannot be above the whole sale');

select set_config('test.total', pg_temp.total(0)::text, true), set_config('test.last_total', pg_temp.total(-1)::text, true);
select lives_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 200.25) $$, 'a seller returns part of their own sale');
select results_eq(
  $$ select sale_id, amount, returned_on, returned_at, canceled_at from public.sale_returns where canceled_at is null $$,
  $$ values (pg_temp.sale(1001), 200.25, pg_temp.day(0), now(), null::timestamptz) $$,
  'the return counts today');
select is(pg_temp.total(-1), current_setting('test.last_total')::numeric, 'the total of the month of the sale does not change');
select is(pg_temp.total(0), current_setting('test.total')::numeric - 200.25, 'the total of the current month goes down');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 299.76) $$, 'SG013', null, 'one cent above the amount left is refused');
select lives_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 299.75) $$, 'the rest can be returned');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 0.01) $$, 'SG013', null, 'then not even one cent more');

-- Canceling a return ---------------------------------------------------------
select set_config('test.return', (select id::text from public.sale_returns where amount = 299.75), true);
select lives_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', current_setting('test.return')::uuid) $$, 'a seller cancels a return of today');
select results_eq(
  $$ select amount, canceled_at from public.sale_returns where id = current_setting('test.return')::uuid $$,
  $$ values (299.75, now()) $$, 'it stays, marked as canceled');
select is(pg_temp.total(0), current_setting('test.total')::numeric - 200.25, 'and stops counting');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', current_setting('test.return')::uuid) $$, 'SG009', null, 'it cannot be canceled again');
select lives_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1001), 299.75) $$, 'its amount can be returned again');
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1004, 'a1000000-0000-0000-0000-000000000003', 60, pg_temp.day(-2));
insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1004), 20, pg_temp.day(-1));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1004)) $$, 'SG010', null, 'a return of yesterday cannot be canceled');

-- The audit log --------------------------------------------------------------
select set_eq(
  $$ select pg_temp.author(id), entity, entity_id, payload from public.audit_log where action = 'sale.recorded' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000003'::uuid, 'sale', pg_temp.sale(1), jsonb_build_object('number', 1, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 100.50, 'items', pg_temp.logged(100.50))),
    ('a0000000-0000-0000-0000-000000000003', 'sale', pg_temp.sale(2), jsonb_build_object('number', 2, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 50, 'items', pg_temp.logged(50))),
    ('a0000000-0000-0000-0000-000000000002', 'sale', pg_temp.sale(3), jsonb_build_object('number', 3, 'seller_id', 'a1000000-0000-0000-0000-000000000004', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 200, 'items', pg_temp.logged(200))),
    ('a0000000-0000-0000-0000-000000000001', 'sale', pg_temp.sale(4), jsonb_build_object('number', 4, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 300, 'items', pg_temp.logged(300))) $$,
  'each sale is logged with its author, number, seller, day, currency, amount and products');
select set_eq(
  $$ select pg_temp.author(id), entity, entity_id, payload from public.audit_log where action = 'sale.canceled' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000003'::uuid, 'sale', pg_temp.sale(2), jsonb_build_object('number', 2, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 50)),
    ('a0000000-0000-0000-0000-000000000002', 'sale', pg_temp.sale(4), jsonb_build_object('number', 4, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 300)) $$,
  'so is each cancellation');
select set_eq(
  $$ select pg_temp.author(id), entity, payload from public.audit_log where action = 'return.recorded' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000003'::uuid, 'sale_return', jsonb_build_object('sale_number', 1001, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 200.25)),
    ('a0000000-0000-0000-0000-000000000003', 'sale_return', jsonb_build_object('sale_number', 1001, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 299.75)) $$,
  'each return is logged with the number of its sale');
select set_eq(
  $$ select pg_temp.author(id), entity, payload from public.audit_log where action = 'return.canceled' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, 'sale_return', jsonb_build_object('sale_number', 4, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 10)),
    ('a0000000-0000-0000-0000-000000000003', 'sale_return', jsonb_build_object('sale_number', 1001, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 299.75)) $$,
  'and so is each canceled return');
select is_empty(
  $$ select l.id from public.audit_log l where l.entity = 'sale_return'
     and not exists (select 1 from public.sale_returns r where r.id = l.entity_id) $$,
  'each entry about a return points to it');
select is((select count(*) from public.audit_log where action <> 'access.refused'), 11::bigint, 'one entry for each write, and none for refused ones');

-- Permissions ----------------------------------------------------------------
-- Bia has a sale of today (3) and one of yesterday with a return of today.
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1005, 'a1000000-0000-0000-0000-000000000004', 90, pg_temp.day(-1));
insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 30, pg_temp.day(0));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select ok(pg_temp.refused($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(3)) $$), 'without permission, a seller cannot cancel their own sale');
select ok(pg_temp.refused($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 1) $$), 'nor return it');
select ok(pg_temp.refused($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$), 'nor cancel its return');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(pg_temp.refused($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(3)) $$, 'SG008'), 'a seller cannot cancel the sale of a colleague');
select ok(pg_temp.refused($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001') $$, 'SG008'), 'with the same error as for an unknown sale');
select ok(pg_temp.refused($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 1) $$, 'SG008'), 'a seller cannot return the sale of a colleague');
select ok(pg_temp.refused($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001', 1) $$, 'SG008'), 'with the same error as for an unknown sale');
select ok(pg_temp.refused($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$, 'SG008'), 'a seller cannot cancel the return of a colleague');
select ok(pg_temp.refused($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001') $$, 'SG008'), 'with the same error as for an unknown return');

reset role;
delete from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000004';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select ok(pg_temp.refused($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1)) $$), 'without permission, a seller cannot record');

-- Reading --------------------------------------------------------------------
select set_eq('select number from public.sales', array[3, 1005], 'a seller always reads their own sales, and no others');
select results_eq('select amount from public.sale_returns', array[30.00], 'and only the returns of those sales');
select is(pg_temp.total(0) + pg_temp.total(-1), 260.00, 'their total has only their own rows');
select is_empty('select permission from public.seller_permissions', 'a seller does not read the permissions of a colleague');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select set_eq(
  'select seller_id, permission::text from public.seller_permissions',
  $$ values ('a1000000-0000-0000-0000-000000000003'::uuid, 'record_sales'), ('a1000000-0000-0000-0000-000000000003', 'cancel_sales'), ('a1000000-0000-0000-0000-000000000003', 'return_sales'), ('a1000000-0000-0000-0000-000000000003', 'view_own_progress'), ('a1000000-0000-0000-0000-000000000003', 'view_company_progress'), ('a1000000-0000-0000-0000-000000000003', 'view_ranking'), ('a1000000-0000-0000-0000-000000000003', 'view_charts'), ('a1000000-0000-0000-0000-000000000003', 'view_top_products') $$,
  'a seller reads their own permissions');
select is_empty('select id from public.sales where number = 3', 'the number of a colleague''s sale finds nothing');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select set_eq('select number from public.sales', array[1, 2, 3, 4, 1001, 1002, 1003, 1004, 1005], 'a manager reads every sale');
select is((select count(*) from public.sale_returns), 6::bigint, 'and every return');

-- Totals ---------------------------------------------------------------------
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on)
  select 'aaaaaaaa-0000-0000-0000-000000000000', 2000 + i, 'a1000000-0000-0000-0000-000000000003', 0.01 * i, pg_temp.month(-4) + i % 28
  from generate_series(1, 1001) as i;
insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(3001), 7.01, pg_temp.month(-3));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.total(-4), 5015.01, 'the total adds more than 1,000 sales exactly, in a month without returns');
select is(pg_temp.total(-3), -7.01, 'a month with only returns has a negative total');
select is(pg_temp.total(-5), 0::numeric, 'a month without either has a total of zero');

-- Changing the time zone -----------------------------------------------------
create temporary table days_before as
  select id, sold_on as day from public.sales union all select id, returned_on from public.sale_returns;
select set_config('test.totals', (select string_agg(pg_temp.total(-i)::text, ' ' order by i) from generate_series(0, 4) i), true);
-- At any moment, at least one of these is on another day than São Paulo.
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Pacific/Kiritimati') $$, 'the time zone moves forward');
select set_eq(
  'select id, sold_on from public.sales union all select id, returned_on from public.sale_returns',
  'select id, day from days_before', 'no sale or return changes its day');
select is((select string_agg(pg_temp.total(-i)::text, ' ' order by i) from generate_series(0, 4) i), current_setting('test.totals'), 'and no total changes');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Pacific/Pago_Pago') $$, 'the time zone moves back');
select set_eq(
  'select id, sold_on from public.sales union all select id, returned_on from public.sale_returns',
  'select id, day from days_before', 'no sale or return changes its day');
select is((select string_agg(pg_temp.total(-i)::text, ' ' order by i) from generate_series(0, 4) i), current_setting('test.totals'), 'and no total changes');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'America/Sao_Paulo') $$, 'the time zone is restored');

-- Each write and its entry succeed or fail together --------------------------
reset role;
create function private.refuse_audit() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is unavailable' using errcode = 'P0001';
end;
$$;
create trigger refuse_audit before insert on public.audit_log
  for each row execute function private.refuse_audit();
create temporary table sales_before as select * from public.sales;
create temporary table returns_before as select * from public.sale_returns;

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.items(1), 'a1000000-0000-0000-0000-000000000003') $$, 'P0001', null, 'a sale is not recorded without its entry');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1)) $$, 'P0001', null, 'a sale is not canceled without its entry');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1002), 1) $$, 'P0001', null, 'a return is not registered without its entry');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$, 'P0001', null, 'a return is not canceled without its entry');
reset role;
select set_eq('select * from public.sales', 'select * from sales_before', 'the sales are unchanged');
select set_eq('select * from public.sale_returns', 'select * from returns_before', 'the returns are unchanged');
select is((select sale_count from public.organizations where id = 'aaaaaaaa-0000-0000-0000-000000000000'), 4, 'and no number was used');
drop trigger refuse_audit on public.audit_log;

-- Products -------------------------------------------------------------------
create function pg_temp.product_sale(sale_number int, lines jsonb) returns void language plpgsql as $$
declare
  number int := public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', lines, 'a1000000-0000-0000-0000-000000000003');
begin
  if number <> sale_number then
    raise exception 'The sale has number %', number;
  end if;
end;
$$;
-- Returns start on the day after the sale.
create function pg_temp.move_to_yesterday(sale_number int) returns void language sql security definer as $$
  update public.sales set sold_on = pg_temp.day(-1) where id = pg_temp.sale(sale_number);
$$;
-- Some lines of a sale, by position.
create function pg_temp.lines(sale_number int, variadic positions int[]) returns jsonb language sql security definer as $$
  select jsonb_agg(jsonb_build_object('sale_item_id', i.id) order by i.position)
  from public.sale_items i where i.sale_id = pg_temp.sale(sale_number) and i.position = any (positions);
$$;
create function pg_temp.return_lines(sale_number int, amount numeric, items jsonb) returns text language sql as $$
  select pg_temp.refusal(format('select public.return_sale(%L, %L, %L, %L)', 'aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(sale_number), amount, items));
$$;
-- The net amount of the month and the returns in full of Ana, on the dashboard.
create function pg_temp.numbers() returns numeric[] language sql as $$
  select array[
    (d -> 'company' ->> 'sold')::numeric - (d -> 'company' ->> 'returned')::numeric,
    (select (s ->> 'full_return_count')::numeric from jsonb_array_elements(d -> 'ranking') s where s ->> 'name' = 'Ana')
  ]
  from public.dashboard('aaaaaaaa-0000-0000-0000-000000000000') d;
$$;

-- The numbers in test.numbers, plus these.
create function pg_temp.changed(net numeric, full_returns numeric) returns numeric[] language sql as $$
  select array[n[1] + net, n[2] + full_returns] from (select current_setting('test.numbers')::numeric[] as n) v;
$$;

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.product_sale(5, pg_temp.items(59.97) || pg_temp.items(250.10, 'a6000000-0000-0000-0000-000000000002')) $$, 'a sale can have several products');
select is((select amount from public.sales where number = 5), 310.07, 'its amount is the sum of its lines');
select lives_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'Home consultation', 120, 'HOME') $$, 'a product changes');
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', true) $$, 'and the other one is archived');
select results_eq(
  $$ select position::int, product_id, name, code, list_price, price from public.sale_items where sale_id = pg_temp.sale(5) order by position $$,
  $$ values
    (1, 'a6000000-0000-0000-0000-000000000001'::uuid, 'Consultation', 'CONSULT', 100.00, 59.97),
    (2, 'a6000000-0000-0000-0000-000000000002', 'Installation', 'INSTALL', 250.10, 250.10) $$,
  'the lines keep the name, the code and the price of the list of when they were sold');
select lives_ok($$ select pg_temp.product_sale(6, pg_temp.items(250) || pg_temp.items(250, 'a6000000-0000-0000-0000-000000000004')) $$, 'a sale of two products of 250.00');
select lives_ok($$ select pg_temp.product_sale(7, (select jsonb_agg(pg_temp.items(0.01, ('a6000000-0000-0000-0000-000000000' || n)::uuid) -> 0) from generate_series(101, 150) n)) $$, '50 lines are accepted');
select is(pg_temp.return_lines(6, 500, pg_temp.lines(6, 1, 2)), 'SG012', 'products cannot be returned on the day of the sale');
select pg_temp.move_to_yesterday(n) from unnest(array[5, 6]) n;

-- The customer paid 500.00 and got 450.00 back.
select set_config('test.numbers', pg_temp.numbers()::text, true);
select is(pg_temp.return_lines(6, 450, pg_temp.lines(6, 1, 2)), 'accepted', 'all the products come back, with a lower refund');
select results_eq(
  $$ select amount, fee, returned_on from public.sale_returns where sale_id = pg_temp.sale(6) $$,
  $$ values (500.00, 50.00, pg_temp.day(0)) $$, 'the return has the value of the products, and the rest is a fee');
select results_eq(
  $$ select l.payload from public.audit_log l join public.sale_returns r on r.id = l.entity_id where l.action = 'return.recorded' and r.sale_id = pg_temp.sale(6) $$,
  $$ values (jsonb_build_object('sale_number', 6, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 500, 'fee', 50,
    'items', '[{"name": "Home consultation", "price": 250, "list_price": 120}, {"name": "Delivery", "price": 250, "list_price": 250}]'::jsonb)) $$,
  'the log has the products and the fee');
select is(pg_temp.numbers(), pg_temp.changed(-500, 1), 'the sale loses its whole value, and is a return in full');
select is(pg_temp.return_lines(6, 0, pg_temp.lines(6, 1, 2)), 'SG033 0,1', 'no products are left');
select lives_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(6)) $$, 'the return is canceled');
select is(pg_temp.numbers(), pg_temp.changed(0, 0), 'and stops counting');
select is(pg_temp.return_lines(6, 250, pg_temp.lines(6, 1)), 'accepted', 'then the products can be returned again, one by one');
select is(pg_temp.numbers(), pg_temp.changed(-250, 0), 'one product is not a return in full');
select is(pg_temp.return_lines(6, 0, pg_temp.lines(6, 1, 2)), 'SG033 0', 'the same product cannot come back twice');
select is(pg_temp.return_lines(6, 0, pg_temp.lines(6, 2)), 'accepted', 'the other one, without giving money back');
select is(pg_temp.numbers(), pg_temp.changed(-500, 1), 'both together are a return in full');

-- Refused returns.
select is(pg_temp.return_lines(v.sale_number, v.amount, v.items), v.refusal, 'return: ' || v.name)
from (values
  (5, 0, null, 'SG032', 'a sale with products needs them'),
  (1002, 10, pg_temp.lines(5, 1), 'SG032', 'a sale without products cannot have them'),
  (5, 0, '{}', 'SG027', 'products that are not a list'),
  (5, 0, '[]', 'SG027', 'no products'),
  (5, 0, '[{"sale_item_id": 1}]', 'SG028 0 sale_item_id', 'a number as line'),
  (5, 0, pg_temp.lines(5, 1) || pg_temp.lines(6, 1), 'SG028 1 sale_item_id', 'a line of another sale'),
  (5, 0, pg_temp.lines(5, 1, 2) || pg_temp.lines(5, 1), 'SG028 2 sale_item_id', 'a repeated line'),
  (5, null, pg_temp.lines(5, 1), 'SG005', 'no refund'),
  (5, 'NaN', pg_temp.lines(5, 1), 'SG005', 'NaN as refund'),
  (5, -1, pg_temp.lines(5, 1), 'SG005', 'a negative refund'),
  (5, 1.005, pg_temp.lines(5, 1), 'SG005', 'a refund with a third decimal'),
  (5, 59.98, pg_temp.lines(5, 1), 'SG034', 'a refund one cent above the value of the products')
) as v (sale_number, amount, items, refusal, name);
select is_empty($$ select 1 from public.sale_returns where sale_id = pg_temp.sale(5) $$, 'and none of them leaves anything behind');
select is(pg_temp.return_lines(5, 310.07, pg_temp.lines(5, 1, 2)), 'accepted', 'a product archived after the sale does not stop the return');
select results_eq(
  $$ select r.amount, r.fee, i.position::int from public.sale_returns r
     join public.sale_return_items u on u.return_id = r.id join public.sale_items i on i.id = u.sale_item_id
     where r.sale_id = pg_temp.sale(5) order by 3 $$,
  $$ values (310.07, 0.00, 1), (310.07, 0.00, 2) $$, 'and without a fee, the refund is the value of the products');
select is(pg_temp.return_lines(1002, 10, null), 'accepted', 'a sale without products is returned by amount');
select results_eq(
  $$ select r.amount, r.fee, count(u.*) from public.sale_returns r left join public.sale_return_items u on u.return_id = r.id where r.sale_id = pg_temp.sale(1002) group by r.id $$,
  $$ values (10.00, 0.00, 0::bigint) $$, 'without a fee and without products');
reset role;

select * from finish();
rollback;
