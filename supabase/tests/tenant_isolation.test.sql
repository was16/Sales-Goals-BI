-- A member of organization A must never read or write organization B.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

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
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'EUR', 'Europe/Paris');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner A'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'seller', 'Seller A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B');
insert into public.invitations (id, organization_id, email, role, token_hash, invited_by) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000000', 'x@a.example', 'seller', repeat('a', 64), 'a0000000-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000000', 'x@b.example', 'seller', repeat('b', 64), 'b0000000-0000-0000-0000-000000000001');
insert into public.goals (organization_id, period, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), 1000),
  ('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.open_month(), 2000);
insert into public.audit_log (organization_id, actor_id, action, entity, entity_id, payload) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'test.a', 'goal', gen_random_uuid(), '{}'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'test.b', 'goal', gen_random_uuid(), '{}');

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
reset role;
select results_eq($$ select target_amount from public.goals where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, array[2000.00], 'goals: B is unchanged');
select results_eq($$ select currency::text, time_zone from public.organizations where id = 'bbbbbbbb-0000-0000-0000-000000000000' $$, $$ values ('EUR', 'Europe/Paris') $$, 'settings: B is unchanged');

-- Nobody writes memberships directly, not even inside their own organization.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ update public.memberships set role = 'manager' where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, '42501', null, 'owner cannot change roles directly');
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

-- Not signed in.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select id from public.organizations', '42501', null, 'anon cannot read organizations');
select throws_ok('select id from public.memberships', '42501', null, 'anon cannot read memberships');
select throws_ok('select id from public.invitations', '42501', null, 'anon cannot read invitations');
select throws_ok('select id from public.goals', '42501', null, 'anon cannot read goals');
select throws_ok('select id from public.audit_log', '42501', null, 'anon cannot read the audit log');
select throws_ok($$ select public.create_organization('Anon Org', 'Anon', 'USD', 'UTC') $$, '42501', null, 'anon cannot create organizations');
select throws_ok($$ select public.set_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), 1) $$, '42501', 'permission denied for function set_goal', 'anon cannot call set_goal');
select throws_ok($$ select public.remove_goal('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month()) $$, '42501', 'permission denied for function remove_goal', 'anon cannot call remove_goal');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, '42501', 'permission denied for function set_currency', 'anon cannot call set_currency');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, '42501', 'permission denied for function set_time_zone', 'anon cannot call set_time_zone');
select throws_ok($$ select public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function get_time_zone', 'anon cannot call get_time_zone');
select throws_ok($$ select public.current_month('aaaaaaaa-0000-0000-0000-000000000000') $$, '42501', 'permission denied for function current_month', 'anon cannot call current_month');
select throws_ok($$ select public.accept_invitation('token', 'Anon') $$, '42501', null, 'anon cannot accept invitations');

reset role;
select * from finish();
rollback;
