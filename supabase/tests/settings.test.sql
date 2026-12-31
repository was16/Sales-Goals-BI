-- Currency and time zone: who can read and change them, and when.
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

-- Two months ahead, so that it stays open in every time zone.
create function pg_temp.open_month() returns date language sql security definer as $$
  select (private.month_at('UTC', now()) + interval '2 months')::date;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller');

select col_hasnt_default('public', 'organizations', 'currency', 'the currency has no default');
select col_hasnt_default('public', 'organizations', 'time_zone', 'the time zone has no default');

-- Changing -------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'UTC', 'owner reads the time zone');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'owner changes the currency');
select results_eq('select currency::text from public.organizations', array['BRL'], 'the currency is saved');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'UTC', 'and the time zone stays');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'America/Sao_Paulo') $$, 'owner changes the time zone');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'America/Sao_Paulo', 'the time zone is saved');
select results_eq('select currency::text from public.organizations', array['BRL'], 'and the currency stays');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'manager changes the currency');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Asia/Kolkata') $$, 'manager changes the time zone');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'Asia/Kolkata', 'manager reads the time zone');

select set_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'organization.currency_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, '{"old": "USD", "new": "BRL"}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', 'organization.time_zone_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "UTC", "new": "America/Sao_Paulo"}'),
    ('a0000000-0000-0000-0000-000000000002', 'organization.currency_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "BRL", "new": "EUR"}'),
    ('a0000000-0000-0000-0000-000000000002', 'organization.time_zone_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "America/Sao_Paulo", "new": "Asia/Kolkata"}') $$,
  'each change is logged with its author and both values');
select is((select count(*) from public.audit_log), 4::bigint, 'with one entry each');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'the same currency is accepted');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Asia/Kolkata') $$, 'the same time zone is accepted');
select is((select count(*) from public.audit_log), 4::bigint, 'and neither is logged');

select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Mars/Olympus') $$, 'SG007', null, 'an unknown time zone is refused');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', null) $$, 'SG007', null, 'a missing time zone is refused');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', null) $$, '23502', null, 'a missing currency is refused');

-- With goals -----------------------------------------------------------------
select lives_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), 1000) $$, 'the first goal is set');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'SG006', null, 'the currency is locked while there is a goal');
select results_eq('select currency::text from public.organizations', array['EUR'], 'and does not change');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'saving the locked currency again is harmless');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, 'the time zone can change while there is a goal');
select lives_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month()) $$, 'the goal is removed');
reset role;
select isnt_empty($$ select 1 from public.goal_versions where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'its history stays');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'the currency is unlocked without goals');
reset role;
select is_empty($$ select 1 from public.goal_versions where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'and changing it deletes the history, which is in the old one');
insert into public.products (id, organization_id, name, code, price) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Consultation', 'CONSULT', 100);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');

-- With sales -----------------------------------------------------------------
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 10}]', 'a1000000-0000-0000-0000-000000000003'), 1, 'the first sale is recorded');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'SG006', null, 'the currency is locked once there is a sale');
select lives_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', (select id from public.sales)) $$, 'the sale is canceled');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'SG006', null, 'and the currency stays locked');

-- Seller ---------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, '42501', null, 'seller cannot change the currency');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, '42501', null, 'seller cannot change the time zone');
select throws_ok($$ select public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', null, 'seller cannot read the time zone');
select throws_ok('select time_zone from public.organizations', '42501', null, 'nor from the table');
select results_eq('select currency::text from public.organizations', array['USD'], 'seller reads the currency');
select is(public.current_month('aaaaaaaa-0000-0000-0000-000000000000'), to_char(now() at time zone 'UTC', 'YYYY-MM-01')::date, 'seller gets the current month');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok('select time_zone from public.organizations', '42501', null, 'manager reads the time zone only through the function');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok('select time_zone from public.organizations', '42501', null, 'and so does the owner');
select throws_ok($$ update public.organizations set time_zone = 'UTC' $$, '42501', null, 'no direct update');

reset role;
select * from finish();
rollback;
