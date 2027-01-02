-- The list of products: who changes it, its limits, and its entries in the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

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

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'outsider@c.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Ana');
insert into public.products (id, organization_id, name, code, price) values
  ('b6000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'Installation', 'INSTALL', 10);

-- Creating -------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'Installation', 420, 'INSTALL') $$, 'an owner creates a product, with a name and a code of another organization');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'Home consultation', 250.50) $$, 'a manager creates one without a code');
select results_eq(
  $$ select name, price, archived_at, code ~ '^prd_[0-9a-f]{12}$' from public.products order by name $$,
  $$ values ('Home consultation', 250.50, null::timestamptz, true), ('Installation', 420.00, null, false) $$,
  'which gets a random one');
select set_eq(
  $$ select pg_temp.author(l.id), l.action, l.entity, l.entity_id, l.payload from public.audit_log l $$,
  $$ select v.author, 'product.created' as action, 'product' as entity, p.id, jsonb_build_object('name', p.name, 'code', p.code, 'price', v.price, 'currency', 'BRL') as payload
     from public.products p
     join (values
       ('Installation', 'a0000000-0000-0000-0000-000000000001'::uuid, 420.00),
       ('Home consultation', 'a0000000-0000-0000-0000-000000000002', 250.50)
     ) v (name, author, price) using (name) $$,
  'each one is logged with its author, name, code, price and currency');

-- Easier ids for the calls below.
reset role;
update public.products set id = 'a6000000-0000-0000-0000-000000000001' where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Installation';
update public.products set id = 'a6000000-0000-0000-0000-000000000002' where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and name = 'Home consultation';
delete from public.audit_log;

-- Changing, archiving and restoring ------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'INSTALLATION', 450, 'install') $$, 'a manager changes a product, also only the case of its name and code');
select lives_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'INSTALLATION', 450, 'install') $$, 'the same values are accepted');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', true) $$, 'an owner archives it');
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', true) $$, 'archiving it again is harmless');
select results_eq($$ select name, code, price, archived_at from public.products where id = 'a6000000-0000-0000-0000-000000000001' $$, $$ values ('INSTALLATION', 'install', 450.00, now()) $$, 'the product has the new values and is archived');
select lives_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'INSTALLATION', 460, 'install') $$, 'an archived product can change');
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', false) $$, 'and be restored');
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', false) $$, 'restoring it again is harmless');
select results_eq($$ select price, archived_at from public.products where id = 'a6000000-0000-0000-0000-000000000001' $$, $$ values (460.00, null::timestamptz) $$, 'it is active, with the new price');
select set_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, 'product.updated', 'product', 'a6000000-0000-0000-0000-000000000001'::uuid, '{"currency": "BRL", "old": {"name": "Installation", "code": "INSTALL", "price": 420}, "new": {"name": "INSTALLATION", "code": "install", "price": 450}}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', 'product.archived', 'product', 'a6000000-0000-0000-0000-000000000001', '{"name": "INSTALLATION", "code": "install"}'),
    ('a0000000-0000-0000-0000-000000000001', 'product.updated', 'product', 'a6000000-0000-0000-0000-000000000001', '{"currency": "BRL", "old": {"name": "INSTALLATION", "code": "install", "price": 450}, "new": {"name": "INSTALLATION", "code": "install", "price": 460}}'),
    ('a0000000-0000-0000-0000-000000000001', 'product.restored', 'product', 'a6000000-0000-0000-0000-000000000001', '{"name": "INSTALLATION", "code": "install"}') $$,
  'each change is logged with the old and the new values');
select is((select count(*) from public.audit_log), 4::bigint, 'and nothing is logged when nothing changes');

-- Refused values -------------------------------------------------------------
select lives_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', true) $$, 'the first product is archived');
select throws_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'installation', 1, 'NEW') $$, 'SG035', 'The name is used by another product', 'create: the name of an archived product, in lower case');
select throws_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'New', 1, 'INSTALL') $$, 'SG036', 'The code is used by another product', 'create: its code, in upper case');
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', 'installation', 1, 'NEW') $$, 'SG035', 'The name is used by another product', 'update: the name of another product');
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', 'New', 1, 'INSTALL') $$, 'SG036', 'The code is used by another product', 'update: the code of another product');
select throws_ok(format(f.call, v.args), v.code, v.message, f.name || ': ' || v.name)
from (values
  ('create', $$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', %s) $$),
  ('update', $$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', %s) $$)
) as f (name, call)
cross join (values
  ($$ null, 1, 'NEW' $$, 'SG039', 'Invalid name', 'a null name'),
  ($$ '', 1, 'NEW' $$, 'SG039', 'Invalid name', 'an empty name'),
  ($$ ' New', 1, 'NEW' $$, 'SG039', 'Invalid name', 'a space before the name'),
  ($$ E'New\nname', 1, 'NEW' $$, 'SG039', 'Invalid name', 'a line break in the name'),
  ($$ repeat('x', 81), 1, 'NEW' $$, 'SG039', 'Invalid name', 'a name with 81 characters'),
  ($$ 'New', 1, '' $$, 'SG040', 'Invalid code', 'an empty code'),
  ($$ 'New', 1, 'A B' $$, 'SG040', 'Invalid code', 'a space in the code'),
  ($$ 'New', 1, repeat('x', 41) $$, 'SG040', 'Invalid code', 'a code with 41 characters'),
  ($$ 'New', null, 'NEW' $$, 'SG005', 'Invalid amount', 'a null price'),
  ($$ 'New', 0, 'NEW' $$, 'SG005', 'Invalid amount', 'a price of zero'),
  ($$ 'New', 'NaN', 'NEW' $$, 'SG005', 'Invalid amount', 'NaN as price'),
  ($$ 'New', 1.005, 'NEW' $$, 'SG005', 'Invalid amount', 'a price with a third decimal'),
  ($$ 'New', 10000000000, 'NEW' $$, 'SG005', 'Invalid amount', 'a price over the limit')
) as v (args, code, message, name);
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', 'New', 1, null) $$, 'SG040', 'Invalid code', 'update: a null code');
select throws_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', 'New', 1, 'NEW') $$, 'SG038', 'Product not found', 'update: a product of another organization');
select throws_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'b6000000-0000-0000-0000-000000000001', true) $$, 'SG038', 'Product not found', 'archive: a product of another organization');
select throws_ok($$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', null) $$, '22004', null, 'archive: a missing answer');
select is((select count(*) from public.audit_log), 5::bigint, 'nothing refused is logged');
select lives_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', repeat(U&'\+01F6D2', 80), 9999999999.99, repeat('x', 40)) $$, 'the longest name and code and the highest price are accepted');

-- With products and nothing else, the currency can change --------------------
select lives_ok($$ select public.set_currency('aaaaaaaa-0000-0000-0000-000000000000', 'USD') $$, 'products do not lock the currency');
select is((select price from public.products where id = 'a6000000-0000-0000-0000-000000000001'), 460.00, 'and the price keeps its number');

-- Who can write and read -----------------------------------------------------
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select ok(pg_temp.refused(v.call), 'an outsider cannot call ' || v.name)
from (values
  ('create_product', $$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'New', 1) $$),
  ('update_product', $$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'New', 1, 'NEW') $$),
  ('set_product_archived', $$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', false) $$)
) as v (name, call);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select ok(pg_temp.refused(v.call), 'a seller cannot call ' || v.name)
from (values
  ('create_product', $$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'New', 1) $$),
  ('update_product', $$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', 'New', 1, 'NEW') $$),
  ('set_product_archived', $$ select public.set_product_archived('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000001', false) $$)
) as v (name, call);
select ok(pg_temp.refused($$ insert into public.products (organization_id, name, code, price) values ('aaaaaaaa-0000-0000-0000-000000000000', 'New', 'NEW', 1) $$), 'a seller cannot insert');
select ok(pg_temp.refused($$ update public.products set price = 1 $$), 'nor update');
select ok(pg_temp.refused($$ delete from public.products $$), 'nor delete');
select is((select count(*) from public.products), 3::bigint, 'a seller who can record sales reads the products');
reset role;
delete from public.seller_permissions where seller_id = 'a1000000-0000-0000-0000-000000000003' and permission = 'record_sales';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is_empty('select id from public.products', 'and without that permission reads none');

-- The limit of the list ------------------------------------------------------
reset role;
insert into public.products (organization_id, name, code, price, archived_at)
select 'aaaaaaaa-0000-0000-0000-000000000000', 'Product ' || i, 'P-' || i, 1, now() from generate_series(4, 1000) i;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.create_product('aaaaaaaa-0000-0000-0000-000000000000', 'One more', 1) $$, 'SG037', 'The organization has 1,000 products', 'an organization has at most 1,000 products, archived ones included');
select lives_ok($$ select public.update_product('aaaaaaaa-0000-0000-0000-000000000000', 'a6000000-0000-0000-0000-000000000002', 'Still here', 1, 'STILL') $$, 'and can still change them');

reset role;
select * from finish();
rollback;
