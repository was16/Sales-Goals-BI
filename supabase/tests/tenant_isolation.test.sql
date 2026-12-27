-- A member of organization A must never read or write organization B.
begin;
create extension if not exists pgtap with schema extensions;
select plan(99);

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
-- A trigger grants the default permissions to both sellers.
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
select results_eq('select distinct seller_id from public.seller_permissions', array['a1000000-0000-0000-0000-000000000002'::uuid], 'A sees only its permissions');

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
select throws_ok($$ select public.set_goal('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.open_month(), 1) $$, '42501', 'Only owners and managers of this organization can do this', 'set_goal: refused for B');
select throws_ok($$ select public.remove_goal('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.open_month()) $$, '42501', 'Only owners and managers of this organization can do this', 'remove_goal: refused for B');
select throws_ok($$ select public.set_currency('bbbbbbbb-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'Only owners and managers of this organization can do this', 'set_currency: refused for B');
select throws_ok($$ select public.set_time_zone('bbbbbbbb-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'Only owners and managers of this organization can do this', 'set_time_zone: refused for B');
select throws_ok($$ select public.get_time_zone('bbbbbbbb-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_time_zone: refused for B');
select throws_ok($$ select public.set_goal('99999999-0000-0000-0000-000000000000', pg_temp.open_month(), 1) $$, '42501', 'Only owners and managers of this organization can do this', 'set_goal: refused for an unknown id');
select throws_ok($$ select public.remove_goal('99999999-0000-0000-0000-000000000000', pg_temp.open_month()) $$, '42501', 'Only owners and managers of this organization can do this', 'remove_goal: refused for an unknown id');
select throws_ok($$ select public.set_currency('99999999-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'Only owners and managers of this organization can do this', 'set_currency: refused for an unknown id');
select throws_ok($$ select public.set_time_zone('99999999-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'Only owners and managers of this organization can do this', 'set_time_zone: refused for an unknown id');
select throws_ok($$ select public.get_time_zone('99999999-0000-0000-0000-000000000000') $$, '42501', 'Only owners and managers of this organization can do this', 'get_time_zone: refused for an unknown id');
select is(public.current_month('bbbbbbbb-0000-0000-0000-000000000000'), null, 'current_month: null for B');
select throws_ok($$ select public.record_sale('bbbbbbbb-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000002') $$, '42501', 'You do not have permission to do this', 'record_sale: refused for B');
select throws_ok($$ select public.cancel_sale('bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_sale: refused for B');
select throws_ok($$ select public.return_sale('bbbbbbbb-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'You do not have permission to do this', 'return_sale: refused for B');
select throws_ok($$ select public.cancel_return('bbbbbbbb-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_return: refused for B');
select throws_ok($$ select public.set_seller_permissions('bbbbbbbb-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_seller_permissions: refused for B');
select throws_ok($$ select public.record_sale('99999999-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000002') $$, '42501', 'You do not have permission to do this', 'record_sale: refused for an unknown id');
select throws_ok($$ select public.cancel_sale('99999999-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_sale: refused for an unknown id');
select throws_ok($$ select public.return_sale('99999999-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'You do not have permission to do this', 'return_sale: refused for an unknown id');
select throws_ok($$ select public.cancel_return('99999999-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, '42501', 'You do not have permission to do this', 'cancel_return: refused for an unknown id');
select throws_ok($$ select public.set_seller_permissions('99999999-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'Only owners and managers of this organization can do this', 'set_seller_permissions: refused for an unknown id');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001') $$, 'SG008', null, 'cancel_sale: a sale of B is not found in A');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1) $$, 'SG008', null, 'return_sale: a sale of B is not found in A');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001') $$, 'SG008', null, 'cancel_return: a return of B is not found in A');
select is(public.current_day('bbbbbbbb-0000-0000-0000-000000000000'), null, 'current_day: null for B');
select is(public.sales_total('bbbbbbbb-0000-0000-0000-000000000000', date_trunc('month', current_date)::date), 0::numeric, 'sales_total: 0 for B');
select throws_ok('select sale_count from public.organizations', '42501', null, 'nobody reads the number of sales');
select throws_ok($$ select private.writable_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001') $$, '42501', null, 'internal functions are not callable');
reset role;
select results_eq($$ select target_amount from public.goals where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, array[2000.00], 'goals: B is unchanged');
select results_eq($$ select currency::text, time_zone from public.organizations where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('EUR', 'Europe/Paris') $$, 'settings: B is unchanged');
select results_eq($$ select amount, canceled_at from public.sales where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values (200.00, null::timestamptz) $$, 'sales: B is unchanged');
select results_eq($$ select amount, canceled_at from public.sale_returns where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values (20.00, null::timestamptz) $$, 'sale_returns: B is unchanged');
select is((select count(*) from public.seller_permissions where seller_id = 'b1000000-0000-0000-0000-000000000002'), 3::bigint, 'seller_permissions: B is unchanged');
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 9, 'b1000000-0000-0000-0000-000000000002', 1, current_date) $$, '23503', null, 'a sale cannot reference a seller of another organization');
select throws_ok($$ insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000001', 1, current_date) $$, '23503', null, 'a return cannot reference a sale of another organization');
select throws_ok($$ insert into public.seller_permissions (organization_id, seller_id, permission) values ('aaaaaaaa-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'cancel_sales') $$, '23503', null, 'a permission cannot reference a seller of another organization');

-- Nobody writes memberships directly, not even inside their own organization.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ update public.memberships set role = 'manager' where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, '42501', null, 'owner cannot change roles directly');
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 9, 'a1000000-0000-0000-0000-000000000002', 1, current_date) $$, '42501', null, 'sales: no direct insert');
select throws_ok($$ update public.sales set amount = 1 $$, '42501', null, 'sales: no direct update');
select throws_ok($$ delete from public.sales $$, '42501', null, 'sales: no direct delete');
select throws_ok($$ insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 1, current_date) $$, '42501', null, 'sale_returns: no direct insert');
select throws_ok($$ update public.sale_returns set amount = 1 $$, '42501', null, 'sale_returns: no direct update');
select throws_ok($$ delete from public.sale_returns $$, '42501', null, 'sale_returns: no direct delete');
select throws_ok($$ insert into public.seller_permissions (organization_id, seller_id, permission) values ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', 'cancel_sales') $$, '42501', null, 'seller_permissions: no direct insert');
select throws_ok($$ update public.seller_permissions set permission = 'cancel_sales' $$, '42501', null, 'seller_permissions: no direct update');
select throws_ok($$ delete from public.seller_permissions $$, '42501', null, 'seller_permissions: no direct delete');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok($$ update public.memberships set role = 'owner' where user_id = 'a0000000-0000-0000-0000-000000000002' $$, '42501', null, 'seller cannot promote themselves');
select throws_ok($$ insert into public.memberships (organization_id, user_id, role, display_name) values ('aaaaaaaa-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'seller', 'Friend') $$, '42501', null, 'seller cannot add members');

-- Signed in, but a member of nothing.
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select is_empty('select id from public.organizations', 'outsider sees no organizations');
select is_empty('select id from public.memberships', 'outsider sees no memberships');
select is_empty('select id from public.invitations', 'outsider sees no invitations');
select is_empty('select id from public.goals', 'outsider sees no goals');
select is_empty('select id from public.audit_log', 'outsider sees no audit entries');
select is_empty('select id from public.sales', 'outsider sees no sales');
select is_empty('select id from public.sale_returns', 'outsider sees no returns');
select is_empty('select permission from public.seller_permissions', 'outsider sees no permissions');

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
select throws_ok('select permission from public.seller_permissions', '42501', null, 'anon cannot read permissions');
select throws_ok($$ select public.create_organization('Anon Org', 'Anon', 'USD', 'UTC') $$, '42501', null, 'anon cannot create organizations');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), 1) $$, '42501', 'permission denied for function set_goal', 'anon cannot call set_goal');
select throws_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month()) $$, '42501', 'permission denied for function remove_goal', 'anon cannot call remove_goal');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'permission denied for function set_currency', 'anon cannot call set_currency');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'permission denied for function set_time_zone', 'anon cannot call set_time_zone');
select throws_ok($$ select public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function get_time_zone', 'anon cannot call get_time_zone');
select throws_ok($$ select public.current_month('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function current_month', 'anon cannot call current_month');
select throws_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000002') $$, '42501', 'permission denied for function record_sale', 'anon cannot call record_sale');
select throws_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function cancel_sale', 'anon cannot call cancel_sale');
select throws_ok($$ select public.return_sale('aaaaaaaa-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000001', 1) $$, '42501', 'permission denied for function return_sale', 'anon cannot call return_sale');
select throws_ok($$ select public.cancel_return('aaaaaaaa-0000-0000-0000-000000000000', 'a3000000-0000-0000-0000-000000000001') $$, '42501', 'permission denied for function cancel_return', 'anon cannot call cancel_return');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', '{}') $$, '42501', 'permission denied for function set_seller_permissions', 'anon cannot call set_seller_permissions');
select throws_ok($$ select public.current_day('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function current_day', 'anon cannot call current_day');
select throws_ok($$ select public.sales_total('aaaaaaaa-0000-0000-0000-000000000000', current_date) $$, '42501', 'permission denied for function sales_total', 'anon cannot call sales_total');
select throws_ok($$ select public.accept_invitation('token', 'Anon') $$, '42501', null, 'anon cannot accept invitations');

reset role;
select * from finish();
rollback;
