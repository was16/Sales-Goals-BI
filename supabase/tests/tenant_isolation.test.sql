-- A member of organization A must never read or write organization B.
begin;
create extension if not exists pgtap with schema extensions;
select plan(245);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

create function pg_temp.open_month() returns date language sql security definer as $$
  select (private.month_at('UTC', now()) + interval '2 months')::date;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'seller@b.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'EUR', 'Europe/Paris');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B');
-- Triggers grant the default permissions and a code to both sellers.
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'seller', 'Seller A'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Seller B');
insert into public.invitations (id, organization_id, email, role, token_hash, invited_by) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000000', 'x@a.example', 'seller', repeat('a', 64), 'a0000000-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000000', 'x@b.example', 'seller', repeat('b', 64), 'b0000000-0000-0000-0000-000000000001');
insert into public.goals (organization_id, period, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), 1000),
  ('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.open_month(), 2000);
insert into public.audit_log (organization_id, actor_id, action, entity, entity_id, payload) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'test.a', 'goal', gen_random_uuid(), '{}'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'test.b', 'goal', gen_random_uuid(), '{}');
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on) values
  ('a2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000002', 100, current_date),
  ('b2000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000002', 200, current_date);
insert into public.sale_returns (id, organization_id, sale_id, amount, returned_on) values
  ('a3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 10, current_date),
  ('b3000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 20, current_date);
insert into public.webhook_tokens (id, organization_id, label, token_hash) values
  ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Token A', repeat('a', 64)),
  ('b4000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Token B', repeat('b', 64));
insert into public.products (id, organization_id, name, code, price) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Product A', 'CODE', 50),
  ('b6000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Product B', 'CODE', 100);
insert into public.sale_items (id, organization_id, sale_id, position, product_id, name, code, list_price, price) values
  ('a7000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 1, 'a6000000-0000-0000-0000-000000000001', 'Line A', 'CODE', 50, 100),
  ('b7000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1, 'b6000000-0000-0000-0000-000000000001', 'Line B', 'CODE', 100, 200);
insert into public.sale_return_items (organization_id, return_id, sale_item_id) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000001');
-- A trigger gives the working days of the week to both organizations.
insert into public.calendar_dates (id, organization_id, day, name, kind, repeats, effective_from) values
  ('a5000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', '2099-12-31', 'Date A', 'day_off', false, '2020-01-01'),
  ('b5000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', '2099-12-31', 'Date B', 'day_off', false, '2020-01-01');
-- A trigger gives the settings of the TV to both organizations. Only B has a link.
update public.tv_settings set token_hash = private.hash_token('tv-b'), link_created_at = now() where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000';
-- An attempt in B, which its owner dismissed.
insert into public.audit_log (id, organization_id, action, entity, entity_id, payload) values
  ('eb000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'tv.amounts_refused', 'tv_settings', 'bbbbbbbb-0000-0000-0000-000000000000', '{}');
insert into public.attempt_dismissals (organization_id, member_id, dismissed_until)
  select organization_id, id, '2020-01-01' from public.memberships where display_name = 'Owner B';

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every public table has RLS enabled');

-- Owner of A: the most privileged role still stops at the tenant border.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');

select results_eq('select name from public.organizations', array['Org A'], 'A sees only its organization');
select results_eq('select display_name from public.memberships order by 1', array['Owner A', 'Seller A'], 'A sees only its memberships');
select results_eq('select email from public.invitations', array['x@a.example'], 'A sees only its invitations');
select results_eq('select currency::text from public.organizations', array['BRL'], 'A sees only its currency');
select results_eq('select target_amount from public.goals', array[1000.00], 'A sees only its goals');
select results_eq('select action from public.audit_log', array['test.a'], 'A sees only its audit entries');
select results_eq('select amount from public.sales', array[100.00], 'A sees only its sales');
select results_eq('select amount from public.sale_returns', array[10.00], 'A sees only its returns');
select results_eq('select name from public.products', array['Product A'], 'A sees only its products');
select results_eq('select name from public.sale_items', array['Line A'], 'A sees only its lines');
select results_eq('select return_id from public.sale_return_items', array['a3000000-0000-0000-0000-000000000001'::uuid], 'A sees only its returned lines');
select results_eq('select distinct seller_id from public.seller_permissions', array['a1000000-0000-0000-0000-000000000002'::uuid], 'A sees only its permissions');
select results_eq('select label from public.webhook_tokens', array['Token A'], 'A sees only its tokens');
select results_eq('select seller_id from public.seller_codes', array['a1000000-0000-0000-0000-000000000002'::uuid], 'A sees only its seller codes');
select results_eq('select organization_id from public.work_weeks', array['aaaaaaaa-0000-0000-0000-000000000000'::uuid], 'A sees only its working days');
select results_eq('select name from public.calendar_dates', array['Date A'], 'A sees only its dates');
select results_eq('select organization_id from public.tv_settings', array['aaaaaaaa-0000-0000-0000-000000000000'::uuid], 'A sees only its TV settings');
select throws_ok('select id from public.goal_versions', '42501', null, 'nobody reads the versions of the goals');
select throws_ok('select member_id from public.attempt_dismissals', '42501', null, 'nobody reads the dismissals');
select results_eq('select organization_name, recorded from public.tv_attempts()', $$ values ('Org A', 0::bigint) $$, 'tv_attempts: A gets nothing about B');
select results_eq($$ select action from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10) $$, array['test.a'], 'audit_entries: A gets only its entries');

select throws_ok($$ insert into public.organizations (name) values ('Direct') $$, '42501', null, 'organizations: no direct insert');
select throws_ok($$ update public.organizations set name = 'Hacked' where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, '42501', null, 'organizations: cannot update B');
select throws_ok($$ delete from public.organizations where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, '42501', null, 'organizations: cannot delete B');
select throws_ok($$ insert into public.memberships (organization_id, user_id, role, display_name) values ('bbbbbbbb-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Intruder') $$, '42501', null, 'memberships: cannot join B directly');
select throws_ok($$ update public.memberships set role = 'seller' where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, '42501', null, 'memberships: cannot update B');
select throws_ok($$ delete from public.memberships where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, '42501', null, 'memberships: cannot delete B');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('bbbbbbbb-0000-0000-0000-000000000000', 'spy@a.example', 'manager', repeat('c', 64)) $$, '42501', null, 'invitations: cannot invite into B');
select throws_ok($$ update public.invitations set role = 'manager' where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, '42501', null, 'invitations: cannot update B');
select lives_ok($$ delete from public.invitations where id = 'eeeeeeee-0000-0000-0000-00000000000b' $$, 'invitations: deleting from B matches no rows');
reset role;
select is((select count(*) from public.invitations where id = 'eeeeeeee-0000-0000-0000-00000000000b'), 1::bigint, 'invitations: B row is still there');

-- The same error whether the organization exists or not.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.set_goals('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.open_month(), '[]') $$, '42501', 'Only owners and managers of this organization can do this', 'set_goals: refused for B');
select throws_ok($$ select * from public.get_company_details('bbbbbbbb-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_company_details: refused for B');
select throws_ok($$ select public.set_company_details('bbbbbbbb-0000-0000-0000-000000000000', 'Hacked', '', '', '', '', '') $$, '42501', 'Only owners and managers of this organization can do this', 'set_company_details: refused for B');
select throws_ok($$ select public.set_currency('bbbbbbbb-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'Only owners and managers of this organization can do this', 'set_currency: refused for B');
select throws_ok($$ select public.set_time_zone('bbbbbbbb-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'Only owners and managers of this organization can do this', 'set_time_zone: refused for B');
select throws_ok($$ select public.get_time_zone('bbbbbbbb-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_time_zone: refused for B');
select throws_ok($$ select public.set_goals('99999999-0000-0000-0000-000000000000', pg_temp.open_month(), '[]') $$, '42501', 'Only owners and managers of this organization can do this', 'set_goals: refused for an unknown id');
select throws_ok($$ select * from public.get_company_details('99999999-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_company_details: refused for an unknown id');
select throws_ok($$ select public.set_company_details('99999999-0000-0000-0000-000000000000', 'Hacked', '', '', '', '', '') $$, '42501', 'Only owners and managers of this organization can do this', 'set_company_details: refused for an unknown id');
select throws_ok($$ select public.set_currency('99999999-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'Only owners and managers of this organization can do this', 'set_currency: refused for an unknown id');
select throws_ok($$ select public.set_time_zone('99999999-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'Only owners and managers of this organization can do this', 'set_time_zone: refused for an unknown id');
select throws_ok($$ select public.get_time_zone('99999999-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_time_zone: refused for an unknown id');
select throws_ok($$ select public.set_work_week('bbbbbbbb-0000-0000-0000-000000000000', '{1}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_work_week: refused for B');
select throws_ok($$ select public.add_calendar_date('bbbbbbbb-0000-0000-0000-000000000000', '2099-06-01', 'X', 'day_off', false) $$, '42501', 'Only owners and managers of this organization can do this', 'add_calendar_date: refused for B');
select throws_ok($$ select public.remove_calendar_date('bbbbbbbb-0000-0000-0000-000000000000', 'b5000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners and managers of this organization can do this', 'remove_calendar_date: refused for B');
select throws_ok($$ select public.set_work_week('99999999-0000-0000-0000-000000000000', '{1}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_work_week: refused for an unknown id');
select throws_ok($$ select public.add_calendar_date('99999999-0000-0000-0000-000000000000', '2099-06-01', 'X', 'day_off', false) $$, '42501', 'Only owners and managers of this organization can do this', 'add_calendar_date: refused for an unknown id');
select throws_ok($$ select public.remove_calendar_date('99999999-0000-0000-0000-000000000000', 'b5000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners and managers of this organization can do this', 'remove_calendar_date: refused for an unknown id');
select lives_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', 'b5000000-0000-0000-0000-000000000001') $$, 'remove_calendar_date: a date of B is not found in A');
select is(public.current_month('bbbbbbbb-0000-0000-0000-000000000000'), null, 'current_month: null for B');
select throws_ok($$ select public.record_sale('bbbbbbbb-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 1}]', 'b1000000-0000-0000-0000-000000000002') $$, '42501', 'You do not have permission to do this', 'record_sale: refused for B');
select throws_ok($$ select public.cancel_sale('bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_sale: refused for B');
select throws_ok($$ select public.return_sale('bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'You do not have permission to do this', 'return_sale: refused for B');
select throws_ok($$ select public.cancel_return('bbbbbbbb-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_return: refused for B');
select throws_ok($$ select public.set_seller_permissions('bbbbbbbb-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_seller_permissions: refused for B');
select throws_ok($$ select public.record_sale('99999999-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 1}]', 'b1000000-0000-0000-0000-000000000002') $$, '42501', 'You do not have permission to do this', 'record_sale: refused for an unknown id');
select throws_ok($$ select public.cancel_sale('99999999-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_sale: refused for an unknown id');
select throws_ok($$ select public.return_sale('99999999-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'You do not have permission to do this', 'return_sale: refused for an unknown id');
select throws_ok($$ select public.cancel_return('99999999-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_return: refused for an unknown id');
select throws_ok($$ select public.set_seller_permissions('99999999-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_seller_permissions: refused for an unknown id');
select throws_ok($$ select public.create_webhook_token('bbbbbbbb-0000-0000-0000-000000000000', 'Mine', repeat('c', 64)) $$, '42501', 'Only owners of this organization can do this', 'create_webhook_token: refused for B');
select throws_ok($$ select public.revoke_webhook_token('bbbbbbbb-0000-0000-0000-000000000000', 'b4000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners of this organization can do this', 'revoke_webhook_token: refused for B');
select throws_ok($$ select public.create_webhook_token('99999999-0000-0000-0000-000000000000', 'Mine', repeat('c', 64)) $$, '42501', 'Only owners of this organization can do this', 'create_webhook_token: refused for an unknown id');
select throws_ok($$ select public.revoke_webhook_token('99999999-0000-0000-0000-000000000000', 'b4000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners of this organization can do this', 'revoke_webhook_token: refused for an unknown id');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, 'SG008', null, 'cancel_sale: a sale of B is not found in A');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, 'SG008', null, 'return_sale: a sale of B is not found in A');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, 'SG008', null, 'cancel_return: a return of B is not found in A');
select throws_ok($$ select public.create_product('bbbbbbbb-0000-0000-0000-000000000000', 'X', 1) $$, '42501', 'Only owners and managers of this organization can do this', 'create_product: refused for B');
select throws_ok($$ select public.update_product('bbbbbbbb-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', 'X', 1, 'X') $$, '42501', 'Only owners and managers of this organization can do this', 'update_product: refused for B');
select throws_ok($$ select public.set_product_archived('bbbbbbbb-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', true) $$, '42501', 'Only owners and managers of this organization can do this', 'set_product_archived: refused for B');
select throws_ok($$ select public.create_product('99999999-0000-0000-0000-000000000000', 'X', 1) $$, '42501', 'Only owners and managers of this organization can do this', 'create_product: refused for an unknown id');
select throws_ok($$ select public.update_product('99999999-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', 'X', 1, 'X') $$, '42501', 'Only owners and managers of this organization can do this', 'update_product: refused for an unknown id');
select throws_ok($$ select public.set_product_archived('99999999-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', true) $$, '42501', 'Only owners and managers of this organization can do this', 'set_product_archived: refused for an unknown id');
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', 'X', 1, 'X') $$, 'SG038', null, 'update_product: a product of B is not found in A');
select throws_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', true) $$, 'SG038', null, 'set_product_archived: a product of B is not found in A');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', '[{"product_id": "b6000000-0000-0000-0000-000000000001", "price": 1}]', 'a1000000-0000-0000-0000-000000000002') $$, 'SG029', null, 'record_sale: a product of B is not found in A');
select is(public.current_day('bbbbbbbb-0000-0000-0000-000000000000'), null, 'current_day: null for B');
select is(public.sales_total('bbbbbbbb-0000-0000-0000-000000000000', date_trunc('month', current_date)::date), 0::numeric, 'sales_total: 0 for B');
select throws_ok($$ select public.dashboard('bbbbbbbb-0000-0000-0000-000000000000') $$, '42501', 'You do not have permission to do this', 'dashboard: refused for B');
select throws_ok($$ select public.dashboard('99999999-0000-0000-0000-000000000000') $$, '42501', 'You do not have permission to do this', 'dashboard: refused for an unknown id');
select throws_ok($$ select public.set_tv_settings('bbbbbbbb-0000-0000-0000-000000000000', true, true, true, 'net') $$, '42501', 'Only owners and managers of this organization can do this', 'set_tv_settings: refused for B');
select throws_ok($$ select public.create_tv_link('bbbbbbbb-0000-0000-0000-000000000000', repeat('c', 64)) $$, '42501', 'Only owners and managers of this organization can do this', 'create_tv_link: refused for B');
select throws_ok($$ select public.end_tv_link('bbbbbbbb-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'end_tv_link: refused for B');
select throws_ok($$ select public.tv('bbbbbbbb-0000-0000-0000-000000000000', true, 'net') $$, '42501', 'You do not have permission to do this', 'tv: refused for B');
select throws_ok($$ select public.set_tv_settings('99999999-0000-0000-0000-000000000000', true, true, true, 'net') $$, '42501', 'Only owners and managers of this organization can do this', 'set_tv_settings: refused for an unknown id');
select throws_ok($$ select public.create_tv_link('99999999-0000-0000-0000-000000000000', repeat('c', 64)) $$, '42501', 'Only owners and managers of this organization can do this', 'create_tv_link: refused for an unknown id');
select throws_ok($$ select public.end_tv_link('99999999-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'end_tv_link: refused for an unknown id');
select throws_ok($$ select public.tv('99999999-0000-0000-0000-000000000000', true, 'net') $$, '42501', 'You do not have permission to do this', 'tv: refused for an unknown id');
select throws_ok($$ select public.dismiss_tv_attempts('bbbbbbbb-0000-0000-0000-000000000000', 'eb000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners and managers of this organization can do this', 'dismiss_tv_attempts: refused for B');
select throws_ok($$ select * from public.audit_entries('bbbbbbbb-0000-0000-0000-000000000000', 10) $$, '42501', 'Only owners and managers of this organization can do this', 'audit_entries: refused for B');
select throws_ok($$ select public.dismiss_tv_attempts('99999999-0000-0000-0000-000000000000', 'eb000000-0000-0000-0000-000000000001') $$, '42501', 'Only owners and managers of this organization can do this', 'dismiss_tv_attempts: refused for an unknown id');
select throws_ok($$ select * from public.audit_entries('99999999-0000-0000-0000-000000000000', 10) $$, '42501', 'Only owners and managers of this organization can do this', 'audit_entries: refused for an unknown id');
select lives_ok($$ select public.dismiss_tv_attempts('aaaaaaaa-0000-0000-0000-000000000000', 'eb000000-0000-0000-0000-000000000001') $$, 'dismiss_tv_attempts: an attempt of B is not found in A');
select throws_ok('select sale_count from public.organizations', '42501', null, 'nobody reads the number of sales');
select throws_ok($$ select private.writable_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001') $$, '42501', null, 'internal functions are not callable');
select throws_ok($$ select * from public.record_webhook_sale('token') $$, '42501', 'permission denied for function record_webhook_sale', 'signed-in users cannot call the webhook function');
select is(public.tv_by_link('tv-a'), '{"status": "unknown"}'::jsonb, 'tv_by_link: nothing without a link');
reset role;
select results_eq($$ select target_amount from public.goals where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, array[2000.00], 'goals: B is unchanged');
select results_eq($$ select name, currency::text, time_zone from public.organizations where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('Org B', 'EUR', 'Europe/Paris') $$, 'settings: B is unchanged');
select results_eq($$ select amount, canceled_at from public.sales where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values (200.00, null::timestamptz) $$, 'sales: B is unchanged');
select results_eq($$ select amount, canceled_at from public.sale_returns where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values (20.00, null::timestamptz) $$, 'sale_returns: B is unchanged');
select results_eq($$ select name, code, price, archived_at from public.products where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('Product B', 'CODE', 100.00, null::timestamptz) $$, 'products: B is unchanged');
select is((select count(*) from public.seller_permissions where seller_id = 'b1000000-0000-0000-0000-000000000002'), 6::bigint, 'seller_permissions: B is unchanged');
select results_eq($$ select label, revoked_at from public.webhook_tokens where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('Token B', null::timestamptz) $$, 'webhook_tokens: B is unchanged');
select results_eq($$ select w.weekdays::text, c.name, c.effective_until from public.work_weeks w join public.calendar_dates c using (organization_id) where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('{1,2,3,4,5}', 'Date B', null::date) $$, 'calendar: B is unchanged');
select results_eq($$ select show_ranking, show_company, show_amounts, token_hash from public.tv_settings where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values (true, true, false, private.hash_token('tv-b')) $$, 'tv_settings: B is unchanged');
select results_eq('select organization_id, dismissed_until from public.attempt_dismissals', $$ values ('bbbbbbbb-0000-0000-0000-000000000000'::uuid, '2020-01-01'::timestamptz) $$, 'attempt_dismissals: B is unchanged, and A has none');
select throws_ok($$ insert into public.goal_versions (organization_id, period, seller_id, effective_from, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', '2020-01-01', 'b1000000-0000-0000-0000-000000000002', '2020-01-01', 1) $$, '23503', null, 'a version of a goal cannot reference a seller of another organization');
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 9, 'b1000000-0000-0000-0000-000000000002', 1, current_date) $$, '23503', null, 'a sale cannot reference a seller of another organization');
select throws_ok($$ insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1, current_date) $$, '23503', null, 'a return cannot reference a sale of another organization');
select throws_ok($$ insert into public.sale_items (organization_id, sale_id, position, product_id, name, code, list_price, price) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 2, 'a6000000-0000-0000-0000-000000000001', 'X', 'X', 1, 1) $$, '23503', null, 'a line cannot reference a sale of another organization');
select throws_ok($$ insert into public.sale_items (organization_id, sale_id, position, product_id, name, code, list_price, price) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 2, 'b6000000-0000-0000-0000-000000000001', 'X', 'X', 1, 1) $$, '23503', null, 'nor a product of another organization');
select throws_ok($$ insert into public.sale_return_items (organization_id, return_id, sale_item_id) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001') $$, '23503', null, 'a returned line cannot reference a return of another organization');
select throws_ok($$ insert into public.sale_return_items (organization_id, return_id, sale_item_id) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000001') $$, '23503', null, 'nor a line of another organization');
select throws_ok($$ insert into public.seller_permissions (organization_id, seller_id, permission) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'cancel_sales') $$, '23503', null, 'a permission cannot reference a seller of another organization');
select throws_ok($$ insert into public.seller_codes (organization_id, seller_id, code) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'sel_x') $$, '23503', null, 'a code cannot reference a seller of another organization');

-- Nobody writes memberships directly, not even inside their own organization.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ update public.memberships set role = 'manager' where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, '42501', null, 'owner cannot change roles directly');
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 9, 'a1000000-0000-0000-0000-000000000002', 1, current_date) $$, '42501', null, 'sales: no direct insert');
select throws_ok($$ update public.sales set amount = 1 $$, '42501', null, 'sales: no direct update');
select throws_ok($$ delete from public.sales $$, '42501', null, 'sales: no direct delete');
select throws_ok($$ insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 1, current_date) $$, '42501', null, 'sale_returns: no direct insert');
select throws_ok($$ update public.sale_returns set amount = 1 $$, '42501', null, 'sale_returns: no direct update');
select throws_ok($$ delete from public.sale_returns $$, '42501', null, 'sale_returns: no direct delete');
select throws_ok($$ insert into public.products (organization_id, name, code, price) values ('aaaaaaaa-0000-0000-0000-000000000000', 'X', 'X', 1) $$, '42501', null, 'products: no direct insert');
select throws_ok($$ update public.products set price = 1 $$, '42501', null, 'products: no direct update');
select throws_ok($$ delete from public.products $$, '42501', null, 'products: no direct delete');
select throws_ok($$ insert into public.sale_items (organization_id, sale_id, position, product_id, name, code, list_price, price) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 2, 'a6000000-0000-0000-0000-000000000001', 'X', 'X', 1, 1) $$, '42501', null, 'sale_items: no direct insert');
select throws_ok($$ update public.sale_items set price = 1 $$, '42501', null, 'sale_items: no direct update');
select throws_ok($$ delete from public.sale_items $$, '42501', null, 'sale_items: no direct delete');
select throws_ok($$ insert into public.sale_return_items (organization_id, return_id, sale_item_id) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'sale_return_items: no direct insert');
select throws_ok($$ update public.sale_return_items set return_id = 'a3000000-0000-0000-0000-000000000001' $$, '42501', null, 'sale_return_items: no direct update');
select throws_ok($$ delete from public.sale_return_items $$, '42501', null, 'sale_return_items: no direct delete');
select throws_ok($$ insert into public.seller_permissions (organization_id, seller_id, permission) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', 'cancel_sales') $$, '42501', null, 'seller_permissions: no direct insert');
select throws_ok($$ update public.seller_permissions set permission = 'cancel_sales' $$, '42501', null, 'seller_permissions: no direct update');
select throws_ok($$ delete from public.seller_permissions $$, '42501', null, 'seller_permissions: no direct delete');
select throws_ok($$ insert into public.webhook_tokens (organization_id, label, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Direct', repeat('c', 64)) $$, '42501', null, 'webhook_tokens: no direct insert');
select throws_ok($$ update public.webhook_tokens set revoked_at = null $$, '42501', null, 'webhook_tokens: no direct update');
select throws_ok($$ delete from public.webhook_tokens $$, '42501', null, 'webhook_tokens: no direct delete');
select throws_ok($$ insert into public.seller_codes (organization_id, seller_id, code) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', 'sel_x') $$, '42501', null, 'seller_codes: no direct insert');
select throws_ok($$ update public.seller_codes set code = 'sel_x' $$, '42501', null, 'seller_codes: no direct update');
select throws_ok($$ delete from public.seller_codes $$, '42501', null, 'seller_codes: no direct delete');
select throws_ok($$ insert into public.work_weeks (organization_id, effective_from, weekdays) values ('aaaaaaaa-0000-0000-0000-000000000000', '2020-01-01', '{1}') $$, '42501', null, 'work_weeks: no direct insert');
select throws_ok($$ update public.work_weeks set weekdays = '{1}' $$, '42501', null, 'work_weeks: no direct update');
select throws_ok($$ delete from public.work_weeks $$, '42501', null, 'work_weeks: no direct delete');
select throws_ok($$ insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from) values ('aaaaaaaa-0000-0000-0000-000000000000', '2099-06-01', 'X', 'day_off', false, '2020-01-01') $$, '42501', null, 'calendar_dates: no direct insert');
select throws_ok($$ update public.calendar_dates set name = 'X' $$, '42501', null, 'calendar_dates: no direct update');
select throws_ok($$ delete from public.calendar_dates $$, '42501', null, 'calendar_dates: no direct delete');
select throws_ok($$ insert into public.goal_versions (organization_id, period, effective_from, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', '2020-01-01', '2020-01-01', 1) $$, '42501', null, 'goal_versions: no direct insert');
select throws_ok($$ update public.goal_versions set target_amount = 1 $$, '42501', null, 'goal_versions: no direct update');
select throws_ok($$ delete from public.goal_versions $$, '42501', null, 'goal_versions: no direct delete');
select throws_ok($$ insert into public.tv_settings (organization_id) values ('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', null, 'tv_settings: no direct insert');
select throws_ok($$ update public.tv_settings set show_amounts = true $$, '42501', null, 'tv_settings: no direct update');
select throws_ok($$ delete from public.tv_settings $$, '42501', null, 'tv_settings: no direct delete');
select throws_ok($$ insert into public.attempt_dismissals (organization_id, member_id, dismissed_until) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', now()) $$, '42501', null, 'attempt_dismissals: no direct insert');
select throws_ok($$ update public.attempt_dismissals set dismissed_until = now() $$, '42501', null, 'attempt_dismissals: no direct update');
select throws_ok($$ delete from public.attempt_dismissals $$, '42501', null, 'attempt_dismissals: no direct delete');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok($$ update public.memberships set role = 'owner' where user_id = 'a0000000-0000-0000-0000-000000000002' $$, '42501', null, 'seller cannot promote themselves');
select throws_ok($$ insert into public.memberships (organization_id, user_id, role, display_name) values ('aaaaaaaa-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'seller', 'Friend') $$, '42501', null, 'seller cannot add members');
select is_empty('select 1 from public.work_weeks', 'seller cannot read the working days');
select is_empty('select 1 from public.calendar_dates', 'seller cannot read the dates');
select throws_ok('select id from public.goal_versions', '42501', null, 'seller cannot read the versions of the goals');
select is_empty('select organization_id from public.tv_settings', 'seller cannot read the TV settings');
select throws_ok('select member_id from public.attempt_dismissals', '42501', null, 'seller cannot read the dismissals');
select is_empty('select * from public.tv_attempts()', 'seller gets no attempts');
-- A colleague has the same sale and return.
reset role;
insert into auth.users (id, email, email_confirmed_at) values ('a0000000-0000-0000-0000-000000000003', 'colleague@a.example', now());
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Colleague');
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on) values
  ('a2000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 2, 'a1000000-0000-0000-0000-000000000003', 100, current_date);
insert into public.sale_items (id, organization_id, sale_id, position, product_id, name, code, list_price, price) values
  ('a7000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000002', 1, 'a6000000-0000-0000-0000-000000000001', 'Line of a colleague', 'CODE', 50, 100);
insert into public.sale_returns (id, organization_id, sale_id, amount, returned_on) values
  ('a3000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000002', 10, current_date);
insert into public.sale_return_items (organization_id, return_id, sale_item_id) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000002');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select name from public.sale_items', array['Line A'], 'seller reads only the lines of their own sales');
select results_eq('select return_id from public.sale_return_items', array['a3000000-0000-0000-0000-000000000001'::uuid], 'seller reads only the lines of their own returns');

-- Signed in, but a member of nothing.
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select is_empty('select id from public.organizations', 'outsider sees no organizations');
select is_empty('select id from public.memberships', 'outsider sees no memberships');
select is_empty('select id from public.invitations', 'outsider sees no invitations');
select is_empty('select id from public.goals', 'outsider sees no goals');
select is_empty('select id from public.audit_log', 'outsider sees no audit entries');
select is_empty('select id from public.sales', 'outsider sees no sales');
select is_empty('select id from public.sale_returns', 'outsider sees no returns');
select is_empty('select id from public.products', 'outsider sees no products');
select is_empty('select id from public.sale_items', 'outsider sees no lines');
select is_empty('select return_id from public.sale_return_items', 'outsider sees no returned lines');
select is_empty('select permission from public.seller_permissions', 'outsider sees no permissions');
select is_empty('select id from public.webhook_tokens', 'outsider sees no tokens');
select is_empty('select code from public.seller_codes', 'outsider sees no seller codes');
select is_empty('select 1 from public.work_weeks', 'outsider sees no working days');
select is_empty('select 1 from public.calendar_dates', 'outsider sees no dates');
select is_empty('select organization_id from public.tv_settings', 'outsider sees no TV settings');
select is_empty('select * from public.tv_attempts()', 'outsider gets no attempts');

-- Not signed in.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select id from public.organizations', '42501', null, 'anon cannot read organizations');
select throws_ok('select id from public.memberships', '42501', null, 'anon cannot read memberships');
select throws_ok('select id from public.invitations', '42501', null, 'anon cannot read invitations');
select throws_ok('select id from public.goals', '42501', null, 'anon cannot read goals');
select throws_ok('select id from public.audit_log', '42501', null, 'anon cannot read the audit log');
select throws_ok('select id from public.sales', '42501', null, 'anon cannot read sales');
select throws_ok('select id from public.sale_returns', '42501', null, 'anon cannot read returns');
select throws_ok('select id from public.products', '42501', null, 'anon cannot read products');
select throws_ok('select id from public.sale_items', '42501', null, 'anon cannot read lines');
select throws_ok('select return_id from public.sale_return_items', '42501', null, 'anon cannot read returned lines');
select throws_ok('select permission from public.seller_permissions', '42501', null, 'anon cannot read permissions');
select throws_ok('select id from public.webhook_tokens', '42501', null, 'anon cannot read tokens');
select throws_ok('select code from public.seller_codes', '42501', null, 'anon cannot read seller codes');
select throws_ok('select weekdays from public.work_weeks', '42501', null, 'anon cannot read working days');
select throws_ok('select id from public.calendar_dates', '42501', null, 'anon cannot read dates');
select throws_ok('select id from public.goal_versions', '42501', null, 'anon cannot read the versions of the goals');
select throws_ok('select organization_id from public.tv_settings', '42501', null, 'anon cannot read the TV settings');
select throws_ok('select member_id from public.attempt_dismissals', '42501', null, 'anon cannot read the dismissals');
select throws_ok($$ select public.create_organization('Anon Org', 'Anon', 'USD', 'UTC') $$, '42501', null, 'anon cannot create organizations');
select throws_ok($$ select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), '[]') $$, '42501', 'permission denied for function set_goals', 'anon cannot call set_goals');
select throws_ok($$ select * from public.get_company_details('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function get_company_details', 'anon cannot call get_company_details');
select throws_ok($$ select public.set_company_details('aaaaaaaa-0000-0000-0000-000000000000', 'Hacked', '', '', '', '', '') $$, '42501', 'permission denied for function set_company_details', 'anon cannot call set_company_details');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'permission denied for function set_currency', 'anon cannot call set_currency');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'permission denied for function set_time_zone', 'anon cannot call set_time_zone');
select throws_ok($$ select public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function get_time_zone', 'anon cannot call get_time_zone');
select throws_ok($$ select public.current_month('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function current_month', 'anon cannot call current_month');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 1}]', 'a1000000-0000-0000-0000-000000000002') $$, '42501', 'permission denied for function record_sale', 'anon cannot call record_sale');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function cancel_sale', 'anon cannot call cancel_sale');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'permission denied for function return_sale', 'anon cannot call return_sale');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function cancel_return', 'anon cannot call cancel_return');
select throws_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'X', 1) $$, '42501', 'permission denied for function create_product', 'anon cannot call create_product');
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'X', 1, 'X') $$, '42501', 'permission denied for function update_product', 'anon cannot call update_product');
select throws_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', true) $$, '42501', 'permission denied for function set_product_archived', 'anon cannot call set_product_archived');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'permission denied for function set_seller_permissions', 'anon cannot call set_seller_permissions');
select throws_ok($$ select public.current_day('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function current_day', 'anon cannot call current_day');
select throws_ok($$ select public.sales_total('aaaaaaaa-0000-0000-0000-000000000000', current_date) $$, '42501', 'permission denied for function sales_total', 'anon cannot call sales_total');
select throws_ok($$ select public.dashboard('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function dashboard', 'anon cannot call dashboard');
select throws_ok($$ select public.set_work_week('aaaaaaaa-0000-0000-0000-000000000000', '{1}') $$, '42501', 'permission denied for function set_work_week', 'anon cannot call set_work_week');
select throws_ok($$ select public.add_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', '2099-06-01', 'X', 'day_off', false) $$, '42501', 'permission denied for function add_calendar_date', 'anon cannot call add_calendar_date');
select throws_ok($$ select public.remove_calendar_date('aaaaaaaa-0000-0000-0000-000000000000', 'b5000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function remove_calendar_date', 'anon cannot call remove_calendar_date');
select throws_ok($$ select public.accept_invitation('token', 'Anon') $$, '42501', null, 'anon cannot accept invitations');
select throws_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Anon', repeat('c', 64)) $$, '42501', 'permission denied for function create_webhook_token', 'anon cannot call create_webhook_token');
select throws_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'a4000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function revoke_webhook_token', 'anon cannot call revoke_webhook_token');
select throws_ok($$ select * from public.record_webhook_sale('token') $$, 'SG014', null, 'anon can call record_webhook_sale, which does nothing without an active token');
select throws_ok($$ select public.set_tv_settings('aaaaaaaa-0000-0000-0000-000000000000', true, true, true, 'net') $$, '42501', 'permission denied for function set_tv_settings', 'anon cannot call set_tv_settings');
select throws_ok($$ select public.create_tv_link('aaaaaaaa-0000-0000-0000-000000000000', repeat('c', 64)) $$, '42501', 'permission denied for function create_tv_link', 'anon cannot call create_tv_link');
select throws_ok($$ select public.end_tv_link('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function end_tv_link', 'anon cannot call end_tv_link');
select throws_ok($$ select public.tv('aaaaaaaa-0000-0000-0000-000000000000', false, 'net') $$, '42501', 'permission denied for function tv', 'anon cannot call tv');
select throws_ok($$ select * from public.tv_attempts() $$, '42501', 'permission denied for function tv_attempts', 'anon cannot call tv_attempts');
select throws_ok($$ select public.dismiss_tv_attempts('aaaaaaaa-0000-0000-0000-000000000000', 'eb000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function dismiss_tv_attempts', 'anon cannot call dismiss_tv_attempts');
select throws_ok($$ select * from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10) $$, '42501', 'permission denied for function audit_entries', 'anon cannot call audit_entries');
select is(public.tv_by_link('tv-a'), '{"status": "unknown"}'::jsonb, 'anon can call tv_by_link, which gives nothing without a link');
select is(public.tv_by_link('tv-b') ->> 'organization', 'Org B', 'and only the organization of the link');

reset role;
-- The webhook and the TV of the link have no user, so only their functions are open to signed-out callers.
select results_eq(
  $$ select p.proname::text collate "default" from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and has_function_privilege('anon', p.oid, 'execute')
     order by 1 $$,
  array['record_webhook_sale', 'tv_by_link'], 'anon can execute exactly two functions');
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
       and has_any_column_privilege('anon', c.oid, 'select, insert, update') $$,
  'and has no access to any table');
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.proname in ('is_external_id', 'new_seller_code', 'create_seller_code', 'lock_organization_as_owner')
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'signed-in users cannot execute the internal functions of the webhook');
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.proname in ('create_work_week', 'record_goal_version')
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'nor the triggers that write the history');
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.proname in ('create_tv_settings', 'working_days_left', 'tv_numbers', 'send_to_tv', 'announce', 'announce_change', 'announce_time_zone', 'announce_tv_change')
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'nor the internal functions of TV mode');
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.proname in ('read_lines', 'items_payload', 'add_sale', 'check_product')
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'nor the ones behind the sales with products, which trust their callers');
-- A version with an amount would skip the products.
select is_empty(
  $$ select signature from unnest(array[
       'public.record_sale(uuid, numeric, uuid)',
       'public.return_sale(uuid, uuid, numeric)',
       'public.record_webhook_sale(text, text, text, numeric, text)'
     ]) signature where to_regprocedure(signature) is not null $$,
  'the old versions of the functions of sales are gone');
select * from finish();
rollback;
