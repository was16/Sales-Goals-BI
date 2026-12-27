-- S4a: the dashboard.

-- Same as in S3a, plus the four parts of the dashboard.
create or replace function private.grant_default_permissions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.seller_permissions (organization_id, seller_id, permission)
  values
    (new.organization_id, new.id, 'record_sales'),
    (new.organization_id, new.id, 'view_goals'),
    (new.organization_id, new.id, 'view_members'),
    (new.organization_id, new.id, 'view_own_progress'),
    (new.organization_id, new.id, 'view_company_progress'),
    (new.organization_id, new.id, 'view_ranking'),
    (new.organization_id, new.id, 'view_charts');
  return null;
end;
$$;

-- Existing sellers do not get a part that shows what a manager hid from them.
insert into public.seller_permissions (organization_id, seller_id, permission)
select g.organization_id, g.seller_id, d.permission
from public.seller_permissions g
cross join unnest(
  array['view_own_progress', 'view_company_progress', 'view_ranking', 'view_charts']
    ::public.seller_permission[]
) as d (permission)
where g.permission = 'view_goals'
  and (d.permission <> 'view_ranking' or exists (
    select 1
    from public.seller_permissions m
    where m.organization_id = g.organization_id
      and m.seller_id = g.seller_id
      and m.permission = 'view_members'
  ));

-- The totals of a month, given by any of its days. Without a month, or with one after the current
-- one, returns the current month, so that nobody reads future goals here.
-- A part that the caller cannot see is null. "own" is also null for owners and managers.
-- Security definer: sellers cannot read the sales of others. Returns only totals, goals and names.
create function public.dashboard(organization_id uuid, month date default null)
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
      left join month_goals g on g.seller_id = m.id
      where m.organization_id = dashboard.organization_id and m.role = 'seller'
    )
    select jsonb_build_object(
      'today', today,
      'month', first_day,
      'own', case when sees_own then (
        select jsonb_build_object(
          'sold', t.sold, 'returned', t.returned,
          'sale_count', t.sale_count, 'return_count', t.return_count, 'goal', t.goal
        )
        from seller_totals t
        where t.user_id = auth.uid()
      ) end,
      'company', case when sees_company then jsonb_build_object(
        'sold', (select coalesce(sum(v.amount), 0) from month_sales v),
        'returned', (select coalesce(sum(v.amount), 0) from month_returns v),
        'sale_count', (select count(*) from month_sales),
        'return_count', (select count(*) from month_returns),
        'goal', (select g.target_amount from month_goals g where g.seller_id is null)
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
        'goal', (select g.target_amount from month_goals g where g.seller_id is null),
        -- Net amounts, only for days with sales or returns.
        'days', (
          select coalesce(
            jsonb_agg(jsonb_build_object('day', d.day, 'net', d.net) order by d.day), '[]'
          )
          from (
            select v.day, sum(v.amount) as net
            from (
              select a.day, a.amount from month_sales a
              union all
              select b.day, -b.amount from month_returns b
            ) v
            group by v.day
          ) d
        )
      ) end
    )
  );
end;
$$;

revoke execute on function public.dashboard(uuid, date) from public, anon, authenticated;
grant execute on function public.dashboard(uuid, date) to authenticated;
