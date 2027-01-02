-- The name of a person: who can change it, where it changes, and what is recorded.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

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
create temp table sent (channel uuid);
create or replace function private.send_to_tv(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent values (send_to_tv.channel);
$$;

-- Bruno sells in A, manages B and owns C, where he already has the name that he will choose.
insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'bruno@b.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC'),
  ('cccccccc-0000-0000-0000-000000000000', 'Org C', 'EUR', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Olga'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Marta'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Bruno in A'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Oscar'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'manager', 'Bruno in B'),
  ('c1000000-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'owner', 'Bruno Lima');

create function pg_temp.names() returns text[] language sql security definer as $$
  select array_agg(m.display_name order by m.id) from public.memberships m
  where m.organization_id in ('aaaaaaaa-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000', 'cccccccc-0000-0000-0000-000000000000');
$$;
create function pg_temp.entries() returns bigint language sql security definer as $$
  select count(*) from public.audit_log l where l.action = 'member.name_changed';
$$;
create function pg_temp.sent_to() returns text[] language sql security definer as $$
  select coalesce(array_agg(o.name order by o.name), '{}')
  from pg_temp.sent e
  left join public.tv_settings s on s.channel = e.channel
  left join public.organizations o on o.id = s.organization_id;
$$;
create function pg_temp.forget_announcements() returns void language sql security definer as $$
  delete from pg_temp.sent;
  select set_config('app.tv_announced', '', true);
$$;
create temp table before_changes as select pg_temp.names() as names;
grant select on before_changes to authenticated;

-- Refused --------------------------------------------------------------------
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.set_my_name(%L)', v.value), 'SG044', null, 'refused: ' || v.name)
from (values
  ('missing', null), ('empty', ''), ('only spaces', '     '), ('1 character', 'a'),
  ('1 character and spaces', '  a  '), ('81 characters', repeat('a', 81))
) as v (name, value);
select is(pg_temp.names(), (select names from before_changes), 'nothing that was refused changed a name');
select is(pg_temp.entries(), 0::bigint, 'nor was recorded');

select pg_temp.act_as_anon();
select throws_ok($$ select public.set_my_name('Nobody') $$, '42501', null, 'anon cannot call it');
reset role;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.set_my_name('Nobody') $$, '42501', 'Only signed-in people can do this', 'nor someone without an id, who passes the grant');

-- In every organization ------------------------------------------------------
select pg_temp.forget_announcements();
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_my_name('  Bruno Lima ') $$, 'a seller of A, manager of B and owner of C changes the name');
select is(pg_temp.names(), array['Olga', 'Marta', 'Ana', 'Bruno Lima', 'Oscar', 'Bruno Lima', 'Bruno Lima'],
  'it changes in all of them, without the spaces around it, and nobody else changes');
select is(pg_temp.entries(), 2::bigint, 'there is one entry for each organization where it changed, and none for C');
select is(pg_temp.sent_to(), array['Org A', 'Org B'], 'whose TVs are told, once each');
reset role;
select results_eq(
  $$ select organization_id, actor_id, entity, entity_id, payload from public.audit_log where action = 'member.name_changed' order by organization_id $$,
  $$ values
    ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'b0000000-0000-0000-0000-000000000002'::uuid, 'membership', 'a1000000-0000-0000-0000-000000000004'::uuid, '{"old": "Bruno in A", "new": "Bruno Lima"}'::jsonb),
    ('bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'membership', 'b1000000-0000-0000-0000-000000000002', '{"old": "Bruno in B", "new": "Bruno Lima"}') $$,
  'with the person, the old name and the new one');

select pg_temp.forget_announcements();
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_my_name('Bruno Lima') $$, 'the same name again is accepted');
select is(pg_temp.entries(), 2::bigint, 'and records nothing');
select is(pg_temp.sent_to(), '{}'::text[], 'nor tells a TV');

-- Who reads the entries ------------------------------------------------------
select is_empty($$ select 1 from public.audit_log where action = 'member.name_changed' and organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'as a seller of A, the person does not read the entry of A');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty($$ select 1 from public.audit_log $$, 'nor does another seller');
select ok(pg_temp.refused($$ select * from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10, array['member.name_changed']) $$), 'not even through the function');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select results_eq($$ select organization_id from public.audit_log where action = 'member.name_changed' $$, array['aaaaaaaa-0000-0000-0000-000000000000'::uuid], 'the owner of A reads the one of A, and not the one of B');
select results_eq($$ select author_kind, author_name, payload ->> 'old' from public.audit_entries('aaaaaaaa-0000-0000-0000-000000000000', 10, array['member.name_changed']) $$,
  $$ values ('member'::text, 'Bruno Lima'::text, 'Bruno in A'::text) $$, 'and the audit gives the current name of who did it');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select results_eq($$ select organization_id from public.audit_log where action = 'member.name_changed' $$, array['aaaaaaaa-0000-0000-0000-000000000000'::uuid], 'so does the manager of A');
select ok(pg_temp.refused($$ select * from public.audit_entries('bbbbbbbb-0000-0000-0000-000000000000', 10, array['member.name_changed']) $$), 'who cannot ask for the ones of B');

-- Only the own name ----------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_my_name('Olga Prado') $$, 'the owner of A changes the own name');
select is(pg_temp.names(), array['Olga Prado', 'Marta', 'Ana', 'Bruno Lima', 'Oscar', 'Bruno Lima', 'Bruno Lima'], 'and the other members keep theirs');
select ok(pg_temp.refused($$ update public.memberships set display_name = 'Taken' where id = 'a1000000-0000-0000-0000-000000000003' $$), 'the owner cannot write the name of a seller in the table');
select ok(pg_temp.refused($$ update public.memberships set display_name = 'Mine' where id = 'a1000000-0000-0000-0000-000000000001' $$), 'nor the own one');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(pg_temp.refused($$ update public.memberships set display_name = 'Taken' where id = 'a1000000-0000-0000-0000-000000000001' $$), 'a seller cannot write the name of the owner');
select ok(pg_temp.refused($$ update public.memberships set display_name = 'Mine' where id = 'a1000000-0000-0000-0000-000000000003' $$), 'nor the own one');
select lives_ok($$ select public.set_my_name('An') $$, '2 characters are accepted');
select lives_ok($$ select public.set_my_name(repeat('ã', 80)) $$, 'and so are 80, counted as characters and not as bytes');
select is((select display_name from public.memberships where id = 'a1000000-0000-0000-0000-000000000003'), repeat('ã', 80), 'which are saved');

-- Someone without any organization ---------------------------------------------
reset role;
insert into auth.users (id, email, email_confirmed_at) values ('c0000000-0000-0000-0000-000000000001', 'new@c.example', now());
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_my_name('Carla') $$, 'without an organization, there is nothing to change');

reset role;
select ok(not has_function_privilege('anon', 'public.set_my_name(text)', 'execute'), 'anon has no grant');
select ok(has_function_privilege('authenticated', 'public.set_my_name(text)', 'execute'), 'authenticated has it');
select is((select array_to_string(proconfig, ',') from pg_proc where oid = 'public.set_my_name(text)'::regprocedure), 'search_path=""', 'and the function has no search path');

select * from finish();
rollback;
