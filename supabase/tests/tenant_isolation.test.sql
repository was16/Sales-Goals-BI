-- A member of organization A must never read or write organization B.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now());
insert into public.organizations (id, name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner A'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'seller', 'Seller A'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B');
insert into public.invitations (id, organization_id, email, role, token_hash, invited_by) values
  ('eeeeeeee-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000000', 'x@a.example', 'seller', repeat('a', 64), 'a0000000-0000-0000-0000-000000000001'),
  ('eeeeeeee-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000000', 'x@b.example', 'seller', repeat('b', 64), 'b0000000-0000-0000-0000-000000000001');

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every public table has RLS enabled');

-- Owner of A: the most privileged role still stops at the tenant border.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');

select results_eq('select name from public.organizations', array['Org A'], 'A sees only its organization');
select results_eq('select display_name from public.memberships order by 1', array['Owner A', 'Seller A'], 'A sees only its memberships');
select results_eq('select email from public.invitations', array['x@a.example'], 'A sees only its invitations');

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

-- Not signed in.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select id from public.organizations', '42501', null, 'anon cannot read organizations');
select throws_ok('select id from public.memberships', '42501', null, 'anon cannot read memberships');
select throws_ok('select id from public.invitations', '42501', null, 'anon cannot read invitations');
select throws_ok($$ select public.create_organization('Anon Org', 'Anon') $$, '42501', null, 'anon cannot create organizations');
select throws_ok($$ select public.accept_invitation('token', 'Anon') $$, '42501', null, 'anon cannot accept invitations');

reset role;
select * from finish();
rollback;
