-- create_organization and the role helper.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now()),
  ('d0000000-0000-0000-0000-000000000001', 'founder@d.example', now());
insert into public.organizations (id, name) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller');

select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.create_organization('  New Org  ', ' Founder ') $$, 'a user can create an organization');
select results_eq(
  $$ select o.name, m.display_name, m.role::text from public.organizations o join public.memberships m on m.organization_id = o.id $$,
  $$ values ('New Org', 'Founder', 'owner') $$,
  'the creator becomes owner and names are trimmed');
select throws_ok($$ select public.create_organization('Orphan Org', 'x') $$, '23514', null, 'an invalid display name fails');
select throws_ok($$ select public.create_organization('x', 'Founder') $$, '23514', null, 'an invalid organization name fails');
reset role;
select is_empty($$ select id from public.organizations where name = 'Orphan Org' $$, 'a failed creation leaves no organization behind');

-- One row per role level: seller, manager, owner.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'seller'), 'owner has seller level');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'manager'), 'owner has manager level');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'owner'), 'owner has owner level');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'seller'), 'manager has seller level');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'manager'), 'manager has manager level');
select ok(not private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'owner'), 'manager lacks owner level');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'seller'), 'seller has seller level');
select ok(not private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'manager'), 'seller lacks manager level');
select ok(not private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'owner'), 'seller lacks owner level');
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select ok(not private.has_role('aaaaaaaa-0000-0000-0000-000000000000', 'seller'), 'a non-member has no level');
select ok(not private.is_member('aaaaaaaa-0000-0000-0000-000000000000'), 'a non-member is not a member');

reset role;
select * from finish();
rollback;
