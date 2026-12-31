-- V3: the best-selling products of the month, the sales returned in full of the cards, and which
-- sellers of TV mode have a result above zero.

-- Permission -----------------------------------------------------------------

-- Same as in S4a, plus the best-selling products.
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
    (new.organization_id, new.id, 'view_charts'),
    (new.organization_id, new.id, 'view_top_products');
  return null;
end;
$$;

-- Their amounts almost add up to the total of the company. Existing sellers only get them if they
-- already see that total.
insert into public.seller_permissions (organization_id, seller_id, permission)
select p.organization_id, p.seller_id, 'view_top_products'
from public.seller_permissions p
where p.permission = 'view_company_progress';

-- The dashboard --------------------------------------------------------------

-- Same as in S4b, plus the best-selling products, and the sales returned in full of "own" and
-- "company".
-- The totals of a month, given by any of its days. Without a month, or with one after the current
-- one, returns the current month, so that nobody reads future goals here.
-- A part that the caller cannot see is null. "own" is also null for owners and managers.
-- Security definer: sellers cannot read the sales of others. Returns only totals, goals, the names
-- of the sellers and of the products, and the calendar without the names of its dates.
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
  sees_products boolean := private.can(organization_id, 'view_top_products');
  today date;
  first_day date;
  next_month date;
begin
  if not (sees_own or sees_company or sees_ranking or sees_charts or sees_products) then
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
      select s.id, s.seller_id, s.sold_on as day, s.amount
      from public.sales s
      where s.organization_id = dashboard.organization_id
        and s.sold_on >= first_day and s.sold_on < next_month
        and s.canceled_at is null
    ),
    month_returns as (
      select r.id, s.seller_id, r.sale_id, r.returned_on as day, r.amount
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
    -- A product is in a sale only once, so counting lines counts sales. A product that came back
    -- leaves the month of its return, like the amounts.
    month_products as (
      select l.product_id, sum(l.count) as sale_count, sum(l.amount) as amount
      from (
        select i.product_id, 1 as count, i.price as amount
        from month_sales v
        join public.sale_items i
          on i.organization_id = dashboard.organization_id and i.sale_id = v.id
        union all
        select i.product_id, -1, -i.price
        from month_returns v
        join public.sale_return_items x
          on x.organization_id = dashboard.organization_id and x.return_id = v.id
        join public.sale_items i
          on i.organization_id = x.organization_id and i.id = x.sale_item_id
      ) l
      group by l.product_id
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
          'sale_count', t.sale_count, 'return_count', t.return_count,
          'full_return_count', t.full_return_count, 'goal', t.goal,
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
        'full_return_count', (select count(*) from full_returns),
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
      ) end,
      -- With the current names. The page chooses the first ones, by number of sales or by amount.
      'products', case when sees_products then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', p.name, 'sale_count', m.sale_count, 'amount', m.amount
        ) order by p.name), '[]')
        from month_products m
        join public.products p
          on p.organization_id = dashboard.organization_id and p.id = m.product_id
        where m.sale_count > 0 or m.amount > 0
      ) end
    )
  );
end;
$$;

-- TV mode --------------------------------------------------------------------

-- Same as in S5a, plus "above_zero" for each seller, and a number of sales that is never negative.
-- Without amounts, the answer has none, so nothing after this can show them.
create or replace function private.tv_numbers(
  org_id uuid, today date, with_ranking boolean, with_company boolean,
  with_amounts boolean, ranking_order public.tv_order
)
returns jsonb
language sql stable
set search_path = ''
as $$
  with month_sales as (
    select s.seller_id, s.sold_on as day, s.amount
    from public.sales s
    where s.organization_id = org_id and s.canceled_at is null
      and s.sold_on >= date_trunc('month', today)::date
      and s.sold_on < (date_trunc('month', today) + interval '1 month')::date
  ),
  month_returns as (
    select s.seller_id, r.sale_id, r.returned_on as day, r.amount
    from public.sale_returns r
    join public.sales s on s.organization_id = r.organization_id and s.id = r.sale_id
    where r.organization_id = org_id and r.canceled_at is null
      and r.returned_on >= date_trunc('month', today)::date
      and r.returned_on < (date_trunc('month', today) + interval '1 month')::date
  ),
  month_net as (
    select v.seller_id, v.day, v.amount from month_sales v
    union all
    select v.seller_id, v.day, -v.amount from month_returns v
  ),
  full_returns as (
    select s.seller_id
    from public.sales s
    join public.sale_returns r
      on r.organization_id = s.organization_id and r.sale_id = s.id and r.canceled_at is null
    where s.organization_id = org_id and s.id in (select v.sale_id from month_returns v)
    group by s.id
    having sum(r.amount) = s.amount
      and max(r.returned_on) < (date_trunc('month', today) + interval '1 month')::date
  ),
  -- The company is the row without a seller.
  totals as (
    select m.id as seller_id, m.display_name as name,
      (select coalesce(sum(n.amount), 0) from month_net n where n.seller_id = m.id) as net,
      (select coalesce(sum(n.amount), 0) from month_net n where n.seller_id = m.id and n.day < today) as net_before,
      (select count(*) from month_sales v where v.seller_id = m.id)
        - (select count(*) from full_returns f where f.seller_id = m.id) as sale_count
    from public.memberships m
    where with_ranking and m.organization_id = org_id and m.role = 'seller'
    union all
    select null, null,
      (select coalesce(sum(n.amount), 0) from month_net n),
      (select coalesce(sum(n.amount), 0) from month_net n where n.day < today),
      (select count(*) from month_sales) - (select count(*) from full_returns)
    where with_company
  ),
  goals as (
    select t.*, g.target_amount as goal, t.net - t.net_before as day_net,
      -- What is left, in equal parts. The first ones get the cents that remain, so today rounds up.
      case when l.today_works and t.net_before < g.target_amount
        then ceil((g.target_amount - t.net_before) * 100 / l.days) / 100
      end as day_goal
    from totals t
    cross join private.working_days_left(org_id, today) l
    left join public.goals g
      on g.organization_id = org_id and g.period = date_trunc('month', today)::date
      and g.seller_id is not distinct from t.seller_id
  ),
  ranked as (
    select g.*,
      case ranking_order
        when 'net' then g.net
        -- 40 decimals tell apart any two percentages of amounts with cents.
        when 'goal' then g.net::numeric(60, 40) / g.goal
        when 'sales' then g.sale_count
      end as value
    from goals g
  ),
  shown as (
    select r.seller_id, r.name, r.value,
      case when r.value is not null then rank() over (
        partition by r.seller_id is null order by r.value desc nulls last
      ) end as position,
      jsonb_build_object(
        -- Negative when only sales of earlier months were returned in full. The order uses that number.
        'sale_count', greatest(r.sale_count, 0),
        -- div drops the rest, so 100 means that the goal was reached.
        'month', case when r.goal is not null then jsonb_build_object(
          'percent', div(r.net * 10000, r.goal) / 100, 'reached', r.net >= r.goal
        ) end,
        'day', case when r.day_goal is not null then jsonb_build_object(
          'percent', div(r.day_net * 10000, r.day_goal) / 100, 'reached', r.day_net >= r.day_goal
        ) end
      ) || case when with_amounts then jsonb_build_object('amounts', jsonb_build_object(
        'net', r.net, 'goal', r.goal, 'day_net', r.day_net, 'day_goal', r.day_goal
      )) else '{}' end as numbers
    from ranked r
  )
  select jsonb_build_object(
    'day', today,
    'is_working_day', (select l.today_works from private.working_days_left(org_id, today) l),
    'company', (select s.numbers from shown s where s.seller_id is null),
    'ranking', case when with_ranking then (
      select coalesce(jsonb_agg(
        s.numbers || jsonb_build_object(
          'key', md5(s.seller_id::text), 'name', s.name, 'position', s.position,
          -- For the podium. Tells nothing about how much.
          'above_zero', coalesce(s.value > 0, false)
        )
        order by s.position nulls last, s.name collate "en-x-icu", s.seller_id
      ), '[]')
      from shown s where s.seller_id is not null
    ) end
  );
$$;
