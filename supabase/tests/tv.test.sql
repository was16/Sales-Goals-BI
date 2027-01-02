-- TV mode: its numbers, settings and link, the attempts to get hidden amounts, and the announcements.
begin;
create extension if not exists pgtap with schema extensions;
select plan(190);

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
create function pg_temp.act_as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
$$;

-- CI has no Realtime service. The announcements go to a table, and everything before them is real.
create temp table sent (id int generated always as identity, channel uuid);
create or replace function private.send_to_tv(channel uuid) returns void language sql
security definer set search_path = '' as $$
  insert into pg_temp.sent (channel) values (send_to_tv.channel);
$$;

-- Org A's settings, read as postgres.
create function pg_temp.settings() returns public.tv_settings language sql security definer as $$
  select * from public.tv_settings where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
$$;
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'UTC')::date;
$$;

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@a.example', now()),
  ('a0000000-0000-0000-0000-000000000002', 'manager@a.example', now()),
  ('a0000000-0000-0000-0000-000000000003', 'ana@a.example', now()),
  ('a0000000-0000-0000-0000-000000000004', 'bia@a.example', now()),
  ('a0000000-0000-0000-0000-000000000005', 'caio@a.example', now()),
  ('b0000000-0000-0000-0000-000000000001', 'owner@b.example', now()),
  ('b0000000-0000-0000-0000-000000000002', 'seller@b.example', now()),
  ('c0000000-0000-0000-0000-000000000001', 'new@c.example', now());
insert into public.organizations (id, name, currency, time_zone) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'BRL', 'UTC'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Org B', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values
  ('a1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'owner', 'Owner'),
  ('a1000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000002', 'manager', 'Manager'),
  ('a1000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000003', 'seller', 'Caio'),
  ('a1000000-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000004', 'seller', 'Édson'),
  ('a1000000-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000005', 'seller', 'Dora'),
  ('b1000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'owner', 'Owner B'),
  ('b1000000-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002', 'seller', 'Seller B');

-- The numbers, on fixed days -------------------------------------------------
-- December 2026 starts on a Tuesday and has 23 days from Monday to Friday. The cases with the same
-- numbers in tests/server/dashboard/view.test.ts say so.

-- Replaces the sales and goals of a seller of org A, or of the company when there is no seller:
-- its sales then belong to Caio. A negative amount is a return of a sale of the month before.
create function pg_temp.set_month(member_id uuid, goal numeric, net_by_day jsonb) returns void language plpgsql as $$
declare
  org_id constant uuid := 'aaaaaaaa-0000-0000-0000-000000000000';
  credited_id uuid := coalesce(member_id, 'a1000000-0000-0000-0000-000000000003');
  item record;
  sale_id uuid;
begin
  delete from public.sale_returns r using public.sales s where s.id = r.sale_id and s.seller_id = credited_id;
  delete from public.sales where seller_id = credited_id;
  delete from public.goals where organization_id = org_id and seller_id is not distinct from member_id;
  if goal is not null then
    insert into public.goals (organization_id, period, seller_id, target_amount) values (org_id, '2026-12-01', member_id, goal);
  end if;
  for item in select key::date as day, value::numeric as net from jsonb_each_text(net_by_day) loop
    insert into public.sales (organization_id, number, seller_id, amount, sold_on)
    values (org_id, (select coalesce(max(number), 0) + 1 from public.sales where organization_id = org_id), credited_id, abs(item.net),
      case when item.net > 0 then item.day else '2026-11-30' end)
    returning id into sale_id;
    if item.net < 0 then
      insert into public.sale_returns (organization_id, sale_id, amount, returned_on) values (org_id, sale_id, -item.net, item.day);
    end if;
  end loop;
end;
$$;
create function pg_temp.numbers(today date, ranking_order public.tv_order default 'goal', with_amounts boolean default true) returns jsonb language sql as $$
  select private.tv_numbers('aaaaaaaa-0000-0000-0000-000000000000', today, true, true, with_amounts, ranking_order);
$$;
create function pg_temp.seller_of(numbers jsonb, name text) returns jsonb language sql as $$
  select s from jsonb_array_elements(numbers -> 'ranking') s where s ->> 'name' = seller_of.name;
$$;
-- The goal of today and how far it is, and the month. For the company and for the seller Caio.
create function pg_temp.check_month(description text, today date, goal numeric, net_by_day jsonb,
  day_goal numeric, day_percent numeric, day_reached boolean, month_percent numeric, month_reached boolean)
returns setof text language plpgsql as $$
declare
  who record;
begin
  perform pg_temp.set_month(null, goal, net_by_day);
  -- The goal of Caio, with the sales that are already there.
  delete from public.goals where seller_id = 'a1000000-0000-0000-0000-000000000003';
  if goal is not null then
    insert into public.goals (organization_id, period, seller_id, target_amount)
    values ('aaaaaaaa-0000-0000-0000-000000000000', '2026-12-01', 'a1000000-0000-0000-0000-000000000003', goal);
  end if;
  for who in
    select 'the company' as name, pg_temp.numbers(today) -> 'company' as n
    union all select 'a seller', pg_temp.seller_of(pg_temp.numbers(today), 'Caio')
  loop
    return next results_eq(
      format($q$ select (n -> 'amounts' ->> 'day_goal')::numeric, (n -> 'day' ->> 'percent')::numeric, (n -> 'day' ->> 'reached')::boolean,
        (n -> 'month' ->> 'percent')::numeric, (n -> 'month' ->> 'reached')::boolean from (select %L::jsonb) v (n) $q$, who.n),
      format('values (%L::numeric, %L::numeric, %L::boolean, %L::numeric, %L::boolean)', day_goal, day_percent, day_reached, month_percent, month_reached),
      description || ': ' || who.name);
  end loop;
end;
$$;

select pg_temp.check_month(description, today, goal, net_by_day, day_goal, day_percent, day_reached, month_percent, month_reached) from (values
  -- Also in view.test.ts.
  ('22 working days left, exactly the goal of today', '2026-12-02'::date, 22000.00, '{"2026-12-02": 1000}'::jsonb, 1000.00, 100, true, 4.54, false),
  ('one cent less', '2026-12-02', 22000, '{"2026-12-02": 999.99}', 1000, 99.99, false, 4.54, false),
  -- Also in view.test.ts.
  ('a goal that does not divide rounds up', '2026-12-15', 1000, '{"2026-12-01": 33.33, "2026-12-15": 74.36}', 74.36, 100, true, 10.76, false),
  ('and one cent less is not reached', '2026-12-15', 1000, '{"2026-12-01": 33.33, "2026-12-15": 74.35}', 74.36, 99.98, false, 10.76, false),
  ('a day off', '2026-12-20', 1000, '{"2026-12-01": 100, "2026-12-20": 50}', null, null, null, 15, false),
  ('no goal', '2026-12-15', null, '{"2026-12-15": 50}', null, null, null, null, null),
  ('reached before today', '2026-12-15', 1000, '{"2026-12-01": 1000, "2026-12-15": 5}', null, null, null, 100.5, true),
  ('reopened by a return of today', '2026-12-15', 1000, '{"2026-12-01": 1010, "2026-12-15": -200}', null, null, null, 81, false),
  ('the month reached today', '2026-12-15', 1000, '{"2026-12-01": 900, "2026-12-15": 100}', 7.70, 1298.7, true, 100, true),
  ('the month one cent below', '2026-12-15', 1000, '{"2026-12-01": 900, "2026-12-15": 99.99}', 7.70, 1298.57, true, 99.99, false),
  -- Also in view.test.ts.
  ('the last working day', '2026-12-31', 1000, '{"2026-12-01": 900, "2026-12-31": 50}', 100, 50, false, 95, false),
  ('a negative net', '2026-12-15', 1000, '{"2026-12-15": -5.67}', 76.93, -7.37, false, -0.56, false)
) as v (description, today, goal, net_by_day, day_goal, day_percent, day_reached, month_percent, month_reached);

-- The calendar.
select pg_temp.set_month(null, 1000, '{}');
create function pg_temp.days_left(today date) returns text language sql as $$
  select w.today_works || ' ' || w.days from private.working_days_left('aaaaaaaa-0000-0000-0000-000000000000', today) w;
$$;
select is(pg_temp.days_left('2026-12-28'), 'true 4', 'from Monday to Thursday, the last day of the month');
select is(pg_temp.days_left('2026-12-26'), 'false 4', 'a Saturday does not work');
insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '2026-12-26', 'Extra', 'work_day', false, '2026-12-01');
select is(pg_temp.days_left('2026-12-26'), 'true 5', 'an extra working day on a weekend works');
select is((pg_temp.numbers('2026-12-26') #>> '{company,amounts,day_goal}')::numeric, 200.00, 'and has a goal');
insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '2020-12-29', 'Yearly', 'day_off', true, '2020-01-01'),
  ('aaaaaaaa-0000-0000-0000-000000000000', '2027-12-30', 'Starts next year', 'day_off', true, '2020-01-01');
select is(pg_temp.days_left('2026-12-26'), 'true 4', 'a yearly date is a day off, from its first year on');
select is(pg_temp.days_left('2026-12-29'), 'false 2', 'also when it is today');
insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '2026-12-29', 'Open', 'work_day', false, '2026-12-01');
select is(pg_temp.days_left('2026-12-29'), 'true 3', 'a single date wins over a yearly one');
update public.calendar_dates set effective_until = '2026-12-02';
select is(pg_temp.days_left('2026-12-26'), 'false 4', 'removed dates do not count');
insert into public.work_weeks (organization_id, effective_from, weekdays) values
  ('aaaaaaaa-0000-0000-0000-000000000000', '2026-12-03', '{6,7}');
select is(pg_temp.days_left('2026-12-26'), 'true 2', 'the newest version of the week counts');
select is(pg_temp.days_left('2026-12-31'), 'false 0', 'no working days left');
select is(pg_temp.numbers('2026-12-31') #> '{company,day}', 'null'::jsonb, 'and then no goal of today');
select is(pg_temp.numbers('2026-12-31') -> 'is_working_day', 'false'::jsonb, 'the answer says that it is a day off');
delete from public.calendar_dates where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000';
delete from public.work_weeks where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and effective_from = '2026-12-03';

-- The positions.
create function pg_temp.positions(ranking_order public.tv_order) returns text[] language sql as $$
  select array_agg(concat_ws(' ', coalesce(s ->> 'position', '-'), s ->> 'name') order by i)
  from jsonb_array_elements(pg_temp.numbers('2026-12-15', ranking_order) -> 'ranking') with ordinality v (s, i);
$$;
-- Also in view.test.ts.
select pg_temp.set_month('a1000000-0000-0000-0000-000000000003', null, '{}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', null, '{"2026-12-01": 5}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', null, '{"2026-12-02": 5}');
select is(pg_temp.positions('net'), array['1 Dora', '1 Édson', '3 Caio'], 'ties share a position, and are listed by name');
-- Also in view.test.ts.
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', 9999999999.99, '{"2026-12-01": 9999999999.98}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', 9999999999.98, '{"2026-12-01": 9999999999.97}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000003', null, '{"2026-12-01": 900}');
select is(pg_temp.positions('goal'), array['1 Édson', '2 Dora', '- Caio'], 'percentages that differ after 20 decimals are not a tie, and no goal comes last');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', 300, '{"2026-12-01": 100}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', 900, '{"2026-12-01": 300}');
select is(pg_temp.positions('goal'), array['1 Dora', '1 Édson', '- Caio'], 'and equal fractions are');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', 100, '{"2026-12-01": -10}');
select is(pg_temp.positions('goal'), array['1 Dora', '2 Édson', '- Caio'], 'a negative net comes before no goal');

select pg_temp.set_month('a1000000-0000-0000-0000-000000000003', null, '{"2026-12-01": 1, "2026-12-02": 1}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', null, '{"2026-12-01": 10, "2026-12-02": 20, "2026-12-03": 30}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', null, '{"2026-12-01": 10}');
select is(pg_temp.positions('sales'), array['1 Édson', '2 Caio', '3 Dora'], 'by number of sales');
insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
select organization_id, id, amount, '2026-12-10' from public.sales where seller_id = 'a1000000-0000-0000-0000-000000000004' and amount in (10, 20);
insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
select organization_id, id, 0.5, '2026-12-10' from public.sales where seller_id = 'a1000000-0000-0000-0000-000000000003';
select is(pg_temp.positions('sales'), array['1 Caio', '2 Dora', '2 Édson'], 'sales returned in full do not count, and partial returns do not matter');
select is(pg_temp.numbers('2026-12-15') #> '{company,sale_count}', '4'::jsonb, 'the company does not count them either');
update public.sales set canceled_at = now() where seller_id = 'a1000000-0000-0000-0000-000000000005';
select is(pg_temp.positions('sales'), array['1 Caio', '2 Édson', '3 Dora'], 'nor do canceled sales count');

-- Above zero, for the podium, and a number of sales that is never negative.
create function pg_temp.above_zero(ranking_order public.tv_order, with_amounts boolean) returns text[] language sql as $$
  select array_agg((s ->> 'above_zero') || ' ' || (s ->> 'name') order by s ->> 'name' collate "C")
  from jsonb_array_elements(pg_temp.numbers('2026-12-15', ranking_order, with_amounts) -> 'ranking') s;
$$;
-- Caio: a net of zero, and one sale. Dora: a return of a sale of the month before. Édson: above zero, without a goal.
select pg_temp.set_month('a1000000-0000-0000-0000-000000000003', 100, '{"2026-12-01": 10, "2026-12-02": -10}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', 100, '{"2026-12-03": -10}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', null, '{"2026-12-01": 5}');
select is(pg_temp.above_zero(v.ranking_order, a), v.expected, v.description || case when a then ', with amounts' else ', without amounts' end)
from (values
  ('net'::public.tv_order, array['false Caio', 'false Dora', 'true Édson'], 'by net amount, zero and negative are not above zero'),
  ('goal', array['false Caio', 'false Dora', 'false Édson'], 'by goal, nor is a seller without one'),
  ('sales', array['false Caio', 'false Dora', 'true Édson'], 'by number of sales, one sold and one lost make zero')
) v (ranking_order, expected, description), unnest(array[true, false]) a;
select is(pg_temp.seller_of(pg_temp.numbers('2026-12-15', 'sales'), 'Dora') -> 'sale_count', '0', 'only a sale of the month before, returned in full, makes 0 sales and not -1');
select is(pg_temp.positions('sales'), array['1 Édson', '2 Caio', '3 Dora'], 'but the order uses the exact number');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.seller_of(pg_temp.numbers('2026-12-15', 'net', false), 'Dora')) k),
  array['above_zero', 'day', 'key', 'month', 'name', 'position', 'sale_count'], 'without amounts, a seller has only these fields');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.numbers('2026-12-15', 'net', false) -> 'company') k),
  array['day', 'month', 'sale_count'], 'and the company does not tell if it is above zero');

-- With and without amounts.
select pg_temp.set_month('a1000000-0000-0000-0000-000000000003', 7654.32, '{"2026-12-01": 5432.1, "2026-12-15": 321.09}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000004', 5000, '{"2026-12-01": 4100.07, "2026-12-15": 999.93}');
select pg_temp.set_month('a1000000-0000-0000-0000-000000000005', null, '{"2026-12-15": 88.44}');
insert into public.goals (organization_id, period, target_amount) values ('aaaaaaaa-0000-0000-0000-000000000000', '2026-12-01', 98765.43) on conflict do nothing;
create function pg_temp.without_amounts(numbers jsonb) returns jsonb language sql as $$
  select jsonb_set(numbers #- '{company,amounts}', '{ranking}',
    (select jsonb_agg(s - 'amounts' order by i) from jsonb_array_elements(numbers -> 'ranking') with ordinality v (s, i)));
$$;
select is(pg_temp.numbers('2026-12-15', o, false), pg_temp.without_amounts(pg_temp.numbers('2026-12-15', o, true)), 'hiding the amounts changes nothing else, by ' || o)
from unnest(enum_range(null::public.tv_order)) o;
select unalike(pg_temp.numbers('2026-12-15', 'net', false)::text, '%amounts%', 'and they are really gone');
select is(
  (select array_agg(s ->> 'key' order by s ->> 'name') from jsonb_array_elements(pg_temp.numbers('2026-12-15') -> 'ranking') s),
  array[md5('a1000000-0000-0000-0000-000000000003'), md5('a1000000-0000-0000-0000-000000000005'), md5('a1000000-0000-0000-0000-000000000004')]::text[],
  'each seller has a key that is not their id');

-- Defaults -------------------------------------------------------------------
select is_empty($$ select 1 from public.organizations o where not exists (select 1 from public.tv_settings s where s.organization_id = o.id) $$, 'every organization has settings');
select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');
select isnt(public.create_organization('Org C', 'Cris', 'EUR', 'UTC'), null, 'someone creates an organization');
select results_eq(
  'select show_ranking, show_company, show_amounts, ranking_order::text, link_created_at from public.tv_settings',
  $$ values (true, true, false, 'goal', null::timestamptz) $$, 'it starts with both parts, without amounts and without a link');

-- Settings -------------------------------------------------------------------
create function pg_temp.save(ranking boolean, company boolean, amounts boolean, ranking_order text) returns void language sql as $$
  select public.set_tv_settings('aaaaaaaa-0000-0000-0000-000000000000', ranking, company, amounts, ranking_order::public.tv_order);
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.save(true, true, false, 'goal') $$, 'saving the same values is accepted');
select is_empty('select id from public.audit_log', 'and logs nothing');
select lives_ok($$ select pg_temp.save(true, false, true, 'net') $$, 'an owner changes the settings');
select results_eq('select show_ranking, show_company, show_amounts, ranking_order::text from public.tv_settings', $$ values (true, false, true, 'net') $$, 'and they are saved');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok($$ select pg_temp.save(false, true, true, 'sales') $$, 'so does a manager');
select throws_ok($$ select pg_temp.save(false, false, true, 'sales') $$, 'SG026', null, 'refused: both parts off');
select throws_ok($$ select pg_temp.save(null, false, true, 'sales') $$, 'SG026', null, 'refused: a null and a part off');
select throws_ok($$ select pg_temp.save(true, null, true, 'sales') $$, '23502', null, 'refused: a null part');
select throws_ok($$ select pg_temp.save(true, true, null, 'sales') $$, '23502', null, 'refused: null amounts');
select throws_ok($$ select pg_temp.save(true, true, true, null) $$, '23502', null, 'refused: no order');
select results_eq('select show_ranking, show_company, show_amounts, ranking_order::text from public.tv_settings', $$ values (false, true, true, 'sales') $$, 'and nothing changes');
select results_eq(
  $$ select pg_temp.author(id), action, entity, entity_id, payload from public.audit_log order by payload #>> '{new,ranking_order}' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000001'::uuid, 'tv.settings_changed', 'tv_settings', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid,
      '{"old": {"show_ranking": true, "show_company": true, "show_amounts": false, "ranking_order": "goal"},
        "new": {"show_ranking": true, "show_company": false, "show_amounts": true, "ranking_order": "net"}}'::jsonb),
    ('a0000000-0000-0000-0000-000000000002', 'tv.settings_changed', 'tv_settings', 'aaaaaaaa-0000-0000-0000-000000000000',
      '{"old": {"show_ranking": true, "show_company": false, "show_amounts": true, "ranking_order": "net"},
        "new": {"show_ranking": false, "show_company": true, "show_amounts": true, "ranking_order": "sales"}}') $$,
  'each change is logged with its author and both values');

-- The link -------------------------------------------------------------------
create function pg_temp.hash(token text) returns text language sql as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;
create function pg_temp.link(token text) returns void language sql as $$
  select public.create_tv_link('aaaaaaaa-0000-0000-0000-000000000000', pg_temp.hash(token));
$$;
create function pg_temp.status(token text, amounts boolean default false) returns text language sql as $$
  select public.tv_by_link(token, amounts) ->> 'status';
$$;
create temp table channels (name text, channel uuid);
grant all on channels to authenticated;
insert into channels select 'first', (pg_temp.settings()).channel;

select lives_ok($$ select public.end_tv_link('aaaaaaaa-0000-0000-0000-000000000000') $$, 'ending a link that does not exist does nothing');
select is((pg_temp.settings()).channel, (select channel from channels where name = 'first'), 'also to the channel');
select lives_ok($$ select pg_temp.link('token-1') $$, 'a manager creates a link');
select is((pg_temp.settings()).token_hash, private_hash, 'only its hash is stored') from (select pg_temp.hash('token-1') as private_hash) h;
select is((select link_created_at from public.tv_settings), now(), 'with its date');
select isnt((pg_temp.settings()).channel, (select channel from channels where name = 'first'), 'and a new channel');
select throws_ok($$ select public.create_tv_link('aaaaaaaa-0000-0000-0000-000000000000', 'token-1') $$, '23514', null, 'the token itself is refused');
select throws_ok($$ select public.create_tv_link('aaaaaaaa-0000-0000-0000-000000000000', null) $$, '23514', null, 'and so is a null');
select pg_temp.act_as_anon();
select is(pg_temp.status('token-1'), 'ok', 'a signed-out caller uses the link');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select is(pg_temp.status('token-1'), 'ok', 'and so does someone signed in');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
insert into channels select 'second', (pg_temp.settings()).channel;
select pg_temp.link('token-2');
select isnt((pg_temp.settings()).channel, (select channel from channels where name = 'second'), 'a new link has a new channel');
select pg_temp.act_as_anon();
select is(pg_temp.status('token-1'), 'unknown', 'the link before it ended');
select is(pg_temp.status('token-2'), 'ok', 'and the new one works');
select is(public.tv_by_link(v.token, true), '{"status": "unknown"}'::jsonb, 'unknown: ' || v.name)
from (values ('another token', 'token-3'), ('no text', ''), ('null', null), ('the hash', pg_temp.hash('token-2'))) as v (name, token);
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
insert into channels select 'third', (pg_temp.settings()).channel;
select lives_ok($$ select public.end_tv_link('aaaaaaaa-0000-0000-0000-000000000000') $$, 'a manager ends the link');
select results_eq('select link_created_at from public.tv_settings', array[null::timestamptz], 'there is no link');
select isnt((pg_temp.settings()).channel, (select channel from channels where name = 'third'), 'and the channel changes');
select is(pg_temp.status('token-2'), 'unknown', 'an ended link does not work');
select results_eq(
  $$ select pg_temp.author(id), action, entity_id, payload from public.audit_log where action like 'tv.link%' order by action, payload ->> 'replaced' $$,
  $$ values
    ('a0000000-0000-0000-0000-000000000002'::uuid, 'tv.link_created', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, '{"replaced": false}'::jsonb),
    ('a0000000-0000-0000-0000-000000000001', 'tv.link_created', 'aaaaaaaa-0000-0000-0000-000000000000', '{"replaced": true}'),
    ('a0000000-0000-0000-0000-000000000002', 'tv.link_ended', 'aaaaaaaa-0000-0000-0000-000000000000', '{}') $$,
  'each link is logged, without the token or its hash');

-- Who can configure it -------------------------------------------------------
create function pg_temp.all_refused(person text, org_id uuid) returns setof text language sql as $$
  select ok(pg_temp.refused(format(call, org_id)), person || ': ' || split_part(call, '(', 1))
  from (values
    ($q$select public.set_tv_settings(%L, true, true, true, 'net')$q$),
    ($q$select public.create_tv_link(%L, repeat('a', 64))$q$),
    ($q$select public.end_tv_link(%L)$q$)
  ) as v (call);
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select pg_temp.all_refused('a seller', 'aaaaaaaa-0000-0000-0000-000000000000');
select is_empty('select organization_id from public.tv_settings', 'a seller reads no settings');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select pg_temp.all_refused('a member of another organization', 'aaaaaaaa-0000-0000-0000-000000000000');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.all_refused('an unknown organization', '99999999-0000-0000-0000-000000000000');
select throws_ok(format('select %I from public.tv_settings', c), '42501', null, 'an owner cannot read ' || c)
from unnest(array['token_hash', 'channel', 'owner_channel', 'last_refusal_at']) c;
select ok(pg_temp.refused($$ update public.tv_settings set show_amounts = true $$), 'or write directly');
select pg_temp.act_as_anon();
select throws_ok(v.call, '42501', 'permission denied for function ' || v.name, 'a signed-out caller cannot call ' || v.name)
from (values
  ('set_tv_settings', $$ select public.set_tv_settings('aaaaaaaa-0000-0000-0000-000000000000', true, true, true, 'net') $$),
  ('create_tv_link', $$ select public.create_tv_link('aaaaaaaa-0000-0000-0000-000000000000', repeat('a', 64)) $$),
  ('end_tv_link', $$ select public.end_tv_link('aaaaaaaa-0000-0000-0000-000000000000') $$),
  ('tv', $$ select public.tv('aaaaaaaa-0000-0000-0000-000000000000', false, 'net') $$)
) as v (name, call);

-- What the link gives --------------------------------------------------------
reset role;
delete from public.goals;
delete from public.sale_return_items;
delete from public.sale_returns;
delete from public.sale_items;
delete from public.sales;
insert into public.goals (organization_id, period, seller_id, target_amount)
select 'aaaaaaaa-0000-0000-0000-000000000000', date_trunc('month', pg_temp.today())::date, seller_id, amount
from (values (null::uuid, 98765.43), ('a1000000-0000-0000-0000-000000000003', 7654.32)) v (seller_id, amount);
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 1, 'a1000000-0000-0000-0000-000000000003', 5432.10, pg_temp.today()),
  ('bbbbbbbb-0000-0000-0000-000000000000', 1, 'b1000000-0000-0000-0000-000000000002', 6543.21, pg_temp.today());
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(true, true, false, 'goal');
select pg_temp.link('token-a');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select public.create_tv_link('bbbbbbbb-0000-0000-0000-000000000000', pg_temp.hash('token-b'));

select pg_temp.act_as_anon();
create temp table answers as select public.tv_by_link('token-a') as hidden;
grant select on answers to authenticated;
select is((select hidden - 'company' - 'ranking' - 'is_working_day' from answers), jsonb_build_object(
  'status', 'ok', 'organization', 'Org A', 'channel', (pg_temp.settings()).channel, 'ranking_order', 'goal',
  'amounts', false, 'currency', null, 'day', pg_temp.today()), 'the link gives the day, the name and the channel, and no currency');
select is((select jsonb_array_length(hidden -> 'ranking') from answers), 3, 'and every seller');
select unalike((select (hidden - 'amounts')::text from answers), '%"amounts"%', 'nothing inside has a key for amounts');
select unalike((select hidden::text from answers), '%' || v.amount || '%', 'the answer does not have ' || v.amount)
from (values ('98765.43'), ('7654.32'), ('5432.1')) as v (amount);
select unalike((select hidden::text from answers), '%a1000000%', 'or the id of a seller');
select is((select hidden #>> '{ranking,0,month,percent}' from answers)::numeric, 70.96, 'it still says how far the goal is');
select is(public.tv_by_link('token-b') ->> 'organization', 'Org B', 'the link of B gives B');
select unalike(public.tv_by_link('token-b')::text, '%Caio%', 'without the sellers of A');
select unalike((select hidden::text from answers), '%Seller B%', 'and the one of A does not have the sellers of B');
reset role;
select throws_ok($$ update public.tv_settings set token_hash = pg_temp.hash('token-b') where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, '23505', null, 'two organizations never share a link');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(true, false, false, 'net');
select pg_temp.act_as_anon();
select results_eq($$ select v -> 'company', jsonb_typeof(v -> 'ranking'), v ->> 'ranking_order' from public.tv_by_link('token-a') v $$, $$ values ('null'::jsonb, 'array', 'net') $$, 'the company turned off is null');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(false, true, true, 'net');
select pg_temp.act_as_anon();
select results_eq(
  $$ select v -> 'ranking', v #> '{company,amounts,net}', v #> '{company,amounts,goal}', v -> 'amounts', v ->> 'currency' from public.tv_by_link('token-a') v $$,
  $$ values ('null'::jsonb, '5432.10'::jsonb, '98765.43'::jsonb, 'true'::jsonb, 'BRL') $$, 'the ranking turned off is null, and amounts turned on are there without asking');

-- Attempts -------------------------------------------------------------------
reset role;
create function pg_temp.attempts() returns bigint language sql security definer as $$
  select count(*) from public.audit_log where action = 'tv.amounts_refused';
$$;
select pg_temp.act_as_anon();
select is(pg_temp.status('token-a', true), 'ok', 'asking for amounts that are on is not an attempt');
select is(pg_temp.attempts(), 0::bigint, 'and records nothing');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(true, true, false, 'goal');
select pg_temp.act_as_anon();
select is(pg_temp.status('token-a'), 'ok', 'after they are turned off, normal use goes on');
select is(pg_temp.status('token-a', null), 'ok', 'a null is not an attempt either');
select is(pg_temp.attempts(), 0::bigint, 'and nothing is recorded');
reset role;
delete from sent;
select set_config('app.tv_announced', '', true);
select pg_temp.act_as_anon();
select is(public.tv_by_link('token-a', true), '{"status": "refused"}'::jsonb, 'asking for them is refused, without any number');
select is(pg_temp.attempts(), 1::bigint, 'and recorded');
select is(pg_temp.status('token-a', true), 'refused', 'a second time too');
select is(pg_temp.attempts(), 1::bigint, 'but not recorded within a minute');
reset role;
select is_empty('select 1 from sent', 'an attempt announces nothing');
update public.tv_settings set last_refusal_at = now() - interval '59 seconds' where token_hash = pg_temp.hash('token-a');
select is(pg_temp.status('token-a', true), 'refused', 'after 59 seconds');
select is(pg_temp.attempts(), 1::bigint, 'still nothing more');
update public.tv_settings set last_refusal_at = now() - interval '1 minute' where token_hash = pg_temp.hash('token-a');
select pg_temp.act_as_anon();
select is(pg_temp.status('token-a', true), 'refused', 'after a minute');
select is(pg_temp.attempts(), 2::bigint, 'another one is recorded');
reset role;
select results_eq(
  $$ select distinct organization_id, actor_id, entity, entity_id, payload from public.audit_log where action = 'tv.amounts_refused' $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, null::uuid, 'tv_settings', 'aaaaaaaa-0000-0000-0000-000000000000'::uuid, '{}'::jsonb) $$,
  'without an author, and without the token or its hash');
select throws_ok($$ insert into public.audit_log (organization_id, action, entity, entity_id, payload) values ('aaaaaaaa-0000-0000-0000-000000000000', 'x', 'x', gen_random_uuid(), '{}') $$, '23514', null, 'other entries still need an author');

-- Members --------------------------------------------------------------------
create function pg_temp.parts(org_id uuid default 'aaaaaaaa-0000-0000-0000-000000000000') returns text language sql as $$
  select jsonb_typeof(v -> 'ranking') || ' ' || jsonb_typeof(v -> 'company') from public.tv(org_id, false, 'goal') v;
$$;
create function pg_temp.allow(permissions text) returns void language sql as $$
  select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
  select public.set_seller_permissions('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', permissions::public.seller_permission[]);
  select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
$$;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select pg_temp.save(false, true, false, 'net');
select is(pg_temp.parts(), 'array object', 'an owner sees both parts, whatever the settings of the link');
select is(public.tv('aaaaaaaa-0000-0000-0000-000000000000', false, 'goal') -> 'ranking', (select hidden -> 'ranking' from answers), 'with the same numbers');
select results_eq(
  $$ select v -> 'amounts', v ->> 'currency', v ->> 'ranking_order', v #> '{company,amounts,net}', v ->> 'organization' from public.tv('aaaaaaaa-0000-0000-0000-000000000000', true, 'sales') v $$,
  $$ values ('true'::jsonb, 'BRL', 'sales', '5432.10'::jsonb, 'Org A') $$, 'and chooses the order and the amounts');
select unalike(public.tv('aaaaaaaa-0000-0000-0000-000000000000', v.amounts, 'net')::text, '%5432.1%', 'amounts ' || coalesce(v.amounts::text, 'null') || ': no amounts')
from (values (false), (null)) as v (amounts);
select is((public.tv('aaaaaaaa-0000-0000-0000-000000000000', false, 'net') ->> 'channel')::uuid, (pg_temp.settings()).channel, 'on the same channel as the link');
select pg_temp.allow('{view_ranking}');
select is(pg_temp.parts(), 'array null', 'a seller with only the ranking');
select pg_temp.allow('{view_company_progress}');
select is(pg_temp.parts(), 'null object', 'a seller with only the company');
select pg_temp.allow('{view_own_progress,view_charts,view_top_products}');
select ok(pg_temp.refused('select pg_temp.parts()'), 'a seller with neither');
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select ok(pg_temp.refused('select pg_temp.parts()'), 'a member of another organization');
select ok(pg_temp.refused($$ select pg_temp.parts('99999999-0000-0000-0000-000000000000') $$), 'an unknown organization');

-- Announcements --------------------------------------------------------------
-- As postgres, with the user only in the claims.
reset role;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
-- The channels that a call announces to, by the name of their organization before the call.
create function pg_temp.announced_by(call text) returns text[] language plpgsql as $$
begin
  perform set_config('app.tv_announced', '', true);
  delete from sent;
  drop table if exists before_call;
  create temp table before_call as
    select s.channel, o.name from public.tv_settings s join public.organizations o on o.id = s.organization_id;
  execute call;
  return array(select coalesce(b.name, 'unknown') from sent left join before_call b using (channel) order by sent.id);
end;
$$;
create function pg_temp.id_of(sale_number int) returns uuid language sql as $$
  select id from public.sales where organization_id = 'aaaaaaaa-0000-0000-0000-000000000000' and number = sale_number;
$$;
update public.organizations set sale_count = 10 where id = 'aaaaaaaa-0000-0000-0000-000000000000';
insert into public.sales (organization_id, number, seller_id, amount, sold_on) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 10, 'a1000000-0000-0000-0000-000000000003', 100, pg_temp.today() - 1);
insert into public.products (id, organization_id, name, code, price) values
  ('a6000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'Consultation', 'CONSULT', 100);
insert into public.webhook_tokens (organization_id, label, token_hash) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Store', pg_temp.hash('webhook'));
insert into public.seller_permissions (organization_id, seller_id, permission) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', 'record_sales');

select is(pg_temp.announced_by(replace(v.call, ':A', $$'aaaaaaaa-0000-0000-0000-000000000000'$$)), array['Org A'], 'announced once, only to A: ' || v.name)
from (values
  (1, 'a sale', $$ select public.record_sale(:A, '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 10}]', 'a1000000-0000-0000-0000-000000000004') $$),
  (2, 'a canceled sale', $$ select public.cancel_sale(:A, pg_temp.id_of(11)) $$),
  (3, 'a sale from the webhook', $$ select public.record_webhook_sale('webhook', 'X-1', (select code from public.seller_codes where seller_id = 'a1000000-0000-0000-0000-000000000003'), 'BRL', '[{"product_code": "CONSULT", "price": 10}]') $$),
  (4, 'a return', $$ select public.return_sale(:A, pg_temp.id_of(10), 40) $$),
  (5, 'a canceled return', $$ select public.cancel_return(:A, (select id from public.sale_returns where sale_id = pg_temp.id_of(10))) $$),
  (6, 'two changed goals', $$ select public.set_goals(:A, date_trunc('month', pg_temp.today())::date, '[{"seller_id": null, "amount": null}, {"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": 50}, {"seller_id": "a1000000-0000-0000-0000-000000000004", "amount": 60}]') $$),
  (7, 'a removed goal', $$ select public.set_goals(:A, date_trunc('month', pg_temp.today())::date, '[{"seller_id": "a1000000-0000-0000-0000-000000000003", "amount": null}]') $$),
  (8, 'the days of the week', $$ select public.set_work_week(:A, '{1,2}') $$),
  (9, 'a date', $$ select public.add_calendar_date(:A, '2099-06-01', 'X', 'day_off', false) $$),
  (10, 'a removed date', $$ select public.remove_calendar_date(:A, (select id from public.calendar_dates where name = 'X')) $$),
  (11, 'the time zone', $$ select public.set_time_zone(:A, 'Europe/Paris') $$),
  (12, 'a new member', $$ insert into public.memberships (organization_id, user_id, role, display_name) values (:A, 'c0000000-0000-0000-0000-000000000001', 'seller', 'New') $$),
  (13, 'the name of a member', $$ update public.memberships set display_name = 'Newer' where display_name = 'New' $$),
  (14, 'a removed member', $$ delete from public.memberships where display_name = 'Newer' $$),
  (15, 'permissions', $$ select public.set_seller_permissions(:A, 'a1000000-0000-0000-0000-000000000003', '{view_ranking}') $$),
  (16, 'the settings of the TV', $$ select public.set_tv_settings(:A, true, true, true, 'net') $$),
  -- To the channel from before the change.
  (17, 'a new link', $$ select public.create_tv_link(:A, repeat('c', 64)) $$),
  (18, 'the end of the link', $$ select public.end_tv_link(:A) $$),
  (19, 'many rows', $$ update public.sales set amount = amount + 1 where organization_id = :A $$),
  (20, 'a new name of the company', $$ select public.set_company_details(:A, 'Org A, renamed', '', '', '', '', '') $$)
) as v (id, name, call) order by v.id;
update public.organizations set name = 'Org A' where name = 'Org A, renamed';
select is(pg_temp.announced_by(v.call), '{}'::text[], 'not announced: ' || v.name)
from (values
  ('the number of sales', $$ update public.organizations set sale_count = sale_count + 1 $$),
  ('the other details of the company', $$ select public.set_company_details('aaaaaaaa-0000-0000-0000-000000000000', 'Org A', 'Org A Ltda', '1', '', '', '') $$),
  ('the same time zone', $$ update public.organizations set time_zone = time_zone $$),
  ('the same settings', $$ select public.set_tv_settings('aaaaaaaa-0000-0000-0000-000000000000', true, true, true, 'net') $$),
  ('an unused table', $$ insert into public.webhook_tokens (organization_id, label, token_hash) values ('aaaaaaaa-0000-0000-0000-000000000000', 'Other', repeat('d', 64)) $$)
) as v (name, call);
select is(
  (select array_agg(n order by n) from unnest(pg_temp.announced_by($$ update public.sales set amount = amount + 1 where organization_id in ('aaaaaaaa-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000') $$)) n),
  array['Org A', 'Org B'], 'many rows of two organizations are announced once to each one');
select is(pg_temp.announced_by($$ update public.sales set amount = amount + 1 where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' $$), array['Org B'], 'a change in B only goes to B');

-- A failure never stops the change.
create or replace function private.send_to_tv(channel uuid) returns void language plpgsql
security definer set search_path = '' as $$ begin raise exception 'Realtime is down'; end; $$;
set local client_min_messages = error;
select set_config('app.tv_announced', '', true);
select lives_ok($$ select public.record_sale('aaaaaaaa-0000-0000-0000-000000000000', '[{"product_id": "a6000000-0000-0000-0000-000000000001", "price": 77}]', 'a1000000-0000-0000-0000-000000000004') $$, 'without announcements, a sale is accepted');
select results_eq($$ select count(*) from public.sales where amount = 77 $$, array[1::bigint], 'and recorded');
select lives_ok($$ select public.set_time_zone('aaaaaaaa-0000-0000-0000-000000000000', 'Asia/Tokyo') $$, 'and so is a change of time zone');
select results_eq($$ select time_zone from public.organizations where id = 'aaaaaaaa-0000-0000-0000-000000000000' $$, array['Asia/Tokyo'], 'which is saved');

-- Deleting an organization deletes its settings, and changes rows of the other tables.
insert into public.organizations (id, name, currency, time_zone) values ('eeeeeeee-0000-0000-0000-000000000000', 'Org E', 'USD', 'UTC');
insert into public.memberships (id, organization_id, user_id, role, display_name) values ('e1000000-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'seller', 'Eva');
insert into public.goals (organization_id, period, target_amount) values ('eeeeeeee-0000-0000-0000-000000000000', '2026-12-01', 1);
insert into public.products (id, organization_id, name, code, price) values ('e6000000-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000000', 'Product E', 'E', 5);
insert into public.sales (id, organization_id, number, seller_id, amount, sold_on) values ('e2000000-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000000', 1, 'e1000000-0000-0000-0000-000000000001', 10, '2026-12-01');
insert into public.sale_items (id, organization_id, sale_id, position, product_id, name, code, list_price, price) values ('e7000000-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000001', 1, 'e6000000-0000-0000-0000-000000000001', 'Product E', 'E', 5, 10);
insert into public.sale_returns (id, organization_id, sale_id, amount, fee, returned_on) values ('e3000000-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000001', 10, 1, '2026-12-02');
insert into public.sale_return_items (organization_id, return_id, sale_item_id) values ('eeeeeeee-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001');
select lives_ok($$ delete from public.organizations where name = 'Org E' $$, 'an organization can be deleted, also with products, sales and returns');
select is_empty(
  $$ select organization_id from public.products where organization_id = 'eeeeeeee-0000-0000-0000-000000000000'
     union all select organization_id from public.sale_items where organization_id = 'eeeeeeee-0000-0000-0000-000000000000'
     union all select organization_id from public.sale_return_items where organization_id = 'eeeeeeee-0000-0000-0000-000000000000' $$,
  'with its products and the lines of its sales and returns');
select is_empty($$ select 1 from public.tv_settings where organization_id = 'eeeeeeee-0000-0000-0000-000000000000' $$, 'and with its settings');

select * from finish();
rollback;
