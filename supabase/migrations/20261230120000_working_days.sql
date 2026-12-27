-- S4b: working days and daily goal.
-- The calendar and the monthly goals keep every version, so that past days never change.

-- Tables ---------------------------------------------------------------------

create type public.calendar_date_kind as enum ('day_off', 'work_day');

-- The working days of the week, from `effective_from` until the next version.
create table public.work_weeks (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  effective_from date not null,
  -- From 1 (Monday) to 7 (Sunday).
  weekdays smallint[] not null
    check (cardinality(weekdays) > 0 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  primary key (organization_id, effective_from)
);

-- Days off and extra working days.
create table public.calendar_dates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- For a yearly date, the first one.
  day date not null check (day between '2000-01-01' and '2099-12-31'),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  kind public.calendar_date_kind not null,
  repeats boolean not null,
  effective_from date not null,
  -- The first day without it. Null while it is in the list. Kept, because past days still use it.
  effective_until date check (effective_until > effective_from),
  constraint calendar_dates_only_days_off_repeat check (not repeats or kind = 'day_off')
);

create index calendar_dates_organization_id_idx on public.calendar_dates (organization_id);
create unique index calendar_dates_one_single_date_per_day
  on public.calendar_dates (organization_id, day)
  where not repeats and effective_until is null;
create unique index calendar_dates_one_yearly_date_per_day
  on public.calendar_dates (organization_id, extract(month from day), extract(day from day))
  where repeats and effective_until is null;

-- The amounts that each monthly goal had. Written only by the trigger on goals.
create table public.goal_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period date not null,
  -- Null for the company goal.
  seller_id uuid,
  effective_from date not null,
  -- Null when the goal was removed.
  target_amount numeric(12, 2),
  unique nulls not distinct (organization_id, period, seller_id, effective_from),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id)
);

-- Defaults and history -------------------------------------------------------

-- A trigger, so that an organization created in any way has a calendar.
create function private.create_work_week()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Before any month that the app shows.
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (new.id, '2000-01-01', '{1,2,3,4,5}');
  return null;
end;
$$;

create trigger create_work_week
  after insert on public.organizations
  for each row execute function private.create_work_week();

insert into public.work_weeks (organization_id, effective_from, weekdays)
select o.id, '2000-01-01', '{1,2,3,4,5}' from public.organizations o;

-- A goal counts from the day it is written, or from the first day of its month if that is later.
create function private.record_goal_version()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  goal public.goals;
  first_day date;
begin
  if tg_op = 'DELETE' then
    goal := old;
    goal.target_amount := null;
  else
    goal := new;
  end if;

  select private.day_at(o.time_zone, now()) into first_day
  from public.organizations o
  where o.id = goal.organization_id;
  -- The organization itself is being deleted.
  if not found then
    return null;
  end if;

  -- set_goal refuses closed months, so a goal of one comes from the seed or a test.
  if goal.period > first_day or goal.period < date_trunc('month', first_day)::date then
    first_day := goal.period;
  end if;

  -- The last change of a day wins. A version can be dated after today if the time zone changed.
  delete from public.goal_versions v
  where v.organization_id = goal.organization_id
    and v.period = goal.period
    and v.seller_id is not distinct from goal.seller_id
    and v.effective_from >= first_day;
  insert into public.goal_versions
    (organization_id, period, seller_id, effective_from, target_amount)
  values
    (goal.organization_id, goal.period, goal.seller_id, first_day, goal.target_amount);
  return null;
end;
$$;

create trigger record_goal_version
  after insert or update of target_amount or delete on public.goals
  for each row execute function private.record_goal_version();

-- No daily goal was shown before, so existing goals count for their whole month.
insert into public.goal_versions
  (organization_id, period, seller_id, effective_from, target_amount)
select g.organization_id, g.period, g.seller_id, g.period, g.target_amount
from public.goals g;

-- API functions --------------------------------------------------------------
-- SG020: invalid weekdays. SG021: date out of range. SG022: a single date before today.
-- SG023: invalid name. SG024: only days off repeat. SG025: the date is already in the list.

create function public.set_work_week(organization_id uuid, weekdays int[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  new_days smallint[];
  old_days smallint[];
begin
  if cardinality(set_work_week.weekdays) > 0
    and set_work_week.weekdays <@ array[1, 2, 3, 4, 5, 6, 7] then
    new_days := array(select distinct d from unnest(set_work_week.weekdays) d order by d);
  else
    raise exception 'Invalid weekdays' using errcode = 'SG020';
  end if;

  select w.weekdays into old_days
  from public.work_weeks w
  where w.organization_id = org.id
  order by w.effective_from desc
  limit 1;
  if old_days = new_days then
    return;
  end if;

  -- The last change of a day wins. A version can be dated after today if the time zone changed.
  delete from public.work_weeks w
  where w.organization_id = org.id and w.effective_from >= today;
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (org.id, today, new_days);

  perform private.write_audit(
    org.id, 'organization.work_week_changed', 'organization', org.id,
    jsonb_build_object('old', old_days, 'new', new_days)
  );
end;
$$;

create function public.add_calendar_date(
  organization_id uuid,
  day date,
  name text,
  kind public.calendar_date_kind,
  repeats boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  clean_name text := btrim(add_calendar_date.name);
  date_id uuid;
begin
  if add_calendar_date.day is null
    or add_calendar_date.day not between '2000-01-01' and '2099-12-31' then
    raise exception 'Date out of range' using errcode = 'SG021';
  end if;
  if clean_name is null or char_length(clean_name) not between 1 and 80 then
    raise exception 'Invalid name' using errcode = 'SG023';
  end if;
  if add_calendar_date.kind is null or add_calendar_date.repeats is null
    or (add_calendar_date.repeats and add_calendar_date.kind = 'work_day') then
    raise exception 'Only days off can repeat' using errcode = 'SG024';
  end if;
  -- A yearly date can start in the past: past days do not change, because it is new today.
  if not add_calendar_date.repeats and add_calendar_date.day < today then
    raise exception 'The date is over' using errcode = 'SG022';
  end if;

  begin
    insert into public.calendar_dates
      (organization_id, day, name, kind, repeats, effective_from)
    values (
      org.id, add_calendar_date.day, clean_name, add_calendar_date.kind,
      add_calendar_date.repeats, today
    )
    returning id into date_id;
  exception when unique_violation then
    raise exception 'The date is already in the list' using errcode = 'SG025';
  end;

  perform private.write_audit(org.id, 'calendar_date.added', 'calendar_date', date_id,
    jsonb_build_object(
      'day', add_calendar_date.day, 'name', clean_name,
      'kind', add_calendar_date.kind, 'repeats', add_calendar_date.repeats
    ));
end;
$$;

-- Removing a date that is not in the list does nothing.
create function public.remove_calendar_date(organization_id uuid, date_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  removed public.calendar_dates;
begin
  select c.* into removed
  from public.calendar_dates c
  where c.organization_id = org.id
    and c.id = remove_calendar_date.date_id
    and c.effective_until is null;
  if not found then
    return;
  end if;

  if removed.effective_from >= today then
    -- No past day used it.
    delete from public.calendar_dates c where c.id = removed.id;
  else
    update public.calendar_dates c set effective_until = today where c.id = removed.id;
  end if;

  perform private.write_audit(org.id, 'calendar_date.removed', 'calendar_date', removed.id,
    jsonb_build_object(
      'day', removed.day, 'name', removed.name,
      'kind', removed.kind, 'repeats', removed.repeats
    ));
end;
$$;

-- Same as in S3a, but it also deletes the history of the goals.
create or replace function public.set_currency(organization_id uuid, currency public.currency_code)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
begin
  if set_currency.currency = org.currency then
    return;
  end if;

  -- Amounts are never converted, so the currency of existing goals and sales cannot change.
  if exists (select 1 from public.goals g where g.organization_id = org.id)
    or exists (select 1 from public.sales s where s.organization_id = org.id) then
    raise exception 'The currency cannot change once there are goals or sales'
      using errcode = 'SG006';
  end if;

  -- Versions of goals that were removed are in the old currency.
  delete from public.goal_versions v where v.organization_id = org.id;

  update public.organizations o
  set currency = set_currency.currency
  where o.id = org.id;

  perform private.write_audit(
    org.id, 'organization.currency_changed', 'organization', org.id,
    jsonb_build_object('old', org.currency, 'new', set_currency.currency)
  );
end;
$$;

-- The dashboard --------------------------------------------------------------

-- Same as in S4a, plus the calendar, the net before today and the versions of the company goal.
-- The totals of a month, given by any of its days. Without a month, or with one after the current
-- one, returns the current month, so that nobody reads future goals here.
-- A part that the caller cannot see is null. "own" is also null for owners and managers.
-- Security definer: sellers cannot read the sales of others. Returns only totals, goals, the names
-- of the sellers, and the calendar without the names of its dates.
create or replace function public.dashboard(organization_id uuid, month date default null)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  sees_own boolean := private.can(organization_id, 'view_own_progress');
  sees_company boolean := private.can(organization_id, 'view_company_progress');
  sees_ranking boolean := private.can(organization_id, 'view_ranking');
  sees_charts boolean := private.can(organization_id, 'view_charts');
  today date;
  first_day date;
  next_month date;
begin
  if not (sees_own or sees_company or sees_ranking or sees_charts) then
    raise exception 'You do not have permission to do this' using errcode = '42501';
  end if;

  select private.day_at(o.time_zone, now()) into today
  from public.organizations o
  where o.id = dashboard.organization_id;

  first_day := date_trunc('month', today)::date;
  if month >= '2000-01-01' and month < first_day then
    first_day := date_trunc('month', month)::date;
  end if;
  next_month := (first_day + interval '1 month')::date;

  return (
    with month_sales as (
      select s.seller_id, s.sold_on as day, s.amount
      from public.sales s
      where s.organization_id = dashboard.organization_id
        and s.sold_on >= first_day and s.sold_on < next_month
        and s.canceled_at is null
    ),
    month_returns as (
      select s.seller_id, r.sale_id, r.returned_on as day, r.amount
      from public.sale_returns r
      join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
      where r.organization_id = dashboard.organization_id
        and r.returned_on >= first_day and r.returned_on < next_month
        and r.canceled_at is null
    ),
    month_net as (
      select v.seller_id, v.day, v.amount from month_sales v
      union all
      select v.seller_id, v.day, -v.amount from month_returns v
    ),
    -- Sales whose last missing part was returned in this month.
    full_returns as (
      select s.seller_id
      from public.sales s
      join public.sale_returns r
        on r.organization_id = s.organization_id and r.sale_id = s.id and r.canceled_at is null
      where s.organization_id = dashboard.organization_id
        and s.id in (select v.sale_id from month_returns v)
      group by s.id
      having sum(r.amount) = s.amount and max(r.returned_on) < next_month
    ),
    month_goals as (
      select g.seller_id, g.target_amount
      from public.goals g
      where g.organization_id = dashboard.organization_id and g.period = first_day
    ),
    seller_totals as (
      select m.id, m.user_id, m.display_name,
        coalesce(a.sold, 0) as sold, coalesce(a.sale_count, 0) as sale_count,
        coalesce(b.returned, 0) as returned, coalesce(b.return_count, 0) as return_count,
        coalesce(c.full_return_count, 0) as full_return_count,
        coalesce(n.net, 0) as net_before_today,
        g.target_amount as goal
      from public.memberships m
      left join (
        select v.seller_id, sum(v.amount) as sold, count(*) as sale_count
        from month_sales v group by v.seller_id
      ) a on a.seller_id = m.id
      left join (
        select v.seller_id, sum(v.amount) as returned, count(*) as return_count
        from month_returns v group by v.seller_id
      ) b on b.seller_id = m.id
      left join (
        select v.seller_id, count(*) as full_return_count
        from full_returns v group by v.seller_id
      ) c on c.seller_id = m.id
      left join (
        select v.seller_id, sum(v.amount) as net
        from month_net v where v.day < today group by v.seller_id
      ) n on n.seller_id = m.id
      left join month_goals g on g.seller_id = m.id
      where m.organization_id = dashboard.organization_id and m.role = 'seller'
    )
    select jsonb_build_object(
      'today', today,
      'month', first_day,
      'calendar', case when sees_own or sees_company or sees_charts then jsonb_build_object(
        -- From the version in force on the first day of the month on.
        'weeks', (
          select jsonb_agg(
            jsonb_build_object('from', w.effective_from, 'weekdays', w.weekdays)
            order by w.effective_from
          )
          from public.work_weeks w
          where w.organization_id = dashboard.organization_id
            and w.effective_from >= (
              select max(f.effective_from) from public.work_weeks f
              where f.organization_id = dashboard.organization_id
                and f.effective_from <= first_day
            )
        ),
        -- Without the names, which only owners and managers can read. Oldest version first.
        'dates', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'day', c.day, 'kind', c.kind, 'repeats', c.repeats,
            'from', c.effective_from, 'until', c.effective_until
          ) order by c.effective_from, c.effective_until, c.day, c.id), '[]')
          from public.calendar_dates c
          where c.organization_id = dashboard.organization_id
            and c.day < next_month
            and (c.day >= first_day or (
              c.repeats and extract(month from c.day) = extract(month from first_day)
            ))
            and (c.effective_until is null or c.effective_until > first_day)
        )
      ) end,
      'own', case when sees_own then (
        select jsonb_build_object(
          'sold', t.sold, 'returned', t.returned,
          'sale_count', t.sale_count, 'return_count', t.return_count, 'goal', t.goal,
          'net_before_today', t.net_before_today
        )
        from seller_totals t
        where t.user_id = auth.uid()
      ) end,
      'company', case when sees_company then jsonb_build_object(
        'sold', (select coalesce(sum(v.amount), 0) from month_sales v),
        'returned', (select coalesce(sum(v.amount), 0) from month_returns v),
        'sale_count', (select count(*) from month_sales),
        'return_count', (select count(*) from month_returns),
        'goal', (select g.target_amount from month_goals g where g.seller_id is null),
        'net_before_today', (
          select coalesce(sum(v.amount), 0) from month_net v where v.day < today
        )
      ) end,
      'ranking', case when sees_ranking then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', t.display_name, 'sold', t.sold, 'returned', t.returned,
          'sale_count', t.sale_count, 'return_count', t.return_count,
          'full_return_count', t.full_return_count, 'goal', t.goal
        ) order by t.display_name, t.id), '[]')
        from seller_totals t
      ) end,
      'charts', case when sees_charts then jsonb_build_object(
        -- The versions of the goal of the company, oldest first.
        'goals', (
          select coalesce(jsonb_agg(
            jsonb_build_object('from', v.effective_from, 'amount', v.target_amount)
            order by v.effective_from
          ), '[]')
          from public.goal_versions v
          where v.organization_id = dashboard.organization_id
            and v.period = first_day and v.seller_id is null
        ),
        -- Net amounts, only for days with sales or returns.
        'days', (
          select coalesce(
            jsonb_agg(jsonb_build_object('day', d.day, 'net', d.net) order by d.day), '[]'
          )
          from (
            select v.day, sum(v.amount) as net from month_net v group by v.day
          ) d
        )
      ) end
    )
  );
end;
$$;

-- Privileges -----------------------------------------------------------------

revoke all on public.work_weeks, public.calendar_dates, public.goal_versions
  from public, anon, authenticated;
grant select on public.work_weeks, public.calendar_dates to authenticated;

revoke execute on function
  private.create_work_week(),
  private.record_goal_version(),
  public.set_work_week(uuid, int[]),
  public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean),
  public.remove_calendar_date(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.set_work_week(uuid, int[]),
  public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean),
  public.remove_calendar_date(uuid, uuid)
  to authenticated;

-- Policies -------------------------------------------------------------------

alter table public.work_weeks enable row level security;
alter table public.calendar_dates enable row level security;
-- No policy and no grant: only functions read it. The goals of the month follow view_goals.
alter table public.goal_versions enable row level security;

create policy "Owners and managers read the working days"
  on public.work_weeks for select to authenticated
  using (private.has_role(organization_id, 'manager'));
create policy "Owners and managers read the calendar dates"
  on public.calendar_dates for select to authenticated
  using (private.has_role(organization_id, 'manager'));
