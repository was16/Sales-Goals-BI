-- What sellers can do and see, and who decides it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'seller@b.example', now()),
  ('d0000000-0000-0000-0000-000000000001', 'guest@d.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004', 'seller', 'Bia'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Seller B');
insert into public.invitations (organization_id, email, role, token_hash, invited_by) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'guest@d.example', 'seller', encode(sha256('guest-token'), 'hex'), 'a0000000-0000-0000-0000-000000000001');
insert into public.goals (organization_id, period, target_amount) values
  ('aaaaaaaa-0000-0000-0000-000000000000', private.month_at('UTC', now()), 1000);

-- Defaults -------------------------------------------------------------------
select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select is(public.accept_invitation('guest-token', 'Guest'), 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'a seller accepts an invitation');
select results_eq(
  $$ select permission::text from public.seller_permissions order by permission $$,
  array['record_sales', 'view_charts', 'view_company_progress', 'view_goals', 'view_members', 'view_own_progress', 'view_ranking', 'view_top_products'], 'and gets the default permissions');
reset role;
select is_empty(
  $$ select 1 from public.seller_permissions where seller_id in ('a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002') $$,
  'owners and managers have no rows');

-- Changing -------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{view_goals,return_sales,record_sales}') $$, 'owner changes the permissions of a seller');
select results_eq(
  $$ select permission::text from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000003' order by permission $$,
  array['record_sales', 'return_sales', 'view_goals'], 'the seller has exactly those');
select results_eq(
  $$ select permission::text from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000004' order by permission $$,
  array['record_sales', 'view_charts', 'view_company_progress', 'view_goals', 'view_members', 'view_own_progress', 'view_ranking', 'view_top_products'], 'and other sellers keep theirs');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{cancel_sales}') $$, 'manager changes them too');
select results_eq(
  $$ select permission::text from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000003' $$,
  array['cancel_sales'], 'the old ones are gone');
select set_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'permissions.changed', 'membership', 'a1000000-0000-0000-0000-000000000003'::uuid, '{"old": ["record_sales", "view_goals", "view_members", "view_own_progress", "view_company_progress", "view_ranking", "view_charts", "view_top_products"], "new": ["record_sales", "return_sales", "view_goals"]}'::jsonb),
    ('a0000000-0000-0000-0000-000000000002', 'permissions.changed', 'membership', 'a1000000-0000-0000-0000-000000000003', '{"old": ["record_sales", "return_sales", "view_goals"], "new": ["cancel_sales"]}') $$,
  'each change is logged with its author and both sets, in the order of the type');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{cancel_sales}') $$, 'the same set is accepted');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{cancel_sales,cancel_sales}') $$, 'and so are repeated values');
select is((select count(*) from public.audit_log), 2::bigint, 'but neither is logged');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{}') $$, 'an empty set is accepted');
select is_empty($$ select 1 from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000003' $$, 'and removes everything');
select is((select payload from public.audit_log where payload -> 'new' = '[]'), '{"old": ["cancel_sales"], "new": []}'::jsonb, 'which is logged');

-- Refused changes ------------------------------------------------------------
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000001', '{}') $$, 'SG004', null, 'an owner has no permissions to change');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000002', '{}') $$, 'SG004', null, 'nor has a manager');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', '{}') $$, 'SG004', null, 'a seller of another organization is refused');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', null) $$, '22004', null, 'a null list is refused');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{view_goals,null}') $$, '22004', null, 'a null permission is refused');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{}') $$, '42501', null, 'a seller cannot change a colleague');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{record_sales}') $$, '42501', null, 'nor themselves');

-- The change and its entry succeed or fail together --------------------------
reset role;
create function private.refuse_audit() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is unavailable' using errcode = 'P0001';
end;
$$;
create trigger refuse_audit before insert on public.audit_log
  for each row execute function private.refuse_audit();
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{}') $$, 'P0001', null, 'permissions do not change without their entry');
select is((select count(*) from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000004'), 8::bigint, 'the seller keeps the old ones');
reset role;
drop trigger refuse_audit on public.audit_log;

-- What each permission shows -------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select is((select count(*) from public.goals), 1::bigint, 'with view_goals, a seller reads goals');
select set_eq('select display_name from public.memberships', array['Owner', 'Manager', 'Ana', 'Bia', 'Guest'], 'with view_members, a seller reads every member');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{view_goals}');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select is((select count(*) from public.goals), 1::bigint, 'with only view_goals, a seller still reads goals');
select set_eq('select display_name from public.memberships', array['Ana', 'Bia', 'Guest'], 'and the names of the sellers, but not of the others');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{view_members}');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select is_empty('select id from public.goals', 'without view_goals, a seller reads no goals');
select set_eq('select display_name from public.memberships', array['Owner', 'Manager', 'Ana', 'Bia', 'Guest'], 'but still every member');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', '{}');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');
select is_empty('select id from public.goals', 'without both, a seller reads no goals');
select results_eq('select display_name from public.memberships', array['Bia'], 'and only their own membership');
select results_eq('select name from public.organizations', array['Org A'], 'but still their organization');

reset role;
select * from finish();
rollback;
