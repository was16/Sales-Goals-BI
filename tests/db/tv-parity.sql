-- Run by tv-parity.test.ts. Prints one JSON per line: for each case, what public.dashboard and
-- private.tv_numbers answer about the same data. Nothing stays in the database.
begin;

create temp table answers (id int generated always as identity, answer jsonb);

-- Nobody listens, and the changes below are many.
create or replace function private.send_to_tv(channel uuid) returns void language sql
set search_path = '' as '';

create function pg_temp.dashboard_of(member_user_id uuid, org_id uuid) returns jsonb
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', member_user_id, 'role', 'authenticated')::text, true);
  return public.dashboard(org_id);
end;
$$;

create function pg_temp.compare(case_name text, org_id uuid) returns jsonb
language plpgsql as $$
declare
  today date := (select private.day_at(o.time_zone, now()) from public.organizations o where o.id = org_id);
begin
  return jsonb_build_object(
    'name', case_name,
    'dashboard', (
      select pg_temp.dashboard_of(m.user_id, org_id)
      from public.memberships m where m.organization_id = org_id and m.role = 'owner'
    ),
    -- Only "own" has the net before today of a seller.
    'sellers', (
      select jsonb_agg(jsonb_build_object(
        'key', md5(m.id::text), 'dashboard', pg_temp.dashboard_of(m.user_id, org_id)
      ))
      from public.memberships m where m.organization_id = org_id and m.role = 'seller'
    ),
    'tv', (
      select jsonb_object_agg(o, private.tv_numbers(org_id, today, true, true, true, o))
      from unnest(enum_range(null::public.tv_order)) o
    )
  );
end;
$$;

-- The seed as it is, on the real day.
insert into answers (answer)
select pg_temp.compare('seed, ' || o.name, o.id)
from public.organizations o
where o.name in ('Aurora Home Stores', 'Harbor Sports')
order by o.name;

-- The other cases happen on the 15th of the month before the last sale. That day always has days
-- before and after it in the month, so the cases do not depend on when this runs.
create temp table fixed as
  select o.id as org_id,
    (date_trunc('month', max(s.sold_on)) - interval '1 month' + interval '14 days')::date as day
  from public.organizations o
  join public.sales s on s.organization_id = o.id
  where o.name = 'Aurora Home Stores'
  group by o.id;

do $$
begin
  execute format(
    'create or replace function private.day_at(time_zone text, instant timestamptz) returns date
     language sql stable set search_path = '''' as $f$ select date %L $f$',
    (select f.day from fixed f));
end;
$$;

delete from public.sale_return_items u using fixed f, public.sale_returns r, public.sales s
where r.id = u.return_id and s.organization_id = r.organization_id and s.id = r.sale_id
  and (r.returned_on > f.day or s.sold_on > f.day);
delete from public.sale_returns r using fixed f, public.sales s
where s.organization_id = r.organization_id and s.id = r.sale_id
  and (r.returned_on > f.day or s.sold_on > f.day);
delete from public.sale_items i using fixed f, public.sales s
where s.id = i.sale_id and s.sold_on > f.day;
delete from public.sales s using fixed f where s.sold_on > f.day;

create function pg_temp.net_of(org_id uuid, member_id uuid, first_day date, last_day date)
returns numeric language sql as $$
  select coalesce((
      select sum(s.amount) from public.sales s
      where s.organization_id = org_id and s.canceled_at is null
        and s.sold_on between first_day and last_day
        and (member_id is null or s.seller_id = member_id)
    ), 0) - coalesce((
      select sum(r.amount)
      from public.sale_returns r
      join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
      where r.organization_id = org_id and r.canceled_at is null
        and r.returned_on between first_day and last_day
        and (member_id is null or s.seller_id = member_id)
    ), 0);
$$;

-- Random calendars, goals near the result, and sales and full returns of today.
create function pg_temp.randomize(org_id uuid, today date) returns void language plpgsql as $$
declare
  first_day date := date_trunc('month', today)::date;
begin
  delete from public.calendar_dates where organization_id = org_id;
  delete from public.work_weeks where organization_id = org_id;
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (org_id, '2000-01-01', case
    when random() < 0.2 then '{6,7}'::smallint[]
    when random() < 0.5 then '{1,2,3,4,5}'
    else '{1,2,3,4,5,6,7}'
  end);
  if random() < 0.3 then
    insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from)
    values (org_id, today, 'Today',
      (case when random() < 0.5 then 'day_off' else 'work_day' end)::public.calendar_date_kind,
      false, first_day);
  end if;
  if random() < 0.4 then
    insert into public.calendar_dates (organization_id, day, name, kind, repeats, effective_from)
    values (org_id, (today + 1 - interval '1 year')::date, 'Yearly', 'day_off', true, first_day);
  end if;

  update public.sales s set sold_on = today
  where s.organization_id = org_id and s.canceled_at is null and s.sold_on >= first_day
    and random() < 0.05
    and not exists (select 1 from public.sale_returns r where r.sale_id = s.id);
  update public.sales s set sold_on = today - 1
  where s.organization_id = org_id and s.sold_on = today and random() < 0.3;
  insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
  select org_id, s.id, s.amount, today
  from public.sales s
  where s.organization_id = org_id and s.canceled_at is null and random() < 0.03
    and not exists (select 1 from public.sale_returns r where r.sale_id = s.id);

  delete from public.goals where organization_id = org_id and period = first_day;
  insert into public.goals (organization_id, period, seller_id, target_amount)
  select org_id, first_day, m.id, case
    -- Near the net of now or of yesterday, so that every situation happens.
    when random() < 0.7 then greatest(1, round((
      pg_temp.net_of(org_id, m.id, first_day, case when random() < 0.5 then today else today - 1 end)
      + (random() - 0.5) * 2000
    )::numeric, 2))
    else round((random() * 60000 + 1)::numeric, 2)
  end
  from (
    select id from public.memberships where organization_id = org_id and role = 'seller'
    union all select null
  ) m
  where random() < 0.85;
end;
$$;

-- A month from the 1st, with every day working and nothing on today. Returns the best seller.
create function pg_temp.prepare(org_id uuid, today date) returns uuid language plpgsql as $$
declare
  first_day date := date_trunc('month', today)::date;
begin
  delete from public.calendar_dates where organization_id = org_id;
  delete from public.work_weeks where organization_id = org_id;
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (org_id, '2000-01-01', '{1,2,3,4,5,6,7}');
  delete from public.goals where organization_id = org_id and period = first_day;
  delete from public.sale_return_items u using public.sale_returns r, public.sales s
  where r.id = u.return_id and s.id = r.sale_id and r.organization_id = org_id
    and (r.returned_on = today or s.sold_on = today);
  delete from public.sale_returns r using public.sales s
  where s.id = r.sale_id and r.organization_id = org_id
    and (r.returned_on = today or s.sold_on = today);
  delete from public.sale_items i using public.sales s
  where s.id = i.sale_id and s.organization_id = org_id and s.sold_on = today;
  delete from public.sales where organization_id = org_id and sold_on = today;
  return (
    select m.id from public.memberships m
    where m.organization_id = org_id and m.role = 'seller'
    order by pg_temp.net_of(org_id, m.id, first_day, today) desc, m.id
    limit 1
  );
end;
$$;

-- The company and a seller reach exactly their goals with a sale of today.
create function pg_temp.reach_today(org_id uuid, today date) returns void language plpgsql as $$
declare
  best_id uuid := pg_temp.prepare(org_id, today);
  first_day date := date_trunc('month', today)::date;
begin
  insert into public.sales (organization_id, number, seller_id, amount, sold_on)
  values (org_id, 1000000, best_id, 1234.56, today);
  insert into public.goals (organization_id, period, seller_id, target_amount)
  select org_id, first_day, m.id, pg_temp.net_of(org_id, m.id, first_day, today)
  from (values (best_id), (null)) m (id);
end;
$$;

-- The company and a seller had reached exactly their goals, and one cent comes back today.
create function pg_temp.reopen_today(org_id uuid, today date) returns void language plpgsql as $$
declare
  best_id uuid := pg_temp.prepare(org_id, today);
  first_day date := date_trunc('month', today)::date;
begin
  insert into public.goals (organization_id, period, seller_id, target_amount)
  select org_id, first_day, m.id, pg_temp.net_of(org_id, m.id, first_day, today)
  from (values (best_id), (null)) m (id);
  insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
  select org_id, s.id, 0.01, today
  from public.sales s
  where s.organization_id = org_id and s.seller_id = best_id and s.canceled_at is null
    and not exists (select 1 from public.sale_returns r where r.sale_id = s.id)
  order by s.amount desc, s.id
  limit 1;
end;
$$;

-- The best seller has two sales of two products, from yesterday. Today, one comes back in full with a
-- fee, and one in part.
create function pg_temp.return_products(org_id uuid, today date) returns void language plpgsql as $$
declare
  best_id uuid := pg_temp.prepare(org_id, today);
  new_sale_id uuid;
  new_return_id uuid;
begin
  for returned_count in 1..2 loop
    insert into public.sales (organization_id, number, seller_id, amount, sold_on)
    values (org_id, 1000000 + returned_count, best_id, 500, today - 1) returning id into new_sale_id;
    insert into public.sale_items (
      organization_id, sale_id, position, product_id, name, code, list_price, price
    )
    select org_id, new_sale_id, row_number() over (order by p.name), p.id, p.name, p.code, p.price, 250
    from public.products p
    where p.organization_id = org_id and p.archived_at is null
    order by p.name
    limit 2;
    insert into public.sale_returns (organization_id, sale_id, amount, fee, returned_on)
    values (org_id, new_sale_id, returned_count * 250, case returned_count when 2 then 50 else 0 end, today)
    returning id into new_return_id;
    insert into public.sale_return_items (organization_id, return_id, sale_item_id)
    select org_id, new_return_id, i.id
    from public.sale_items i
    where i.sale_id = new_sale_id and i.position <= returned_count;
  end loop;
end;
$$;

do $$
declare
  org_id uuid := (select f.org_id from fixed f);
  today date := (select f.day from fixed f);
  case_name text;
  result jsonb;
begin
  perform setseed(0.5);
  foreach case_name in array
    array(select 'random ' || i from generate_series(1, 60) i) || '{reached today,reopened today,returned products}'::text[]
  loop
    -- The exception undoes the changes of the case, but not the variables.
    begin
      case case_name
        when 'reached today' then perform pg_temp.reach_today(org_id, today);
        when 'reopened today' then perform pg_temp.reopen_today(org_id, today);
        when 'returned products' then perform pg_temp.return_products(org_id, today);
        else perform pg_temp.randomize(org_id, today);
      end case;
      result := pg_temp.compare(case_name, org_id);
      raise exception using errcode = 'ZZ001';
    exception when sqlstate 'ZZ001' then
      null;
    end;
    insert into answers (answer) values (result);
  end loop;
end;
$$;

select answer from answers order by id;
rollback;
