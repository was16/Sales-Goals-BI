-- Sales sent by other systems, the tokens that authorize them, and seller codes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(123);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

-- The caller of the webhook.
create function pg_temp.act_as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
$$;

-- Org A's current day, so that the tests pass on any date.
create function pg_temp.today() returns date language sql security definer as $$
  select private.day_at('America/Sao_Paulo', now());
$$;

-- Whoever asks:
create function pg_temp.code(member_id uuid) returns text language sql security definer as $$
  select code from public.seller_codes where seller_id = member_id;
$$;
create function pg_temp.token_id(token_label text) returns uuid language sql security definer as $$
  select id from public.webhook_tokens where label = token_label;
$$;
create function pg_temp.sale(sale_external_id text) returns uuid language sql security definer as $$
  select id from public.sales
  where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and external_id = sale_external_id;
$$;
-- Every sale, the number of audit entries and the counter of each organization.
create function pg_temp.state() returns text language sql security definer as $$
  select concat_ws(' | ',
    (select string_agg(s::text, ' ' order by s.organization_id, s.number) from public.sales s),
    (select count(*) from public.audit_log),
    (select string_agg(o.sale_count::text, ' ' order by o.id) from public.organizations o));
$$;

-- Org A's valid call, with one argument changed at a time.
create function pg_temp.send(
  token text default 'token-a',
  external_id text default 'NEW',
  seller_code text default pg_temp.code('a1000000-0000-0000-0000-000000000003'),
  amount numeric default 10,
  currency text default 'BRL'
) returns table (number int, sold_on date, created boolean) language sql as $$
  select * from public.record_webhook_sale(token, external_id, seller_code, amount, currency);
$$;
-- The call fails with the code and a fixed message, and leaves nothing behind.
create function pg_temp.refused(call text, code text, message text, description text)
returns setof text language plpgsql as $$
declare
  before text := pg_temp.state();
begin
  return next throws_ok('select * from pg_temp.send(' || call || ')', code, message, description);
  return next is(pg_temp.state(), before, description || ': nothing is recorded');
end;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('a0000000-0000-0000-0000-000000000005', 'new@a.example', now()),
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

-- Seller codes ---------------------------------------------------------------
select results_eq(
  $$ select organization_id, seller_id, code ~ '^sel_[0-9a-f]{12}$' from public.seller_codes where seller_id::text like '%1000000-%' order by seller_id $$,
  $$ values
    ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'a1000000-0000-0000-0000-000000000003'::uuid, true),
    ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000004', true),
    ('bbbbbbbb-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', true) $$,
  'each new seller gets one code; owners and managers get none');
select isnt(pg_temp.code('a1000000-0000-0000-0000-000000000003'), pg_temp.code('a1000000-0000-0000-0000-000000000004'), 'codes are different');
insert into public.invitations (organization_id, email, role, token_hash, invited_by) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'new@a.example', 'seller', encode(sha256('invitation'), 'hex'), 'a0000000-0000-0000-0000-000000000001');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000005');
select lives_ok($$ select public.accept_invitation('invitation', 'New seller') $$, 'a seller accepts an invitation');
reset role;
select is(
  (select count(*) from public.seller_codes c join public.memberships m on m.id = c.seller_id where m.user_id = 'a0000000-0000-0000-0000-000000000005'),
  1::bigint, 'and gets one code too');

-- Managing tokens ------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Store system', encode(sha256('token-a'), 'hex')) $$, 'the owner creates a token');
select lives_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Old system', encode(sha256('token-old'), 'hex')) $$, 'and another one');
select results_eq(
  $$ select organization_id, label, created_at, revoked_at from public.webhook_tokens order by label $$,
  $$ values
    ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'Old system', now(), null::timestamptz),
    ('aaaaaaaa-0000-0000-0000-000000000000', 'Store system', now(), null) $$,
  'the owner reads both, which are active');
select throws_ok('select token_hash from public.webhook_tokens', '42501', null, 'but not their hash');
select is((select count(*) from public.seller_codes), 3::bigint, 'the owner reads the seller codes');
select throws_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', ' x ', encode(sha256('token-x'), 'hex')) $$, '23514', null, 'an invalid label is refused');
select throws_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Plain text', 'token-x') $$, '23514', null, 'a token instead of its hash is refused');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.create_webhook_token('bbbbbbbb-0000-0000-0000-000000000000', 'System B', encode(sha256('token-b'), 'hex')) $$, 'the owner of B creates a token');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('Old system')) $$, 'the owner revokes a token');
select results_eq(
  $$ select label, revoked_at from public.webhook_tokens order by label $$,
  $$ values ('Old system', now()), ('Store system', null::timestamptz) $$,
  'it stays, marked as revoked, and the other one does not change');
select lives_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('Old system')) $$, 'revoking it again does nothing');
select throws_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('System B')) $$, 'SG014', 'Token not found', 'a token of B is not found in A');
select throws_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', '99999999-0000-0000-0000-000000000001') $$, 'SG014', 'Token not found', 'with the same error as for an unknown one');
select set_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'token.created', 'webhook_token', pg_temp.token_id('Store system'), '{"label": "Store system"}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', 'token.created', 'webhook_token', pg_temp.token_id('Old system'), '{"label": "Old system"}'),
    ('a0000000-0000-0000-0000-000000000001', 'token.revoked', 'webhook_token', pg_temp.token_id('Old system'), '{"label": "Old system"}') $$,
  'one entry for each token created or revoked, and none for refused or repeated calls');
select is((select count(*) from public.audit_log), 3::bigint, 'so there are three');

-- The manager, and then a seller.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Mine', repeat('1', 64)) $$, '42501', 'Only owners of this organization can do this', 'a manager cannot create tokens');
select throws_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('Store system')) $$, '42501', 'Only owners of this organization can do this', 'nor revoke them');
select is_empty('select id from public.webhook_tokens', 'nor list them');
select is_empty('select code from public.seller_codes', 'nor list the seller codes');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.create_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', 'Mine', repeat('1', 64)) $$, '42501', 'Only owners of this organization can do this', 'a seller cannot create tokens');
select throws_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('Store system')) $$, '42501', 'Only owners of this organization can do this', 'nor revoke them');
select is_empty('select id from public.webhook_tokens', 'nor list them');
select is_empty('select code from public.seller_codes', 'nor list the seller codes, not even their own');

-- The first sale alone locks the currency ------------------------------------
select pg_temp.act_as_anon();
select results_eq(
  $$ select * from public.record_webhook_sale('token-a', 'ORDER-1', pg_temp.code('a1000000-0000-0000-0000-000000000003'), 100.50, 'BRL') $$,
  $$ values (1, pg_temp.today(), true) $$,
  'a valid call answers with the number and the day of the new sale');
reset role;
select results_eq(
  $$ select organization_id, number, seller_id, amount, sold_on, occurred_at, source::text, external_id, canceled_at from public.sales where external_id = 'ORDER-1' $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 1, 'a1000000-0000-0000-0000-000000000003'::uuid, 100.50, pg_temp.today(), now(), 'webhook', 'ORDER-1', null::timestamptz) $$,
  'which is recorded for the right seller, today');
select results_eq(
  $$ select organization_id, actor_id, entity, entity_id, payload from public.audit_log where action = 'sale.recorded' $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, null::uuid, 'sale', pg_temp.sale('ORDER-1'), jsonb_build_object(
    'number', 1, 'seller_id', 'a1000000-0000-0000-0000-000000000003', 'day', pg_temp.today(), 'currency', 'BRL', 'amount', 100.50,
    'external_id', 'ORDER-1', 'token_id', pg_temp.token_id('Store system'))) $$,
  'its entry has the token instead of a user');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'SG006', null, 'a webhook sale locks the currency');
select is(public.sales_total('aaaaaaaa-0000-0000-0000-000000000000', date_trunc('month', pg_temp.today())::date), 100.50, 'and counts in the total');
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', 20, 'a1000000-0000-0000-0000-000000000004'), 2, 'sales by hand continue the same numbers');
select results_eq(
  'select source::text, external_id from public.sales where number = 2',
  $$ values ('manual', null) $$, 'and have no external id');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select results_eq('select external_id from public.sales', array['ORDER-1'], 'the seller sees the webhook sale');

-- The token comes first ------------------------------------------------------
select pg_temp.act_as_anon();
select pg_temp.refused($$ 'unknown' $$, 'SG014', 'Unknown or revoked token', 'an unknown token');
select pg_temp.refused($$ 'token-old' $$, 'SG014', 'Unknown or revoked token', 'a revoked token');
select pg_temp.refused($$ null $$, 'SG014', 'Unknown or revoked token', 'a null token');
select pg_temp.refused($$ 'token-old', null, 'x', -1, 'GBP' $$, 'SG014', 'Unknown or revoked token', 'a revoked token with invalid values');
select throws_ok($$ select * from public.record_webhook_sale('token-old') $$, 'SG014', 'Unknown or revoked token', 'only a revoked token');
select throws_ok($$ select * from public.record_webhook_sale('token-a') $$, 'SG019', 'Invalid external id', 'only an active token stops at the external id');

-- Invalid values -------------------------------------------------------------
select pg_temp.refused($$ external_id => null $$, 'SG019', 'Invalid external id', 'a null external id');
select pg_temp.refused($$ external_id => '' $$, 'SG019', 'Invalid external id', 'an empty external id');
select pg_temp.refused($$ external_id => repeat('x', 101) $$, 'SG019', 'Invalid external id', 'a long external id');
select pg_temp.refused($$ external_id => ' A' $$, 'SG019', 'Invalid external id', 'a space before the external id');
select pg_temp.refused($$ external_id => 'A ' $$, 'SG019', 'Invalid external id', 'a space after the external id');
select pg_temp.refused($$ external_id => E'\tA' $$, 'SG019', 'Invalid external id', 'a tab before the external id');
select pg_temp.refused($$ external_id => E'A\t' $$, 'SG019', 'Invalid external id', 'a tab after the external id');
select pg_temp.refused($$ external_id => E'\nA' $$, 'SG019', 'Invalid external id', 'a line break before the external id');
select pg_temp.refused($$ external_id => E'A\n' $$, 'SG019', 'Invalid external id', 'a line break after the external id');
select pg_temp.refused($$ external_id => U&'\FEFFA' $$, 'SG019', 'Invalid external id', 'a byte order mark before the external id');
select pg_temp.refused($$ external_id => U&'A\00A0' $$, 'SG019', 'Invalid external id', 'a non-breaking space after the external id');
select pg_temp.refused($$ external_id => E'A\nB' $$, 'SG019', 'Invalid external id', 'a line break inside the external id');
select pg_temp.refused($$ external_id => E'A\u007fB' $$, 'SG019', 'Invalid external id', 'a control character inside the external id');
select pg_temp.refused($$ currency => 'USD' $$, 'SG015', 'Not the currency of the organization', 'another currency');
select pg_temp.refused($$ currency => 'GBP' $$, 'SG015', 'Not the currency of the organization', 'an unknown currency');
select pg_temp.refused($$ currency => null $$, 'SG015', 'Not the currency of the organization', 'a null currency');
select pg_temp.refused($$ seller_code => 'sel_000000000000' $$, 'SG016', 'Unknown seller code', 'an unknown seller code');
select pg_temp.refused($$ seller_code => null $$, 'SG016', 'Unknown seller code', 'a null seller code');
select pg_temp.refused($$ seller_code => pg_temp.code('b1000000-0000-0000-0000-000000000002') $$, 'SG016', 'Unknown seller code', 'the code of a seller of another organization');
select pg_temp.refused($$ amount => null $$, 'SG005', 'Invalid amount', 'a null amount');
select pg_temp.refused($$ amount => 'NaN' $$, 'SG005', 'Invalid amount', 'NaN');
select pg_temp.refused($$ amount => 0 $$, 'SG005', 'Invalid amount', 'zero');
select pg_temp.refused($$ amount => -1 $$, 'SG005', 'Invalid amount', 'a negative amount');
select pg_temp.refused($$ amount => 10.005 $$, 'SG005', 'Invalid amount', 'a third decimal');
select pg_temp.refused($$ amount => 10000000000 $$, 'SG005', 'Invalid amount', 'an amount over the limit');

-- Repeated and conflicting deliveries ----------------------------------------
select set_config('test.state', pg_temp.state(), true);
select results_eq($$ select * from pg_temp.send(external_id => 'ORDER-1', amount => 100.5) $$, $$ values (1, pg_temp.today(), false) $$, 'an identical delivery answers with the original sale');
select is(pg_temp.state(), current_setting('test.state'), 'and records nothing');
select pg_temp.refused($$ external_id => 'ORDER-1', amount => 100.51 $$, 'SG017', 'The external id belongs to a different sale', 'the same external id with another amount');
select pg_temp.refused($$ external_id => 'ORDER-1', amount => 100.5, seller_code => pg_temp.code('a1000000-0000-0000-0000-000000000004') $$, 'SG017', 'The external id belongs to a different sale', 'the same external id with another seller');
select results_eq($$ select number, created from pg_temp.send(external_id => 'order-1') $$, $$ values (3, true) $$, 'upper and lower case are different ids');
select results_eq($$ select number, created from pg_temp.send(external_id => repeat(U&'\+01F6D2', 100)) $$, $$ values (4, true) $$, 'an external id can have 100 characters, whatever their size');
select results_eq(
  $$ select number, created from public.record_webhook_sale('token-b', 'ORDER-1', pg_temp.code('b1000000-0000-0000-0000-000000000002'), 7, 'USD') $$,
  $$ values (1, true) $$, 'another organization can use the same external id, with its own numbers');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.sale('ORDER-1')) $$, 'a manager cancels a webhook sale');
select lives_ok($$ select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', '{view_goals}') $$, 'and removes the permission of the seller');
select pg_temp.act_as_anon();
select set_config('test.state', pg_temp.state(), true);
select results_eq($$ select * from pg_temp.send(external_id => 'ORDER-1', amount => 100.5) $$, $$ values (1, pg_temp.today(), false) $$, 'an identical delivery stays harmless after both');
select is(pg_temp.state(), current_setting('test.state'), 'and records nothing');
select pg_temp.refused($$ external_id => 'ORDER-1' $$, 'SG017', 'The external id belongs to a different sale', 'a different delivery with that id, without the permission');
select pg_temp.refused($$ external_id => 'ORDER-2' $$, 'SG018', 'The seller cannot record sales', 'a new delivery without the permission');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.revoke_webhook_token('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.token_id('Store system')) $$, 'the owner revokes the token');
select pg_temp.act_as_anon();
select throws_ok($$ select * from pg_temp.send(external_id => 'ORDER-1', amount => 100.5) $$, 'SG014', 'Unknown or revoked token', 'not even an identical delivery works after that');

-- Constraints and the audit log ----------------------------------------------
reset role;
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on, source) values ('aaaaaaaa-0000-0000-0000-000000000000', 90, 'a1000000-0000-0000-0000-000000000003', 1, current_date, 'webhook') $$, '23514', null, 'a webhook sale needs an external id');
select throws_ok($$ insert into public.sales (organization_id, number, seller_id, amount, sold_on, external_id) values ('aaaaaaaa-0000-0000-0000-000000000000', 90, 'a1000000-0000-0000-0000-000000000003', 1, current_date, 'X') $$, '23514', null, 'a sale by hand cannot have one');
select throws_ok($$ insert into public.audit_log (organization_id, action, entity, entity_id, payload) values ('aaaaaaaa-0000-0000-0000-000000000000', 'test', 'sale', gen_random_uuid(), '{}') $$, '23514', null, 'an entry without a user needs a token');
select is_empty(
  $$ select l.id from public.audit_log l cross join unnest(array['token-a', 'token-old', 'token-b']) as t (token)
     where strpos(l::text, t.token) > 0 or strpos(l::text, private.hash_token(t.token)) > 0 $$,
  'no entry has a token or its hash');

-- A sale and its entry succeed or fail together.
create function private.refuse_audit() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is unavailable' using errcode = 'P0001';
end;
$$;
create trigger refuse_audit before insert on public.audit_log
  for each row execute function private.refuse_audit();
select set_config('test.state', pg_temp.state(), true);
select pg_temp.act_as_anon();
select throws_ok($$ select * from public.record_webhook_sale('token-b', 'ORDER-2', pg_temp.code('b1000000-0000-0000-0000-000000000002'), 7, 'USD') $$, 'P0001', null, 'a webhook sale is not recorded without its entry');
select is(pg_temp.state(), current_setting('test.state'), 'and no number is used');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.create_webhook_token('bbbbbbbb-0000-0000-0000-000000000000', 'Other', repeat('2', 64)) $$, 'P0001', null, 'a token is not created without its entry');
select throws_ok($$ select public.revoke_webhook_token('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.token_id('System B')) $$, 'P0001', null, 'nor revoked');
select results_eq('select label, revoked_at from public.webhook_tokens', $$ values ('System B', null::timestamptz) $$, 'so the tokens do not change');

reset role;
select * from finish();
rollback;
