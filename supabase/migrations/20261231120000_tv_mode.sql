-- S5a: TV mode. Its settings and secret link, its numbers, and the announcements of changes.
-- Clients can only read the settings. Every write goes through a function that also logs it.

-- Tables ---------------------------------------------------------------------

create type public.tv_order as enum ('goal', 'net', 'sales');

create table public.tv_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  show_ranking boolean not null default true,
  show_company boolean not null default true,
  show_amounts boolean not null default false,
  ranking_order public.tv_order not null default 'goal',
  -- The name of the Realtime channel. Random, so that only open pages know it.
  channel uuid not null default gen_random_uuid(),
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  link_created_at timestamptz,
  last_refusal_at timestamptz,
  constraint tv_settings_show_something check (show_ranking or show_company),
  constraint tv_settings_link_has_a_date check ((token_hash is null) = (link_created_at is null))
);

-- A trigger, so that an organization created in any way has settings.
create function private.create_tv_settings()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.tv_settings (organization_id) values (new.id);
  return null;
end;
$$;

create trigger create_tv_settings
  after insert on public.organizations
  for each row execute function private.create_tv_settings();

insert into public.tv_settings (organization_id)
select o.id from public.organizations o;

-- An attempt to get hidden amounts comes from a link, which has no user and no id.
alter table public.audit_log
  drop constraint audit_log_has_an_author,
  add constraint audit_log_has_an_author check (
    actor_id is not null or payload ? 'token_id' or action = 'tv.amounts_refused'
  );

-- The numbers ----------------------------------------------------------------
-- The same rules as src/server/dashboard/view.ts. Here too, because only the database can refuse
-- amounts to a direct call and still say how far each goal is.

-- The working days of the month from today on, and whether today is one.
create function private.working_days_left(org_id uuid, today date)
returns table (today_works boolean, days int)
language sql stable
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(today, date_trunc('month', today) + interval '1 month - 1 day', interval '1 day') d
  ),
  working as (
    select d.day
    from days d
    where coalesce(
      (select c.kind = 'work_day' from public.calendar_dates c
       where c.organization_id = org_id and c.effective_until is null and not c.repeats and c.day = d.day),
      (select false from public.calendar_dates c
       where c.organization_id = org_id and c.effective_until is null and c.repeats and c.day <= d.day
         and extract(month from c.day) = extract(month from d.day)
         and extract(day from c.day) = extract(day from d.day)),
      (select extract(isodow from d.day) = any (w.weekdays) from public.work_weeks w
       where w.organization_id = org_id order by w.effective_from desc limit 1)
    )
  )
  select coalesce(bool_or(w.day = today), false), count(*)::int from working w;
$$;

-- What TV mode shows. Without amounts, the answer has none, so nothing after this can show them.
create function private.tv_numbers(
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
    select r.seller_id, r.name,
      case when r.value is not null then rank() over (
        partition by r.seller_id is null order by r.value desc nulls last
      ) end as position,
      jsonb_build_object(
        'sale_count', r.sale_count,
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
        s.numbers || jsonb_build_object('key', md5(s.seller_id::text), 'name', s.name, 'position', s.position)
        order by s.position nulls last, s.name collate "en-x-icu", s.seller_id
      ), '[]')
      from shown s where s.seller_id is not null
    ) end
  );
$$;

-- API functions --------------------------------------------------------------
-- SG026: nothing to show.

create function public.set_tv_settings(
  organization_id uuid,
  show_ranking boolean,
  show_company boolean,
  show_amounts boolean,
  ranking_order public.tv_order
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  old_values jsonb;
  new_values jsonb := jsonb_build_object(
    'show_ranking', set_tv_settings.show_ranking,
    'show_company', set_tv_settings.show_company,
    'show_amounts', set_tv_settings.show_amounts,
    'ranking_order', set_tv_settings.ranking_order
  );
begin
  if (set_tv_settings.show_ranking or set_tv_settings.show_company) is not true then
    raise exception 'Show the ranking, the company, or both' using errcode = 'SG026';
  end if;

  select jsonb_build_object(
    'show_ranking', s.show_ranking,
    'show_company', s.show_company,
    'show_amounts', s.show_amounts,
    'ranking_order', s.ranking_order
  ) into old_values
  from public.tv_settings s
  where s.organization_id = org.id;
  if new_values = old_values then
    return;
  end if;

  update public.tv_settings s
  set show_ranking = set_tv_settings.show_ranking,
    show_company = set_tv_settings.show_company,
    show_amounts = set_tv_settings.show_amounts,
    ranking_order = set_tv_settings.ranking_order
  where s.organization_id = org.id;

  perform private.write_audit(org.id, 'tv.settings_changed', 'tv_settings', org.id,
    jsonb_build_object('old', old_values, 'new', new_values));
end;
$$;

-- Ends the previous link, if there is one.
create function public.create_tv_link(organization_id uuid, token_hash text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  replaced boolean;
begin
  select s.token_hash is not null into replaced
  from public.tv_settings s
  where s.organization_id = org.id;

  update public.tv_settings s
  set token_hash = create_tv_link.token_hash,
    link_created_at = now(),
    channel = gen_random_uuid(),
    last_refusal_at = null
  where s.organization_id = org.id;

  perform private.write_audit(org.id, 'tv.link_created', 'tv_settings', org.id,
    jsonb_build_object('replaced', replaced));
end;
$$;

-- Without a link, does nothing.
create function public.end_tv_link(organization_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
begin
  update public.tv_settings s
  set token_hash = null, link_created_at = null, channel = gen_random_uuid()
  where s.organization_id = org.id and s.token_hash is not null;

  if found then
    perform private.write_audit(org.id, 'tv.link_ended', 'tv_settings', org.id, '{}');
  end if;
end;
$$;

-- TV mode for members. A part that the caller cannot see is null.
-- Security definer: sellers cannot read the sales of others.
create function public.tv(organization_id uuid, amounts boolean, ranking_order public.tv_order)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  sees_ranking boolean := private.can(organization_id, 'view_ranking');
  sees_company boolean := private.can(organization_id, 'view_company_progress');
  with_amounts boolean := coalesce(tv.amounts, false);
begin
  if not (sees_ranking or sees_company) then
    raise exception 'You do not have permission to do this' using errcode = '42501';
  end if;

  return (
    select private.tv_numbers(
      o.id, private.day_at(o.time_zone, now()),
      sees_ranking, sees_company, with_amounts, tv.ranking_order
    ) || jsonb_build_object(
      'organization', o.name,
      'channel', s.channel,
      'ranking_order', tv.ranking_order,
      'amounts', with_amounts,
      'currency', case when with_amounts then o.currency end
    )
    from public.organizations o
    join public.tv_settings s on s.organization_id = o.id
    where o.id = tv.organization_id
  );
end;
$$;

-- TV mode for the secret link. Like record_webhook_sale, open to signed-out callers: the token
-- takes the place of the user, so it is checked before anything else.
-- The settings decide what the caller gets. Asking for amounts that are off is refused and logged.
create function public.tv_by_link(token text, amounts boolean default false)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  settings public.tv_settings;
begin
  select s.* into settings
  from public.tv_settings s
  where s.token_hash = private.hash_token(tv_by_link.token);

  if not found then
    return jsonb_build_object('status', 'unknown');
  end if;

  if coalesce(tv_by_link.amounts, false) and not settings.show_amounts then
    -- Returned, not raised: an exception would undo the record.
    update public.tv_settings s
    set last_refusal_at = now()
    where s.organization_id = settings.organization_id
      and (s.last_refusal_at is null or s.last_refusal_at <= now() - interval '1 minute');
    if found then
      perform private.write_audit(settings.organization_id, 'tv.amounts_refused', 'tv_settings',
        settings.organization_id, '{}');
    end if;
    return jsonb_build_object('status', 'refused');
  end if;

  return (
    select private.tv_numbers(
      o.id, private.day_at(o.time_zone, now()),
      settings.show_ranking, settings.show_company, settings.show_amounts, settings.ranking_order
    ) || jsonb_build_object(
      'status', 'ok',
      'organization', o.name,
      'channel', settings.channel,
      'ranking_order', settings.ranking_order,
      'amounts', settings.show_amounts,
      'currency', case when settings.show_amounts then o.currency end
    )
    from public.organizations o
    where o.id = settings.organization_id
  );
end;
$$;

-- Announcements --------------------------------------------------------------
-- Tell the open pages that something changed, without saying what. They ask for the numbers again.

-- Only sends, so that the tests can replace it. The message is empty, so the channel is public.
create function private.send_to_tv(channel uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'tv:' || channel::text, false);
end;
$$;

-- Once per transaction and organization. A failure never undoes the change.
create function private.announce(org_id uuid, channel uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  announced text := coalesce(current_setting('app.tv_announced', true), '');
begin
  if strpos(announced, org_id::text) > 0 then
    return;
  end if;
  perform set_config('app.tv_announced', announced || org_id::text, true);
  perform private.send_to_tv(channel);
exception when others then
  raise warning 'The TV was not told about a change: %', sqlstate;
end;
$$;

-- For the tables with organization_id.
create function private.announce_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  org_id uuid;
  tv_channel uuid;
begin
  if tg_op = 'DELETE' then
    org_id := old.organization_id;
  else
    org_id := new.organization_id;
  end if;

  select s.channel into tv_channel
  from public.tv_settings s
  where s.organization_id = org_id;
  -- Without settings, the organization itself is being deleted.
  if found then
    perform private.announce(org_id, tv_channel);
  end if;
  return null;
end;
$$;

create trigger announce_change
  after insert or update or delete on public.sales
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.sale_returns
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.goals
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.work_weeks
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.calendar_dates
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.memberships
  for each row execute function private.announce_change();
create trigger announce_change
  after insert or update or delete on public.seller_permissions
  for each row execute function private.announce_change();

create function private.announce_time_zone()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.announce(s.organization_id, s.channel)
  from public.tv_settings s
  where s.organization_id = new.id;
  return null;
end;
$$;

-- Only the time zone, because every sale updates sale_count in this table.
create trigger announce_time_zone
  after update of time_zone on public.organizations
  for each row when (old.time_zone is distinct from new.time_zone)
  execute function private.announce_time_zone();

-- To the old channel, where the open pages still are.
create function private.announce_tv_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.announce(old.organization_id, old.channel);
  return null;
end;
$$;

-- Without last_refusal_at: an attempt changes nothing that the pages show.
create trigger announce_tv_change
  after update of show_ranking, show_company, show_amounts, ranking_order, token_hash
  on public.tv_settings
  for each row execute function private.announce_tv_change();

-- Privileges -----------------------------------------------------------------

revoke all on public.tv_settings from public, anon, authenticated;
-- Every column except token_hash, channel and last_refusal_at.
grant select
  (organization_id, show_ranking, show_company, show_amounts, ranking_order, link_created_at)
  on public.tv_settings to authenticated;

revoke execute on function
  private.create_tv_settings(),
  private.working_days_left(uuid, date),
  private.tv_numbers(uuid, date, boolean, boolean, boolean, public.tv_order),
  private.send_to_tv(uuid),
  private.announce(uuid, uuid),
  private.announce_change(),
  private.announce_time_zone(),
  private.announce_tv_change(),
  public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  public.create_tv_link(uuid, text),
  public.end_tv_link(uuid),
  public.tv(uuid, boolean, public.tv_order),
  public.tv_by_link(text, boolean)
  from public, anon, authenticated;
grant execute on function
  public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  public.create_tv_link(uuid, text),
  public.end_tv_link(uuid),
  public.tv(uuid, boolean, public.tv_order)
  to authenticated;
grant execute on function public.tv_by_link(text, boolean) to anon, authenticated;

-- Policies -------------------------------------------------------------------

alter table public.tv_settings enable row level security;

create policy "Owners and managers read the settings of the TV"
  on public.tv_settings for select to authenticated
  using (private.has_role(organization_id, 'manager'));
