-- The notice of attempts to see hidden amounts, and the reading of the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(86);

create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.act_as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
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

-- CI has no Realtime service. The announcements go to a table, and everything before them is real.
create temp table sent (receiver text, channel uuid);
create or replace function private.send_to_tv(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent values ('tv', send_to_tv.channel);
$$;
create or replace function private.send_to_managers(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent values ('people', send_to_managers.channel);
$$;

-- Someone manages B and sells in A. Nobody has the last user as a member.
insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'both@b.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name, created_at) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Olga', '2026-01-01'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Marta', '2026-06-10'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana', '2026-01-01'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Bruno in A', '2026-01-01'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Oscar', '2026-01-01'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'manager', 'Bruno in B', '2026-01-01');
insert into public.webhook_tokens (id, organization_id, label, token_hash) values
  ('a4000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Store system', repeat('a', 64)),
  ('b4000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Token of B', repeat('b', 64));
update public.tv_settings set token_hash = private.hash_token('tv-a'), link_created_at = now() where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
update public.tv_settings set token_hash = private.hash_token('tv-b'), link_created_at = now() where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000';

create function pg_temp.entry(number int) returns uuid language sql as $$
  select ('e0000000-0000-0000-0000-' || lpad(number::text, 12, '0'))::uuid;
$$;
create function pg_temp.numbers(ids uuid[]) returns int[] language sql as $$
  select coalesce(array_agg(right(id::text, 12)::int order by position), '{}') from unnest(ids) with ordinality u (id, position);
$$;
-- Adds an entry to the log, as postgres. By default, an attempt with the link of A.
create function pg_temp.add(
  number int, at timestamptz, action text default 'tv.amounts_refused', actor uuid default null,
  payload jsonb default '{}', entity uuid default gen_random_uuid(),
  org_id uuid default 'aaaaaaaa-0000-0000-0000-000000000000'
) returns void language sql security definer as $$
  insert into public.audit_log (id, organization_id, actor_id, action, entity, entity_id, payload, created_at)
  values (pg_temp.entry(number), org_id, actor, action, 'test', entity, payload, at);
$$;

-- Announcement ---------------------------------------------------------------
create function pg_temp.sent_to() returns text[] language sql security definer as $$
  select coalesce(array_agg(concat_ws(' ', e.receiver, case e.channel when s.owner_channel then 'owner' when s.attempts_channel then 'managers' end, o.name) order by e.channel = s.attempts_channel, o.name), '{}')
  from pg_temp.sent e
  left join public.tv_settings s on e.channel in (s.attempts_channel, s.owner_channel)
  left join public.organizations o on o.id = s.organization_id;
$$;
create function pg_temp.attempts() returns bigint language sql security definer as $$
  select count(*) from public.audit_log where action = 'tv.amounts_refused';
$$;
select is((select count(distinct c) from public.tv_settings s cross join unnest(array[s.channel, s.attempts_channel, s.owner_channel]) c
  where s.organization_id in ('aaaaaaaa-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000')), 6::bigint, 'each organization has two channels of its own, which are not the one of the TV');
delete from sent;
select set_config('app.tv_announced', '', true);
select pg_temp.act_as_anon();
select is(public.tv_by_link('tv-a', true), '{"status": "refused"}'::jsonb, 'an attempt is refused');
select is(pg_temp.attempts(), 1::bigint, 'and recorded');
select is(pg_temp.sent_to(), array['people owner Org A', 'people managers Org A'], 'it is announced once, to the owner and to the managers of its organization, and not to the TV');
select is(public.tv_by_link('tv-a', true), '{"status": "refused"}'::jsonb, 'another one within a minute is refused too');
select is(pg_temp.sent_to(), array['people owner Org A', 'people managers Org A'], 'but neither recorded nor announced');
reset role;
delete from sent;
select pg_temp.act_as_anon();
select is(public.tv_by_link('tv-b', true) ->> 'status', 'refused', 'an attempt in B');
select is(pg_temp.sent_to(), array['people owner Org B', 'people managers Org B'], 'is announced to the owner and the managers of B');
reset role;
delete from sent;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, 'a change of the settings');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'America/Sao_Paulo') $$, 'and another one');
reset role;
select is_empty($$ select 1 from sent where receiver = 'people' $$, 'are not announced to them');

create or replace function private.send_to_managers(channel uuid) returns void language plpgsql
security definer set search_path = '' as $$ begin raise exception 'Realtime is down'; end; $$;
update public.tv_settings set last_refusal_at = null;
set local client_min_messages = error;
select pg_temp.act_as_anon();
select is(public.tv_by_link('tv-a', true), '{"status": "refused"}'::jsonb, 'without announcements, an attempt is still refused');
select is(pg_temp.attempts(), 3::bigint, 'and recorded');
reset role;
create or replace function private.send_to_managers(channel uuid) returns void language sql
security definer set search_path = '' as $$ $$;

-- Counting -------------------------------------------------------------------
delete from public.audit_log;
create function pg_temp.notice() returns table (name text, recorded bigint, last_attempt uuid, last_day date, last_time text) language sql as $$
  select t.organization_name, t.recorded, t.last_attempt, t.last_day, t.last_time from public.attempts() t;
$$;
create function pg_temp.channel_of_a(reader text) returns uuid language sql security definer as $$
  select case reader when 'owner' then s.owner_channel else s.attempts_channel end from public.tv_settings s where s.organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq('select * from pg_temp.notice()', $$ values ('Org A', 0::bigint, null::uuid, null::date, null::text) $$, 'without attempts, there is still a row');
select is((select channel from public.attempts()), pg_temp.channel_of_a('owner'), 'with the channel of the owner');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is((select channel from public.attempts()), pg_temp.channel_of_a('manager'), 'and the manager has the one of the managers');
reset role;
-- The manager joined on June 10. Entry 3 is still in July in São Paulo.
select pg_temp.add(1, '2026-06-01 12:00+00'),
  pg_temp.add(2, '2026-07-01 12:00+00'),
  pg_temp.add(3, '2026-08-01 01:15+00', actor => 'c0000000-0000-0000-0000-000000000001'),
  pg_temp.add(4, '2026-08-02 12:00+00', 'goal.created', 'a0000000-0000-0000-0000-000000000001'),
  pg_temp.add(5, '2026-08-03 12:00+00', org_id => 'bbbbbbbb-0000-0000-0000-000000000000');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq('select * from pg_temp.notice()', $$ values ('Org A', 3::bigint, pg_temp.entry(3), '2026-07-31'::date, '22:15') $$, 'the owner has all the attempts, with the last one in the time zone of the organization');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq('select * from pg_temp.notice()', $$ values ('Org A', 2::bigint, pg_temp.entry(3), '2026-07-31'::date, '22:15') $$, 'the manager has the ones after joining');

-- Dismissing -----------------------------------------------------------------
create function pg_temp.dismiss(number int, org_id uuid default 'aaaaaaaa-0000-0000-0000-000000000000') returns void language sql as $$
  select public.dismiss_attempts(org_id, pg_temp.entry(number));
$$;
create function pg_temp.recorded() returns bigint language sql as $$
  select recorded from public.attempts();
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok('select pg_temp.dismiss(4)', 'dismissing up to an entry that is not an attempt');
select is(pg_temp.recorded(), 3::bigint, 'does nothing');
select lives_ok('select pg_temp.dismiss(5)', 'nor does an attempt of another organization');
select lives_ok('select pg_temp.dismiss(99)', 'nor one that does not exist');
select is(pg_temp.recorded(), 3::bigint, 'all of them stay');
select lives_ok('select pg_temp.dismiss(2)', 'dismissing up to an attempt');
select results_eq('select recorded, last_attempt from pg_temp.notice()', $$ values (1::bigint, pg_temp.entry(3)) $$, 'leaves the later one');
select lives_ok('select pg_temp.dismiss(1)', 'dismissing up to an older one');
select is(pg_temp.recorded(), 1::bigint, 'does not bring the others back');
select lives_ok('select pg_temp.dismiss(3)', 'dismissing up to the last one');
select results_eq('select * from pg_temp.notice()', $$ values ('Org A', 0::bigint, null::uuid, null::date, null::text) $$, 'leaves none');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select is(pg_temp.recorded(), 2::bigint, 'the manager still has all');
reset role;
select pg_temp.add(6, '2026-08-04 12:00+00');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq('select recorded, last_attempt from pg_temp.notice()', $$ values (1::bigint, pg_temp.entry(6)) $$, 'a new attempt comes to who dismissed the others');

-- Two organizations ----------------------------------------------------------
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select results_eq('select name, recorded, last_attempt from pg_temp.notice()', $$ values ('Org B', 1::bigint, pg_temp.entry(5)) $$, 'who manages B and sells in A only gets B');
select ok(pg_temp.refused('select pg_temp.dismiss(6)'), 'and cannot dismiss in A');

-- Roles ----------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select * from public.attempts()', 'a seller gets no attempts and no channel');
select ok(pg_temp.refused('select pg_temp.dismiss(6)'), 'cannot dismiss');
select ok(pg_temp.refused($$ select * from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10) $$), 'and cannot read the log');
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select is_empty('select * from public.attempts()', 'neither can a non-member: no attempts');
select ok(pg_temp.refused('select pg_temp.dismiss(6)'), 'no dismissal');
select ok(pg_temp.refused($$ select * from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10) $$), 'no log');
select pg_temp.act_as_anon();
select throws_ok('select * from public.attempts()', '42501', 'permission denied for function attempts', 'signed out: no attempts');
select throws_ok('select pg_temp.dismiss(6)', '42501', 'permission denied for function dismiss_attempts', 'no dismissal');
select throws_ok($$ select * from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10) $$, '42501', 'permission denied for function audit_entries', 'no log');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok('select member_id from public.attempt_dismissals', '42501', null, 'not even an owner selects the dismissals');
select throws_ok('select attempts_channel from public.tv_settings', '42501', null, 'nor the channel');
select throws_ok('select owner_channel from public.tv_settings', '42501', null, 'nor their own');

-- Names ----------------------------------------------------------------------
reset role;
delete from public.audit_log;
select pg_temp.add(1, '2026-07-10 12:01+00', 'sale.recorded', 'a0000000-0000-0000-0000-000000000002', '{"seller_id": "a1000000-0000-0000-0000-000000000003"}'),
  pg_temp.add(2, '2026-07-10 12:02+00', 'sale.recorded', null, '{"seller_id": "a1000000-0000-0000-0000-000000000003", "token_id": "a4000000-0000-0000-0000-000000000001"}'),
  pg_temp.add(3, '2026-07-10 12:03+00', 'sale.recorded', 'a0000000-0000-0000-0000-000000000001', '{"seller_id": "b1000000-0000-0000-0000-000000000001", "token_id": "a4000000-0000-0000-0000-000000000001"}'),
  pg_temp.add(4, '2026-07-10 12:04+00', 'permissions.changed', 'a0000000-0000-0000-0000-000000000001', entity => 'a1000000-0000-0000-0000-000000000003'),
  pg_temp.add(5, '2026-07-10 12:05+00'),
  pg_temp.add(6, '2026-07-10 12:06+00', actor => 'a0000000-0000-0000-0000-000000000003'),
  pg_temp.add(7, '2026-07-10 12:07+00', actor => 'c0000000-0000-0000-0000-000000000001'),
  pg_temp.add(8, '2026-07-10 12:08+00', actor => 'b0000000-0000-0000-0000-000000000001'),
  pg_temp.add(9, '2026-07-10 12:09+00', 'goal.created', 'c0000000-0000-0000-0000-000000000001', '{"seller_id": null}'),
  pg_temp.add(10, '2026-07-10 12:10+00', 'sale.merged', 'a0000000-0000-0000-0000-000000000001', '{"token_id": "b4000000-0000-0000-0000-000000000001"}');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq(
  $$ select (pg_temp.numbers(array[id]))[1], author_kind, author_name, seller_name, token_label from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 100) $$,
  $$ values
    -- A token of another organization has no label.
    (10, 'webhook', null::text, null::text, null::text),
    (9, 'unknown', null, null, null),
    (8, 'outsider', null, null, null),
    (7, 'outsider', null, null, null),
    (6, 'member', 'Ana', null, null),
    (5, 'tv', null, null, null),
    (4, 'member', 'Olga', 'Ana', null),
    -- Someone signed in made this call of the webhook. Its seller is of another organization.
    (3, 'webhook', null, null, 'Store system'),
    (2, 'webhook', null, 'Ana', 'Store system'),
    (1, 'member', 'Marta', 'Ana', null) $$,
  'every author and seller has the right name, the newest first');
select is_empty(
  $$ select 1 from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 100) e where e::text ~ '(a0|b0|c0)000000-' or e::text like '%Oscar%' $$,
  'and no entry has the id of an author, nor the name of an outsider');
select results_eq(
  $$ select action, payload, day, "time" from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 100, '{sale.recorded}') offset 2 $$,
  $$ values ('sale.recorded', '{"seller_id": "a1000000-0000-0000-0000-000000000003"}'::jsonb, '2026-07-10'::date, '09:01') $$,
  'each one has its action, payload, and time in the time zone of the organization');

-- Filters --------------------------------------------------------------------
create function pg_temp.found(actions text[] default null, from_day date default null, to_day date default null, done_by text default null) returns int[] language sql as $$
  select pg_temp.numbers(array(select id from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 100, actions, from_day, to_day, done_by)));
$$;
select is(pg_temp.found('{permissions.changed,goal.created}'), '{9,4}', 'by actions');
select is(pg_temp.found(done_by => 'webhook'), '{10,3,2}', 'by the webhook');
select is(pg_temp.found(done_by => 'tv'), '{5}', 'by the TV link: only without a person');
select is(pg_temp.found(done_by => 'outsider'), '{8,7}', 'by someone outside: only attempts');
select is(pg_temp.found(done_by => 'a1000000-0000-0000-0000-000000000003'), '{6}', 'by a member, also an attempt');
select is(pg_temp.found(done_by => 'a1000000-0000-0000-0000-000000000001'), '{4}', 'by a member, without the calls of the webhook');
select is(pg_temp.found(done_by => 'b1000000-0000-0000-0000-000000000001'), '{}', 'a member of another organization finds nothing');
select is(pg_temp.found(done_by => 'a0000000-0000-0000-0000-000000000001'), '{}', 'nor does the id of a user');
reset role;
-- July starts and ends at 3:00 UTC in São Paulo.
select pg_temp.add(11, '2026-07-01 02:59:59+00', actor => 'a0000000-0000-0000-0000-000000000001'),
  pg_temp.add(12, '2026-07-01 03:00:00+00'),
  pg_temp.add(13, '2026-08-01 02:59:59+00'),
  pg_temp.add(14, '2026-08-01 03:00:00+00');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.found(from_day => '2026-07-01', to_day => '2026-07-31'), '{13,10,9,8,7,6,5,4,3,2,1,12}', 'by two days, both included, in the time zone of the organization');
select is(pg_temp.found(from_day => '2026-06-30', to_day => '2026-06-30'), '{11}', 'one day, until its last second');
select is(pg_temp.found(from_day => '2026-07-01', to_day => '2026-07-01'), '{12}', 'and the next one, from its first second');
select is(pg_temp.found(from_day => '2026-07-31'), '{14,13}', 'only the start');
select is(pg_temp.found(to_day => '2026-07-01'), '{12,11}', 'only the end');
select is(pg_temp.found(from_day => '2026-07-31', to_day => '2026-07-01'), '{}', 'the wrong order finds nothing');
select is(pg_temp.found('{tv.amounts_refused}', '2026-07-01', '2026-07-31', 'tv'), '{13,5,12}', 'all of them together');
select is(pg_temp.found('{goal.created}', '2026-07-01', '2026-07-31', 'tv'), '{}', 'which can leave nothing');
select is(pg_temp.found('{tv.amounts_refused}'), '{14,13,8,7,6,5,12,11}', 'all days');

-- On November 3, 2024, the clock of Havana goes from 0:59:59 back to 0:00, at 5:00 UTC, so the day
-- has two midnights.
reset role;
delete from public.audit_log;
update public.organizations set time_zone = 'America/Havana' where id = 'aaaaaaaa-0000-0000-0000-000000000000';
select pg_temp.add(1, '2024-11-03 03:59:59+00'), pg_temp.add(2, '2024-11-03 04:00:00+00'),
  pg_temp.add(3, '2024-11-03 04:59:59+00'), pg_temp.add(4, '2024-11-03 05:00:00+00'),
  pg_temp.add(5, '2024-11-04 04:59:59+00'), pg_temp.add(6, '2024-11-04 05:00:00+00');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select (pg_temp.numbers(array[id]))[1], day, "time" from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 100) $$,
  $$ values (6, '2024-11-04'::date, '00:00'), (5, '2024-11-03', '23:59'), (4, '2024-11-03', '00:00'), (3, '2024-11-03', '00:59'), (2, '2024-11-03', '00:00'), (1, '2024-11-02', '23:59') $$,
  'midnight happens twice');
select is(pg_temp.found(from_day => '2024-11-03', to_day => '2024-11-03'), '{5,4,3,2}', 'both are in the day');
select is(pg_temp.found(from_day => '2024-11-03'), '{6,5,4,3,2}', 'also when it is only the start');
select is(pg_temp.found(to_day => '2024-11-02'), '{1}', 'neither is in the day before');
select is(pg_temp.found(from_day => '2024-11-04'), '{6}', 'nor in the day after');
reset role;
update public.organizations set time_zone = 'America/Sao_Paulo' where id = 'aaaaaaaa-0000-0000-0000-000000000000';

-- Pages ----------------------------------------------------------------------
reset role;
delete from public.audit_log;
select pg_temp.add(n, '2026-07-10 12:00+00') from generate_series(1, 5) n;
select pg_temp.add(6, '2026-07-09 12:00+00'), pg_temp.add(7, '2026-07-11 12:00+00');
select pg_temp.add(20, '2026-07-12 12:00+00', org_id => 'bbbbbbbb-0000-0000-0000-000000000000');
create function pg_temp.page(before uuid default null) returns uuid[] language sql as $$
  select array(select id from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 2, before => page.before));
$$;
-- Reads every page. A new entry is recorded after the first one.
create function pg_temp.all_pages() returns int[] language plpgsql as $$
declare
  read_ids uuid[] := pg_temp.page();
  page_ids uuid[];
begin
  perform pg_temp.add(8, '2026-07-12 12:00+00');
  loop
    page_ids := pg_temp.page(read_ids[cardinality(read_ids)]);
    exit when cardinality(page_ids) = 0;
    read_ids := read_ids || page_ids;
  end loop;
  return pg_temp.numbers(read_ids);
end;
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.all_pages(), '{7,5,4,3,2,1,6}', 'each entry is on one page, also with the same time and with a new one meanwhile');
select is(pg_temp.numbers(pg_temp.page()), '{8,7}', 'the new one is on the first page');
select is(pg_temp.numbers(pg_temp.page(pg_temp.entry(99))), '{8,7}', 'an unknown entry gives the first page');
select is(pg_temp.numbers(pg_temp.page(pg_temp.entry(20))), '{8,7}', 'and so does one of another organization');
select is(pg_temp.numbers(array(select id from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 2, from_day => '2026-07-10', to_day => '2026-07-10', before => pg_temp.entry(4)))), '{3,2}', 'the next page keeps the days');
reset role;
select pg_temp.add(n, '2026-07-01 12:00+00') from generate_series(100, 199) n;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 1000)), 100::bigint, 'nobody gets more than 100 at a time');

-- Isolation ------------------------------------------------------------------
select ok(pg_temp.refused($$ select * from public.audit_entries('bbbbbbbb-0000-0000-0000-000000000000', 10) $$), 'the owner of A cannot read the log of B');
select ok(pg_temp.refused($$ select pg_temp.dismiss(20, 'bbbbbbbb-0000-0000-0000-000000000000') $$), 'nor dismiss in B');
select results_eq('select organization_name from public.attempts()', array['Org A'], 'nor get its attempts');
select throws_ok('select actor_id from public.audit_log', '42501', null, 'the id of the author cannot be selected');
select throws_ok('select * from public.audit_log', '42501', null, 'not even with everything');
select throws_ok($$ select id from public.audit_log where actor_id = 'c0000000-0000-0000-0000-000000000001' $$, '42501', null, 'nor filtered');
select results_eq($$ select id, organization_id, action, entity, payload, created_at from public.audit_log where id = pg_temp.entry(8) $$,
  $$ values (pg_temp.entry(8), 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'tv.amounts_refused', 'test', '{}'::jsonb, '2026-07-12 12:00+00'::timestamptz) $$, 'the other columns can');
select ok(pg_temp.refused($$ insert into public.audit_log (organization_id, action, entity, entity_id, payload) values ('aaaaaaaa-0000-0000-0000-000000000000', 'tv.amounts_refused', 'x', gen_random_uuid(), '{}') $$), 'an owner cannot add an entry');
select ok(pg_temp.refused($$ update public.audit_log set action = 'x' $$), 'change one');
select ok(pg_temp.refused($$ delete from public.audit_log $$), 'or delete one');

select * from finish();
rollback;
