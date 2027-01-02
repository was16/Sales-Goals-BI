-- Currency, time zone and details of the company: who can read and change them, and when.
begin;
create extension if not exists pgtap with schema extensions;
select plan(84);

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

-- Who did an entry of the log. Members cannot read actor_id, so it is read as postgres.
create function pg_temp.author(entry_id uuid) returns uuid language sql security definer as $$
  select l.actor_id from public.audit_log l where l.id = entry_id;
$$;

-- Two months ahead, so that it stays open in every time zone.
create function pg_temp.open_month() returns date language sql security definer as $$
  select (private.month_at('UTC', now()) + interval '2 months')::date;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'seller@a.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Seller');

select col_hasnt_default('public', 'organizations', 'currency', 'the currency has no default');
select col_hasnt_default('public', 'organizations', 'time_zone', 'the time zone has no default');

-- Changing -------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'UTC', 'owner reads the time zone');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'owner changes the currency');
select results_eq('select currency::text from public.organizations', array['BRL'], 'the currency is saved');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'UTC', 'and the time zone stays');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'America/Sao_Paulo') $$, 'owner changes the time zone');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'America/Sao_Paulo', 'the time zone is saved');
select results_eq('select currency::text from public.organizations', array['BRL'], 'and the currency stays');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'manager changes the currency');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Asia/Kolkata') $$, 'manager changes the time zone');
select is(public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000'), 'Asia/Kolkata', 'manager reads the time zone');

select set_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'organization.currency_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, '{"old": "USD", "new": "BRL"}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', 'organization.time_zone_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "UTC", "new": "America/Sao_Paulo"}'),
    ('a0000000-0000-0000-0000-000000000002', 'organization.currency_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "BRL", "new": "EUR"}'),
    ('a0000000-0000-0000-0000-000000000002', 'organization.time_zone_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000', '{"old": "America/Sao_Paulo", "new": "Asia/Kolkata"}') $$,
  'each change is logged with its author and both values');
select is((select count(*) from public.audit_log), 4::bigint, 'with one entry each');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'the same currency is accepted');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Asia/Kolkata') $$, 'the same time zone is accepted');
select is((select count(*) from public.audit_log), 4::bigint, 'and neither is logged');

select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Mars/Olympus') $$, 'SG007', null, 'an unknown time zone is refused');
select throws_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', null) $$, 'SG007', null, 'a missing time zone is refused');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', null) $$, '23502', null, 'a missing currency is refused');

-- With goals -----------------------------------------------------------------
select lives_ok($$ select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), '[{"seller_id": null, "amount": 1000}, {"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 1000}]') $$, 'the first goals are set');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'SG006', null, 'the currency is locked while there is a goal');
select results_eq('select currency::text from public.organizations', array['EUR'], 'and does not change');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'EUR') $$, 'saving the locked currency again is harmless');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$, 'the time zone can change while there is a goal');
select lives_ok($$ select public.set_goals('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.open_month(), '[{"seller_id": null, "amount": null}, {"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": null}]') $$, 'the goals are removed');
reset role;
select isnt_empty($$ select 1 from public.goal_versions where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'its history stays');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'the currency is unlocked without goals');
reset role;
select is_empty($$ select 1 from public.goal_versions where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, 'and changing it deletes the history, which is in the old one');
insert into public.products (id, organization_id, name, code, price) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Consultation', 'CONSULT', 100);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');

-- With sales -----------------------------------------------------------------
select is(public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 10}]', 'a1000000-0000-0000-0000-000000000003'), 1, 'the first sale is recorded');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'SG006', null, 'the currency is locked once there is a sale');
select lives_ok($$ select public.cancel_sale('aaaaaaaa-0000-0000-0000-000000000000', (select id from public.sales)) $$, 'the sale is canceled');
select throws_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$, 'SG006', null, 'and the currency stays locked');

-- Seller ---------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(pg_temp.refused($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'BRL') $$), 'seller cannot change the currency');
select ok(pg_temp.refused($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'UTC') $$), 'seller cannot change the time zone');
select ok(pg_temp.refused($$ select public.get_time_zone('aaaaaaaa-0000-0000-0000-000000000000') $$), 'seller cannot read the time zone');
select throws_ok('select time_zone from public.organizations', '42501', null, 'nor from the table');
select results_eq('select currency::text from public.organizations', array['USD'], 'seller reads the currency');
select is(public.current_month('aaaaaaaa-0000-0000-0000-000000000000'), to_char(now() at time zone 'UTC', 'YYYY-MM-01')::date, 'seller gets the current month');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select throws_ok('select time_zone from public.organizations', '42501', null, 'manager reads the time zone only through the function');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok('select time_zone from public.organizations', '42501', null, 'and so does the owner');
select ok(pg_temp.refused($$ update public.organizations set time_zone = 'UTC' $$), 'no direct update');

-- Details of the company -----------------------------------------------------
reset role;
delete from public.audit_log;
-- Changes only the given details, from the ones that are saved.
create function pg_temp.save(changes jsonb) returns void language sql as $$
  select public.set_company_details('aaaaaaaa-0000-0000-0000-000000000000',
    d ->> 'name', d ->> 'legal_name', d ->> 'tax_id', d ->> 'email', d ->> 'phone', d ->> 'website')
  from (select to_jsonb(g) || changes from public.get_company_details('aaaaaaaa-0000-0000-0000-000000000000') g) v (d);
$$;
create function pg_temp.details() returns jsonb language sql as $$
  select to_jsonb(g) from public.get_company_details('aaaaaaaa-0000-0000-0000-000000000000') g;
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select is(pg_temp.details(), '{"name": "Org A", "legal_name": null, "tax_id": null, "email": null, "phone": null, "website": null}', 'owner reads the details, empty at first');
select lives_ok($$ select pg_temp.save('{"name": " Aurora ", "legal_name": " Aurora Ltda ", "tax_id": "12.345/0001", "email": "hello@aurora.example", "phone": "+55 (11) 5555-01.00", "website": "HTTPS://aurora.example/a?b=c"}') $$, 'owner changes all of them');
select is(pg_temp.details(), '{"name": "Aurora", "legal_name": "Aurora Ltda", "tax_id": "12.345/0001", "email": "hello@aurora.example", "phone": "+55 (11) 5555-01.00", "website": "HTTPS://aurora.example/a?b=c"}', 'which are saved without the spaces around them');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select pg_temp.save('{"phone": "  ", "website": "", "tax_id": "99"}') $$, 'manager changes one and clears two');
select is(pg_temp.details(), '{"name": "Aurora", "legal_name": "Aurora Ltda", "tax_id": "99", "email": "hello@aurora.example", "phone": null, "website": null}', 'and reads the result');
select lives_ok($$ select pg_temp.save('{"name": "Aurora ", "phone": " "}') $$, 'the same details are accepted');
select results_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log order by pg_temp.author(id) $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'organization.details_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid,
      '{"old": {"name": "Org A", "legal_name": null, "tax_id": null, "email": null, "phone": null, "website": null}, "new": {"name": "Aurora", "legal_name": "Aurora Ltda", "tax_id": "12.345/0001", "email": "hello@aurora.example", "phone": "+55 (11) 5555-01.00", "website": "HTTPS://aurora.example/a?b=c"}}'::jsonb),
    ('a0000000-0000-0000-0000-000000000002', 'organization.details_changed', 'organization', 'aaaaaaaa-0000-0000-0000-000000000000',
      '{"old": {"tax_id": "12.345/0001", "phone": "+55 (11) 5555-01.00", "website": "HTTPS://aurora.example/a?b=c"}, "new": {"tax_id": "99", "phone": null, "website": null}}') $$,
  'each change has one entry with only what changed, and the same details have none');

select lives_ok(format('select pg_temp.save(%L)', jsonb_build_object(v.field, v.value)), 'accepted: ' || v.field || ', ' || v.name)
from (values
  ('name', '2 characters', 'ab'), ('name', '80 characters', repeat('a', 80)),
  ('legal_name', '120 characters', repeat('a', 120)), ('tax_id', '40 characters', repeat('a', 40)),
  ('email', '254 characters', repeat('a', 244) || '@b.example'), ('phone', '30 characters', repeat('1', 30)),
  ('website', '200 characters', 'https://' || repeat('a', 192)), ('website', 'http', 'http://a.example')
) as v (field, name, value);
create temporary table details_before as select pg_temp.details() as value;
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object(v.field, v.value)), 'SG043', 'Invalid company details', 'refused: ' || v.field || ', ' || v.name)
from (values
  ('name', 'missing', null), ('name', '1 character', 'a'), ('name', '81 characters', repeat('a', 81)),
  ('legal_name', '121 characters', repeat('a', 121)), ('tax_id', '41 characters', repeat('a', 41)),
  ('email', '255 characters', repeat('a', 245) || '@b.example'), ('email', 'no at sign', 'aurora.example'), ('email', 'no dot', 'a@aurora'), ('email', 'a space', 'a b@aurora.example'),
  ('phone', '31 characters', repeat('1', 31)), ('phone', 'letters', '555 ext 1'), ('phone', 'no digit', '+ ()'),
  ('website', '201 characters', 'https://' || repeat('a', 193)), ('website', 'no protocol', 'aurora.example'), ('website', 'another protocol', 'javascript:alert(1)'), ('website', 'a space', 'https://a.example/a b')
) as v (field, name, value);
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('name', v.value)), 'SG045', 'The name needs a visible character', 'refused: name, ' || v.name)
from (values ('empty', ''), ('only spaces', '   ')) as v (name, value);
select is(pg_temp.details(), (select value from details_before), 'nothing that was refused changed anything');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(pg_temp.refused('select pg_temp.details()'), 'seller cannot read the details');
select ok(pg_temp.refused($$ select public.set_company_details('aaaaaaaa-0000-0000-0000-000000000000', 'Mine', '', '', '', '', '') $$), 'nor change them');
select throws_ok('select legal_name from public.organizations', '42501', null, 'nor read them from the table');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok(format('select %I from public.organizations', v.field), '42501', null, 'not even the owner reads it from the table: ' || v.field)
from (values ('legal_name'), ('tax_id'), ('email'), ('phone'), ('website')) as v (field);

reset role;
select * from finish();
rollback;
