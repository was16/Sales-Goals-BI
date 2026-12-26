-- Who can manage invitations, and when one can be accepted.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('d0000000-0000-0000-0000-000000000001', 'Guest@d.example', now()),
  ('d0000000-0000-0000-0000-000000000002', 'other@d.example', now()),
  ('d0000000-0000-0000-0000-000000000003', 'unconfirmed@d.example', null);
insert into public.organizations (id, name, currency, time_zone) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'USD', 'UTC');
insert into public.memberships (organization_id, user_id, role, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller');

-- The same value is asserted in tests/server/invitations/token.test.ts.
select is(private.hash_token('fixed-test-token'), 'abae2c734c2b0249ef1d413fdf30c332c6875fde570f9bbeef4295966f0b4943', 'SQL and Node hash tokens the same way');

-- Owner --------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'guest@d.example', 'manager', encode(sha256('guest-token'), 'hex')) $$, 'owner can invite');
select results_eq(
  $$ select email, role::text, invited_by, expires_at > now() + interval '6 days', accepted_at is null from public.invitations $$,
  $$ values ('guest@d.example', 'manager', 'a0000000-0000-0000-0000-000000000001'::uuid, true, true) $$,
  'owner can list; inviter and expiry are set by the database');
select throws_ok('select token_hash from public.invitations', '42501', null, 'token_hash is not readable');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'guest@d.example', 'seller', repeat('1', 64)) $$, '23505', null, 'only one pending invitation per email');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'boss@d.example', 'owner', repeat('2', 64)) $$, '23514', null, 'owner role cannot be invited');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Upper@d.example', 'seller', repeat('3', 64)) $$, '23514', null, 'emails must be lowercase');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash, invited_by) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('4', 64), 'a0000000-0000-0000-0000-000000000002') $$, '42501', null, 'inviter cannot be forged');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash, expires_at) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('5', 64), 'infinity') $$, '42501', null, 'expiry cannot be set');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash, accepted_at) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('6', 64), now()) $$, '42501', null, 'acceptance cannot be set');
select throws_ok($$ select private.usable_invitation('guest-token') $$, '42501', null, 'internal functions are not callable');

-- Manager and seller ---------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is_empty('select id from public.invitations', 'manager cannot list');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'm@d.example', 'seller', repeat('7', 64)) $$, '42501', null, 'manager cannot invite');
select lives_ok('delete from public.invitations where id is not null', 'manager delete matches no rows');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select id from public.invitations', 'seller cannot list');
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 's@d.example', 'seller', repeat('8', 64)) $$, '42501', null, 'seller cannot invite');
select lives_ok('delete from public.invitations where id is not null', 'seller delete matches no rows');
reset role;
select is((select count(*) from public.invitations), 1::bigint, 'the invitation survived both deletes');

-- Accepting ------------------------------------------------------------------
insert into public.invitations (organization_id, email, role, token_hash, invited_by, expires_at) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'other@d.example', 'seller', encode(sha256('expired-token'), 'hex'), 'a0000000-0000-0000-0000-000000000001', now() - interval '1 second'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'unconfirmed@d.example', 'seller', encode(sha256('unconfirmed-token'), 'hex'), 'a0000000-0000-0000-0000-000000000001', now() + interval '1 day'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'seller@a.example', 'manager', encode(sha256('member-token'), 'hex'), 'a0000000-0000-0000-0000-000000000001', now() + interval '1 day');

select pg_temp.act_as('d0000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_invitation('guest-token', 'Other') $$, 'SG001', null, 'another email cannot accept');
select throws_ok($$ select * from public.preview_invitation('guest-token') $$, 'SG001', null, 'another email cannot preview');
select throws_ok($$ select public.accept_invitation('expired-token', 'Other') $$, 'SG001', null, 'an expired invitation is refused');
select throws_ok($$ select public.accept_invitation('unknown-token', 'Other') $$, 'SG001', null, 'an unknown token is refused');
select pg_temp.act_as('d0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.accept_invitation('unconfirmed-token', 'Unconfirmed') $$, 'SG001', null, 'an unconfirmed email is refused');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.accept_invitation('member-token', 'Seller') $$, 'SG002', null, 'an existing member is told so');
select is((select role::text from public.memberships where user_id = 'a0000000-0000-0000-0000-000000000003'), 'seller', 'and keeps the same role');

select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select results_eq($$ select organization_name, role::text from public.preview_invitation('guest-token') $$, $$ values ('Org A', 'manager') $$, 'the invited user can preview, whatever the email case');
select throws_ok($$ select public.accept_invitation('guest-token', 'x') $$, '23514', null, 'an invalid display name fails');
select is(public.accept_invitation('guest-token', ' Guest '), 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'accepting returns the organization');
select results_eq($$ select role::text, display_name from public.memberships where user_id = 'd0000000-0000-0000-0000-000000000001' $$, $$ values ('manager', 'Guest') $$, 'the member gets exactly the invited role');
select throws_ok($$ select public.accept_invitation('guest-token', 'Guest') $$, 'SG001', null, 'an invitation works only once');

-- Revoking -------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ delete from public.invitations where email in ('other@d.example', 'guest@d.example') $$, 'owner can delete');
select is_empty($$ select id from public.invitations where email = 'other@d.example' $$, 'the pending invitation is gone');
select isnt_empty($$ select id from public.invitations where email = 'guest@d.example' $$, 'an accepted invitation is kept');
select lives_ok($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'other@d.example', 'seller', encode(sha256('replacement-token'), 'hex')) $$, 'the same email can be invited again');
delete from public.invitations where email = 'other@d.example';
select pg_temp.act_as('d0000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_invitation('replacement-token', 'Other') $$, 'SG001', null, 'a revoked invitation is refused');

reset role;
select * from finish();
rollback;
