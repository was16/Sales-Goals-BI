-- Who can manage invitations, and when one can be accepted.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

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

-- As postgres, because only the owner sees them.
create function pg_temp.invitation(email text) returns uuid language sql security definer as $$
  select i.id from public.invitations i where i.email = invitation.email;
$$;

-- The same value is asserted in tests/server/token.test.ts.
select is(private.hash_token('fixed-test-token'), 'abae2c734c2b0249ef1d413fdf30c332c6875fde570f9bbeef4295966f0b4943', 'SQL and Node hash tokens the same way');

-- Owner --------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'guest@d.example', 'manager', encode(sha256('guest-token'), 'hex')) $$, 'owner can invite');
select results_eq(
  $$ select email, role::text, invited_by, expires_at > now() + interval '6 days', accepted_at is null from public.invitations $$,
  $$ values ('guest@d.example', 'manager', 'a0000000-0000-0000-0000-000000000001'::uuid, true, true) $$,
  'owner can list; inviter and expiry are set by the database');
select throws_ok('select token_hash from public.invitations', '42501', null, 'token_hash is not readable');
reset role;
select throws_ok($$ insert into public.invitations (organization_id, email, role, token_hash, invited_by) values ('aaaaaaaa-0000-0000-0000-000000000000', 'guest@d.example', 'seller', repeat('1', 64), 'a0000000-0000-0000-0000-000000000001') $$, '23505', null, 'only one pending invitation per email');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'boss@d.example', 'owner', repeat('2', 64)) $$, '23514', null, 'owner role cannot be invited');
select throws_ok($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'Upper@d.example', 'seller', repeat('3', 64)) $$, '23514', null, 'emails must be lowercase');
select ok(pg_temp.refused($$ insert into public.invitations (organization_id, email, role, token_hash, invited_by) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('4', 64), 'a0000000-0000-0000-0000-000000000002') $$), 'inviter cannot be forged');
select ok(pg_temp.refused($$ insert into public.invitations (organization_id, email, role, token_hash, expires_at) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('5', 64), 'infinity') $$), 'expiry cannot be set');
select ok(pg_temp.refused($$ insert into public.invitations (organization_id, email, role, token_hash, accepted_at) values ('aaaaaaaa-0000-0000-0000-000000000000', 'p@d.example', 'seller', repeat('6', 64), now()) $$), 'acceptance cannot be set');
select throws_ok($$ select private.usable_invitation('guest-token') $$, '42501', null, 'internal functions are not callable');

-- Manager and seller ---------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is_empty('select id from public.invitations', 'manager cannot list');
select ok(pg_temp.refused($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'm@d.example', 'seller', repeat('7', 64)) $$), 'manager cannot invite');
select ok(pg_temp.refused($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'm@d.example', 'seller', repeat('7', 64)) $$), 'nor with the function');
select ok(pg_temp.refused($$ select public.revoke_invitation('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.invitation('guest@d.example')) $$), 'manager cannot revoke');
select ok(pg_temp.refused('delete from public.invitations where id is not null'), 'nor delete');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select id from public.invitations', 'seller cannot list');
select ok(pg_temp.refused($$ insert into public.invitations (organization_id, email, role, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 's@d.example', 'seller', repeat('8', 64)) $$), 'seller cannot invite');
select ok(pg_temp.refused($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 's@d.example', 'seller', repeat('8', 64)) $$), 'nor with the function');
select ok(pg_temp.refused($$ select public.revoke_invitation('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.invitation('guest@d.example')) $$), 'seller cannot revoke');
select ok(pg_temp.refused('delete from public.invitations where id is not null'), 'nor delete');
reset role;
select is((select count(*) from public.invitations), 1::bigint, 'the invitation survived all of it');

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
select ok(pg_temp.refused($$ delete from public.invitations where email = 'other@d.example' $$), 'not even the owner deletes directly');
select lives_ok($$ select public.revoke_invitation('aaaaaaaa-0000-0000-0000-000000000000', id) from public.invitations where email in ('other@d.example', 'guest@d.example') $$, 'owner can revoke');
select lives_ok($$ select public.revoke_invitation('aaaaaaaa-0000-0000-0000-000000000000', gen_random_uuid()) $$, 'an unknown one does nothing');
select is_empty($$ select id from public.invitations where email = 'other@d.example' $$, 'the pending invitation is gone');
select isnt_empty($$ select id from public.invitations where email = 'guest@d.example' $$, 'an accepted invitation is kept');
select lives_ok($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'other@d.example', 'seller', encode(sha256('first-token'), 'hex')) $$, 'the same email can be invited again');
select lives_ok($$ select public.create_invitation('aaaaaaaa-0000-0000-0000-000000000000', 'other@d.example', 'manager', encode(sha256('replacement-token'), 'hex')) $$, 'also while the other one is open');
select results_eq($$ select role::text from public.invitations where email = 'other@d.example' $$, array['manager'], 'which it replaces');
select lives_ok($$ select public.revoke_invitation('aaaaaaaa-0000-0000-0000-000000000000', id) from public.invitations where email = 'other@d.example' $$, 'and it can be revoked');
reset role;
select is((select string_agg(payload ->> 'target' || ' ' || coalesce(payload ->> 'operation', '-') || ' ' || (payload ->> 'by'), ', ' order by created_at, payload ->> 'by') from public.audit_log where payload ->> 'target' in ('create_invitation', 'revoke_invitation')), 'create_invitation - manager, revoke_invitation - manager, create_invitation - seller, revoke_invitation - seller', 'only what was refused is an attempt');
select pg_temp.act_as('d0000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_invitation('replacement-token', 'Other') $$, 'SG001', null, 'a revoked invitation is refused');

reset role;
select * from finish();
rollback;
