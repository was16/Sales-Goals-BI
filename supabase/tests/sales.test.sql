-- Recording and canceling sales and returns, who can do it, and the monthly total.
begin;
create extension if not exists pgtap with schema extensions;
select plan(96);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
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
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 100.50), 1, 'the first sale of an organization has number 1');
select results_eq(
  $$ select seller_id, amount, sold_on, occurred_at, canceled_at from public.sales $$,
  $$ values ('a1000000-0000-0000-0000-000000000003'::uuid, 100.50, pg_temp.day(0), now(), null::timestamptz) $$,
  'a seller records in their own name, today');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 50, 'a1000000-0000-0000-0000-000000000003'), 2, 'the next one has number 2, and a seller can name themselves');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 50, 'a1000000-0000-0000-0000-000000000004') $$, '42501', null, 'a seller cannot record for a colleague');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select is(public.record_sale('bbbbbbbb-0000-0000-0000-000000000000', 10), 1, 'another organization has its own numbers');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 200, 'a1000000-0000-0000-0000-000000000004'), 3, 'a manager records for a seller');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 300, 'a1000000-0000-0000-0000-000000000003'), 4, 'and so does an owner');
select results_eq(
  $$ select number, seller_id, amount from public.sales where number > 2 order by number $$,
  $$ values (3, 'a1000000-0000-0000-0000-000000000004'::uuid, 200.00), (4, 'a1000000-0000-0000-0000-000000000003', 300.00) $$,
  'both sales count for the chosen seller');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000001') $$, 'SG004', null, 'an owner cannot be credited');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000002') $$, 'SG004', null, 'a manager cannot be credited');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1) $$, 'SG004', null, 'an owner must choose a seller');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000002') $$, 'SG004', null, 'a seller of another organization cannot be credited');

-- Amounts --------------------------------------------------------------------
reset role;
-- A sale of last month, which can be returned.
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1001, 'a1000000-0000-0000-0000-000000000003', 500, pg_temp.month(-1));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', null) $$, 'SG005', null, 'sale: a missing amount is refused');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 'NaN') $$, 'SG005', null, 'sale: NaN is refused');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 0) $$, 'SG005', null, 'sale: zero is refused');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', -1) $$, 'SG005', null, 'sale: a negative amount is refused');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 10.005) $$, 'SG005', null, 'sale: a third decimal is refused, not rounded');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 10000000000) $$, 'SG005', null, 'sale: an amount over the limit is refused');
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
    ('a0000000-0000-0000-0000-000000000003'::uuid, 'sale', pg_temp.sale(1), jsonb_build_object('number', 1, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 100.50)),
    ('a0000000-0000-0000-0000-000000000003', 'sale', pg_temp.sale(2), jsonb_build_object('number', 2, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 50)),
    ('a0000000-0000-0000-0000-000000000002', 'sale', pg_temp.sale(3), jsonb_build_object('number', 3, 'seller_id', 'a1000000-0000-0000-0000-000000000004', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 200)),
    ('a0000000-0000-0000-0000-000000000001', 'sale', pg_temp.sale(4), jsonb_build_object('number', 4, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.day(0), 'currency', 'BRL', 'amount', 300)) $$,
  'each sale is logged with its author, number, seller, day, currency and amount');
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
select is((select count(*) from public.audit_log), 11::bigint, 'one entry for each write, and none for refused ones');

-- Permissions ----------------------------------------------------------------
-- Bia has a sale of today (3) and one of yesterday with a return of today.
reset role;
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1005, 'a1000000-0000-0000-0000-000000000004', 90, pg_temp.day(-1));
insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 30, pg_temp.day(0));
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(3)) $$, '42501', null, 'without permission, a seller cannot cancel their own sale');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 1) $$, '42501', null, 'nor return it');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$, '42501', null, 'nor cancel its return');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(3)) $$, 'SG008', 'Sale not found', 'a seller cannot cancel the sale of a colleague');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001') $$, 'SG008', 'Sale not found', 'with the same error as for an unknown sale');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1005), 1) $$, 'SG008', 'Sale not found', 'a seller cannot return the sale of a colleague');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001', 1) $$, 'SG008', 'Sale not found', 'with the same error as for an unknown sale');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$, 'SG008', 'Sale not found', 'a seller cannot cancel the return of a colleague');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001') $$, 'SG008', 'Sale not found', 'with the same error as for an unknown return');

reset role;
delete from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000004';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1) $$, '42501', null, 'without permission, a seller cannot record');

-- Reading --------------------------------------------------------------------
select set_eq('select number from public.sales', array[3, 1005], 'a seller always reads their own sales, and no others');
select results_eq('select amount from public.sale_returns', array[30.00], 'and only the returns of those sales');
select is(pg_temp.total(0) + pg_temp.total(-1), 260.00, 'their total has only their own rows');
select is_empty('select permission from public.seller_permissions', 'a seller does not read the permissions of a colleague');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select set_eq(
  'select seller_id, permission::text from public.seller_permissions',
  $$ values ('a1000000-0000-0000-0000-000000000003'::uuid, 'record_sales'), ('a1000000-0000-0000-0000-000000000003', 'cancel_sales'), ('a1000000-0000-0000-0000-000000000003', 'return_sales'), ('a1000000-0000-0000-0000-000000000003', 'view_goals'), ('a1000000-0000-0000-0000-000000000003', 'view_members'), ('a1000000-0000-0000-0000-000000000003', 'view_own_progress'), ('a1000000-0000-0000-0000-000000000003', 'view_company_progress'), ('a1000000-0000-0000-0000-000000000003', 'view_ranking'), ('a1000000-0000-0000-0000-000000000003', 'view_charts') $$,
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
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000003') $$, 'P0001', null, 'a sale is not recorded without its entry');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1)) $$, 'P0001', null, 'a sale is not canceled without its entry');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale(1002), 1) $$, 'P0001', null, 'a return is not registered without its entry');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.return_of(1005)) $$, 'P0001', null, 'a return is not canceled without its entry');
reset role;
select set_eq('select * from public.sales', 'select * from sales_before', 'the sales are unchanged');
select set_eq('select * from public.sale_returns', 'select * from returns_before', 'the returns are unchanged');
select is((select sale_count from public.organizations where id = 'aaaaaaaa-0000-0000-0000-000000000000'), 4, 'and no number was used');

select * from finish();
rollback;
