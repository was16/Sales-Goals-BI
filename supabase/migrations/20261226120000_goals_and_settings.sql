-- S2: organization settings, monthly goals and the audit log.
-- Clients can only read these tables. Every write goes through a function that also logs it.

-- Settings -------------------------------------------------------------------

create type public.currency_code as enum ('USD', 'BRL', 'EUR');

-- The defaults only fill existing rows; new rows must state both values.
alter table public.organizations
  add column currency public.currency_code not null default 'USD',
  add column time_zone text not null default 'UTC';
alter table public.organizations
  alter column currency drop default,
  alter column time_zone drop default;

-- Tables ---------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period date not null check (isfinite(period) and extract(day from period) = 1),
  -- Null for the company goal.
  seller_id uuid,
  -- Postgres treats NaN as greater than any number, so it needs its own check.
  target_amount numeric(12, 2) not null check (target_amount > 0 and target_amount <> 'NaN'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- "Nulls not distinct" also limits the company goal to one per month.
  unique nulls not distinct (organization_id, period, seller_id),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id)
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid not null references auth.users (id),
  action text not null,
  entity text not null,
  entity_id uuid not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index audit_log_organization_id_created_at_idx
  on public.audit_log (organization_id, created_at desc);

-- Private helpers ------------------------------------------------------------

create function private.is_time_zone(name text)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1
    from pg_catalog.pg_timezone_names z
    where z.name = is_time_zone.name
  );
$$;

-- First day of the month that `instant` belongs to in the time zone.
create function private.month_at(time_zone text, instant timestamptz)
returns date
language sql stable
set search_path = ''
as $$
  select date_trunc('month', instant at time zone time_zone)::date;
$$;

-- Returns and locks the organization, so that writes to its goals and settings run one at a time.
-- The error is the same for a seller, a non-member and an unknown id.
create function private.lock_organization(org_id uuid)
returns public.organizations
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations;
begin
  if not private.has_role(org_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  select o.* into org
  from public.organizations o
  where o.id = org_id
  -- Does not block inserts that only reference the organization, such as invitations.
  for no key update;

  return org;
end;
$$;

create function private.write_audit(
  org_id uuid,
  action text,
  entity text,
  entity_id uuid,
  payload jsonb
)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.audit_log (organization_id, actor_id, action, entity, entity_id, payload)
  values (
    org_id,
    auth.uid(),
    write_audit.action,
    write_audit.entity,
    write_audit.entity_id,
    write_audit.payload
  );
$$;

-- API functions --------------------------------------------------------------
-- SG003: the month is closed. SG004: not a seller of the organization. SG005: invalid amount.
-- SG006: the currency is locked. SG007: unknown time zone.

create function public.set_goal(
  organization_id uuid,
  period date,
  amount numeric,
  seller_id uuid default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  goal_id uuid;
  old_amount numeric;
  action text;
begin
  if set_goal.period < private.month_at(org.time_zone, now()) then
    raise exception 'The month is closed' using errcode = 'SG003';
  end if;

  if set_goal.seller_id is not null and not exists (
    select 1
    from public.memberships m
    where m.id = set_goal.seller_id
      and m.organization_id = org.id
      and m.role = 'seller'
  ) then
    raise exception 'Not a seller of this organization' using errcode = 'SG004';
  end if;

  -- The column would round extra decimals instead of refusing them.
  if amount is null or amount = 'NaN' or amount <= 0
    or amount > 9999999999.99 or amount <> round(amount, 2) then
    raise exception 'Invalid amount' using errcode = 'SG005';
  end if;

  select g.id, g.target_amount into goal_id, old_amount
  from public.goals g
  where g.organization_id = org.id
    and g.period = set_goal.period
    and g.seller_id is not distinct from set_goal.seller_id;

  if not found then
    insert into public.goals (organization_id, period, seller_id, target_amount)
    values (org.id, set_goal.period, set_goal.seller_id, amount)
    returning id into goal_id;
    action := 'goal.created';
  elsif old_amount = amount then
    return;
  else
    update public.goals g
    set target_amount = amount, updated_at = now()
    where g.id = goal_id;
    action := 'goal.updated';
  end if;

  perform private.write_audit(org.id, action, 'goal', goal_id, jsonb_build_object(
    'period', set_goal.period,
    'seller_id', set_goal.seller_id,
    'currency', org.currency,
    'old_amount', old_amount,
    'new_amount', amount
  ));
end;
$$;

-- Removing a goal that does not exist does nothing.
create function public.remove_goal(organization_id uuid, period date, seller_id uuid default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  goal_id uuid;
  old_amount numeric;
begin
  if remove_goal.period < private.month_at(org.time_zone, now()) then
    raise exception 'The month is closed' using errcode = 'SG003';
  end if;

  delete from public.goals g
  where g.organization_id = org.id
    and g.period = remove_goal.period
    and g.seller_id is not distinct from remove_goal.seller_id
  returning g.id, g.target_amount into goal_id, old_amount;

  if found then
    perform private.write_audit(org.id, 'goal.removed', 'goal', goal_id, jsonb_build_object(
      'period', remove_goal.period,
      'seller_id', remove_goal.seller_id,
      'currency', org.currency,
      'old_amount', old_amount,
      'new_amount', null
    ));
  end if;
end;
$$;

create function public.set_currency(organization_id uuid, currency public.currency_code)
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

  -- Amounts are never converted, so the currency of existing goals cannot change.
  if exists (select 1 from public.goals g where g.organization_id = org.id) then
    raise exception 'The currency cannot change while there are goals' using errcode = 'SG006';
  end if;

  update public.organizations o
  set currency = set_currency.currency
  where o.id = org.id;

  perform private.write_audit(
    org.id, 'organization.currency_changed', 'organization', org.id,
    jsonb_build_object('old', org.currency, 'new', set_currency.currency)
  );
end;
$$;

create function public.set_time_zone(organization_id uuid, time_zone text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
begin
  if set_time_zone.time_zone = org.time_zone then
    return;
  end if;

  if not private.is_time_zone(set_time_zone.time_zone) then
    raise exception 'Unknown time zone' using errcode = 'SG007';
  end if;

  update public.organizations o
  set time_zone = set_time_zone.time_zone
  where o.id = org.id;

  perform private.write_audit(
    org.id, 'organization.time_zone_changed', 'organization', org.id,
    jsonb_build_object('old', org.time_zone, 'new', set_time_zone.time_zone)
  );
end;
$$;

-- Dropped rather than overloaded, so that nobody can create an organization without settings.
drop function public.create_organization(text, text);

create function public.create_organization(
  name text,
  display_name text,
  currency public.currency_code,
  time_zone text
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  org_id uuid;
begin
  if not private.is_time_zone(create_organization.time_zone) then
    raise exception 'Unknown time zone' using errcode = 'SG007';
  end if;

  insert into public.organizations (name, currency, time_zone)
  values (
    btrim(create_organization.name),
    create_organization.currency,
    create_organization.time_zone
  )
  returning id into org_id;

  insert into public.memberships (organization_id, user_id, role, display_name)
  values (org_id, auth.uid(), 'owner', btrim(create_organization.display_name));

  return org_id;
end;
$$;

-- The organization's current month, or null for non-members.
-- Security definer: members cannot read the time zone.
create function public.current_month(organization_id uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select private.month_at(o.time_zone, now())
  from public.organizations o
  where o.id = current_month.organization_id and private.is_member(o.id);
$$;

create function public.get_time_zone(organization_id uuid)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.has_role(organization_id, 'manager') then
    -- Same message as private.lock_organization.
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  return (select o.time_zone from public.organizations o where o.id = get_time_zone.organization_id);
end;
$$;

-- Privileges -----------------------------------------------------------------

-- Every column except time_zone, which only owners and managers get, through get_time_zone.
revoke select on public.organizations from authenticated;
grant select (id, name, created_at, currency) on public.organizations to authenticated;

revoke all on public.goals, public.audit_log from public, anon, authenticated;
grant select on public.goals, public.audit_log to authenticated;

revoke execute on function
  private.is_time_zone(text),
  private.month_at(text, timestamptz),
  private.lock_organization(uuid),
  private.write_audit(uuid, text, text, uuid, jsonb),
  public.set_goal(uuid, date, numeric, uuid),
  public.remove_goal(uuid, date, uuid),
  public.set_currency(uuid, public.currency_code),
  public.set_time_zone(uuid, text),
  public.create_organization(text, text, public.currency_code, text),
  public.current_month(uuid),
  public.get_time_zone(uuid)
  from public, anon, authenticated;
grant execute on function
  public.set_goal(uuid, date, numeric, uuid),
  public.remove_goal(uuid, date, uuid),
  public.set_currency(uuid, public.currency_code),
  public.set_time_zone(uuid, text),
  public.create_organization(text, text, public.currency_code, text),
  public.current_month(uuid),
  public.get_time_zone(uuid)
  to authenticated;

-- Policies -------------------------------------------------------------------

alter table public.goals enable row level security;
alter table public.audit_log enable row level security;

create policy "Members read goals of their organization"
  on public.goals for select to authenticated
  using (private.is_member(organization_id));

create policy "Owners and managers read the audit log"
  on public.audit_log for select to authenticated
  using (private.has_role(organization_id, 'manager'));
