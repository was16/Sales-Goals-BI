-- S3a: sales, returns and seller permissions.
-- Clients can only read these tables. Every write goes through a function that also logs it.

create type public.seller_permission as enum
  ('record_sales', 'cancel_sales', 'return_sales', 'view_goals', 'view_members');

-- Tables ---------------------------------------------------------------------

-- Not readable by clients: organizations has column grants (S2).
alter table public.organizations add column sale_count int not null default 0;

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number int not null check (number > 0),
  seller_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  occurred_at timestamptz not null default now(),
  -- The day in the organization's time zone when the sale was recorded. Never recalculated.
  sold_on date not null,
  canceled_at timestamptz,
  unique (organization_id, number),
  unique (organization_id, id),
  foreign key (organization_id, seller_id) references public.memberships (organization_id, id)
);

create index sales_organization_id_sold_on_idx on public.sales (organization_id, sold_on);

create table public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sale_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0 and amount <> 'NaN'),
  returned_at timestamptz not null default now(),
  returned_on date not null,
  canceled_at timestamptz,
  foreign key (organization_id, sale_id) references public.sales (organization_id, id)
);

create index sale_returns_organization_id_returned_on_idx
  on public.sale_returns (organization_id, returned_on);
create index sale_returns_organization_id_sale_id_idx
  on public.sale_returns (organization_id, sale_id);

-- One row per permission granted. Owners and managers have none: their role allows everything.
create table public.seller_permissions (
  -- No foreign key of its own to organizations: the one below already covers it, and with both the
  -- API would see two ways from memberships to organizations and refuse queries that join them.
  organization_id uuid not null,
  seller_id uuid not null,
  permission public.seller_permission not null,
  primary key (organization_id, seller_id, permission),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id) on delete cascade
);

-- Private helpers ------------------------------------------------------------

-- The day that `instant` belongs to in the time zone.
create function private.day_at(time_zone text, instant timestamptz)
returns date
language sql stable
set search_path = ''
as $$
  select (instant at time zone time_zone)::date;
$$;

-- True for owners and managers, and for sellers with the permission.
-- Security definer: reading memberships here must not trigger its own policy.
create function private.can(org_id uuid, needed public.seller_permission)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and (
        m.role >= 'manager'
        or exists (
          select 1
          from public.seller_permissions p
          where p.organization_id = m.organization_id
            and p.seller_id = m.id
            and p.permission = needed
        )
      )
  );
$$;

create function private.is_self(member_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.id = member_id and m.user_id = auth.uid()
  );
$$;

-- Like private.lock_organization, for functions that sellers can call too.
create function private.lock_organization_for(org_id uuid, needed public.seller_permission)
returns public.organizations
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations;
begin
  if not private.can(org_id, needed) then
    raise exception 'You do not have permission to do this' using errcode = '42501';
  end if;

  select o.* into org
  from public.organizations o
  where o.id = org_id
  for no key update;

  return org;
end;
$$;

create function private.check_amount(amount numeric)
returns void
language plpgsql immutable
set search_path = ''
as $$
begin
  -- The columns would round extra decimals instead of refusing them.
  if amount is null or amount = 'NaN' or amount <= 0
    or amount > 9999999999.99 or amount <> round(amount, 2) then
    raise exception 'Invalid amount' using errcode = 'SG005';
  end if;
end;
$$;

-- The sale, if the caller can act for its seller.
-- The error is the same for an unknown sale and for someone else's.
create function private.writable_sale(org_id uuid, sale_id uuid)
returns public.sales
language plpgsql stable security definer
set search_path = ''
as $$
declare
  sale public.sales;
begin
  select s.* into sale
  from public.sales s
  where s.organization_id = org_id
    and s.id = writable_sale.sale_id
    and (private.has_role(org_id, 'manager') or private.is_self(s.seller_id));

  if not found then
    raise exception 'Sale not found' using errcode = 'SG008';
  end if;

  return sale;
end;
$$;

create function private.grant_default_permissions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.seller_permissions (organization_id, seller_id, permission)
  values
    (new.organization_id, new.id, 'record_sales'),
    (new.organization_id, new.id, 'view_goals'),
    (new.organization_id, new.id, 'view_members');
  return null;
end;
$$;

create trigger grant_default_permissions
  after insert on public.memberships
  for each row when (new.role = 'seller')
  execute function private.grant_default_permissions();

-- The same defaults for the sellers that already exist.
insert into public.seller_permissions (organization_id, seller_id, permission)
select m.organization_id, m.id, d.permission
from public.memberships m
cross join unnest(
  array['record_sales', 'view_goals', 'view_members']::public.seller_permission[]
) as d (permission)
where m.role = 'seller';

-- API functions --------------------------------------------------------------
-- SG004 and SG005 as in S2. SG008: sale or return not found. SG009: already canceled.
-- SG010: the day is over. SG011: the sale has a return. SG012: too early for a return.
-- SG013: above the amount left.

-- Returns the number of the sale.
create function public.record_sale(organization_id uuid, amount numeric, seller_id uuid default null)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_for(organization_id, 'record_sales');
  credited_id uuid := record_sale.seller_id;
  caller public.memberships;
  sale public.sales;
begin
  select m.* into caller
  from public.memberships m
  where m.organization_id = org.id and m.user_id = auth.uid();

  if caller.role = 'seller' then
    if credited_id <> caller.id then
      raise exception 'You do not have permission to do this' using errcode = '42501';
    end if;
    credited_id := caller.id;
  elsif not exists (
    select 1
    from public.memberships m
    where m.id = credited_id and m.organization_id = org.id and m.role = 'seller'
  ) then
    raise exception 'Not a seller of this organization' using errcode = 'SG004';
  end if;

  perform private.check_amount(amount);

  update public.organizations o
  set sale_count = o.sale_count + 1
  where o.id = org.id
  returning o.sale_count into org.sale_count;

  insert into public.sales (organization_id, number, seller_id, amount, sold_on)
  values (org.id, org.sale_count, credited_id, amount, private.day_at(org.time_zone, now()))
  returning * into sale;

  perform private.write_audit(org.id, 'sale.recorded', 'sale', sale.id, jsonb_build_object(
    'number', sale.number,
    'seller_id', sale.seller_id,
    'day', sale.sold_on,
    'currency', org.currency,
    'amount', sale.amount
  ));

  return sale.number;
end;
$$;

create function public.cancel_sale(organization_id uuid, sale_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_for(organization_id, 'cancel_sales');
  sale public.sales := private.writable_sale(org.id, sale_id);
begin
  if sale.canceled_at is not null then
    raise exception 'Already canceled' using errcode = 'SG009';
  end if;

  if sale.sold_on < private.day_at(org.time_zone, now()) then
    raise exception 'The day of the sale is over' using errcode = 'SG010';
  end if;

  -- Only possible after a time zone change that brings the day of the sale back.
  if exists (
    select 1
    from public.sale_returns r
    where r.organization_id = org.id and r.sale_id = sale.id and r.canceled_at is null
  ) then
    raise exception 'The sale has a return' using errcode = 'SG011';
  end if;

  update public.sales s set canceled_at = now() where s.id = sale.id;

  perform private.write_audit(org.id, 'sale.canceled', 'sale', sale.id, jsonb_build_object(
    'number', sale.number,
    'seller_id', sale.seller_id,
    'day', sale.sold_on,
    'currency', org.currency,
    'amount', sale.amount
  ));
end;
$$;

create function public.return_sale(organization_id uuid, sale_id uuid, amount numeric)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_for(organization_id, 'return_sales');
  sale public.sales := private.writable_sale(org.id, sale_id);
  today date := private.day_at(org.time_zone, now());
  returned numeric;
  return_id uuid;
begin
  if sale.canceled_at is not null then
    raise exception 'The sale is canceled' using errcode = 'SG009';
  end if;

  if sale.sold_on >= today then
    raise exception 'Returns start on the day after the sale' using errcode = 'SG012';
  end if;

  perform private.check_amount(amount);

  -- The sum of no rows is null, which would skip the check below.
  select coalesce(sum(r.amount), 0) into returned
  from public.sale_returns r
  where r.organization_id = org.id and r.sale_id = sale.id and r.canceled_at is null;

  if amount > sale.amount - returned then
    raise exception 'The return is above the amount left' using errcode = 'SG013';
  end if;

  insert into public.sale_returns (organization_id, sale_id, amount, returned_on)
  values (org.id, sale.id, amount, today)
  returning id into return_id;

  perform private.write_audit(org.id, 'return.recorded', 'sale_return', return_id, jsonb_build_object(
    'sale_number', sale.number,
    'seller_id', sale.seller_id,
    'day', today,
    'currency', org.currency,
    'amount', amount
  ));
end;
$$;

create function public.cancel_return(organization_id uuid, return_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_for(organization_id, 'return_sales');
  sale_return public.sale_returns;
  sale public.sales;
begin
  select r.* into sale_return
  from public.sale_returns r
  where r.organization_id = org.id and r.id = cancel_return.return_id;

  -- Raises SG008 for an unknown return too, because its sale is then null.
  sale := private.writable_sale(org.id, sale_return.sale_id);

  if sale_return.canceled_at is not null then
    raise exception 'Already canceled' using errcode = 'SG009';
  end if;

  if sale_return.returned_on < private.day_at(org.time_zone, now()) then
    raise exception 'The day of the return is over' using errcode = 'SG010';
  end if;

  update public.sale_returns r set canceled_at = now() where r.id = sale_return.id;

  perform private.write_audit(
    org.id, 'return.canceled', 'sale_return', sale_return.id,
    jsonb_build_object(
      'sale_number', sale.number,
      'seller_id', sale.seller_id,
      'day', sale_return.returned_on,
      'currency', org.currency,
      'amount', sale_return.amount
    )
  );
end;
$$;

-- Replaces all the permissions of a seller.
create function public.set_seller_permissions(
  organization_id uuid,
  seller_id uuid,
  permissions public.seller_permission[]
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  old_permissions public.seller_permission[];
  new_permissions public.seller_permission[];
begin
  if not exists (
    select 1
    from public.memberships m
    where m.id = set_seller_permissions.seller_id
      and m.organization_id = org.id
      and m.role = 'seller'
  ) then
    raise exception 'Not a seller of this organization' using errcode = 'SG004';
  end if;

  if permissions is null or array_position(permissions, null) is not null then
    raise exception 'Permissions cannot be null' using errcode = '22004';
  end if;

  old_permissions := array(
    select p.permission
    from public.seller_permissions p
    where p.organization_id = org.id and p.seller_id = set_seller_permissions.seller_id
    order by p.permission
  );
  -- Without repeated values, and in the same order as the old ones.
  new_permissions := array(
    select distinct p.permission from unnest(permissions) as p (permission) order by p.permission
  );
  if new_permissions = old_permissions then
    return;
  end if;

  delete from public.seller_permissions p
  where p.organization_id = org.id and p.seller_id = set_seller_permissions.seller_id;

  insert into public.seller_permissions (organization_id, seller_id, permission)
  select org.id, set_seller_permissions.seller_id, p.permission
  from unnest(new_permissions) as p (permission);

  perform private.write_audit(
    org.id, 'permissions.changed', 'membership', set_seller_permissions.seller_id,
    jsonb_build_object('old', old_permissions, 'new', new_permissions)
  );
end;
$$;

-- Today in the organization's time zone, or null for non-members.
-- Security definer: members cannot read the time zone.
create function public.current_day(organization_id uuid)
returns date
language sql stable security definer
set search_path = ''
as $$
  select private.day_at(o.time_zone, now())
  from public.organizations o
  where o.id = current_day.organization_id and private.is_member(o.id);
$$;

-- Sales minus returns of a month, given by its first day.
-- Security invoker, so that the policies limit a seller to their own rows.
create function public.sales_total(organization_id uuid, month date)
returns numeric
language sql stable security invoker
set search_path = ''
as $$
  select
    coalesce((
      select sum(s.amount)
      from public.sales s
      where s.organization_id = sales_total.organization_id
        and s.sold_on >= sales_total.month
        and s.sold_on < sales_total.month + interval '1 month'
        and s.canceled_at is null
    ), 0)
    - coalesce((
      select sum(r.amount)
      from public.sale_returns r
      where r.organization_id = sales_total.organization_id
        and r.returned_on >= sales_total.month
        and r.returned_on < sales_total.month + interval '1 month'
        and r.canceled_at is null
    ), 0);
$$;

-- Same as in S2, but sales lock the currency too. They are never deleted, so the first one locks
-- it for good, even if it is canceled.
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

  update public.organizations o
  set currency = set_currency.currency
  where o.id = org.id;

  perform private.write_audit(
    org.id, 'organization.currency_changed', 'organization', org.id,
    jsonb_build_object('old', org.currency, 'new', set_currency.currency)
  );
end;
$$;

-- Privileges -----------------------------------------------------------------

revoke all on public.sales, public.sale_returns, public.seller_permissions
  from public, anon, authenticated;
grant select on public.sales, public.sale_returns, public.seller_permissions to authenticated;

revoke execute on function
  private.day_at(text, timestamptz),
  private.can(uuid, public.seller_permission),
  private.is_self(uuid),
  private.lock_organization_for(uuid, public.seller_permission),
  private.check_amount(numeric),
  private.writable_sale(uuid, uuid),
  private.grant_default_permissions(),
  public.record_sale(uuid, numeric, uuid),
  public.cancel_sale(uuid, uuid),
  public.return_sale(uuid, uuid, numeric),
  public.cancel_return(uuid, uuid),
  public.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  public.current_day(uuid),
  public.sales_total(uuid, date)
  from public, anon, authenticated;
grant execute on function
  -- Used by the policies.
  private.can(uuid, public.seller_permission),
  private.is_self(uuid),
  public.record_sale(uuid, numeric, uuid),
  public.cancel_sale(uuid, uuid),
  public.return_sale(uuid, uuid, numeric),
  public.cancel_return(uuid, uuid),
  public.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  public.current_day(uuid),
  public.sales_total(uuid, date)
  to authenticated;

-- Policies -------------------------------------------------------------------

alter table public.sales enable row level security;
alter table public.sale_returns enable row level security;
alter table public.seller_permissions enable row level security;

create policy "Owners and managers read all sales, sellers their own"
  on public.sales for select to authenticated
  using (private.has_role(organization_id, 'manager') or private.is_self(seller_id));

-- The subquery goes through the policy above.
create policy "Members read returns of the sales they can read"
  on public.sale_returns for select to authenticated
  using (exists (
    select 1 from public.sales s
    where s.organization_id = sale_returns.organization_id and s.id = sale_returns.sale_id
  ));

create policy "Owners and managers read all permissions, sellers their own"
  on public.seller_permissions for select to authenticated
  using (private.has_role(organization_id, 'manager') or private.is_self(seller_id));

drop policy "Members read goals of their organization" on public.goals;
create policy "Members with permission read goals"
  on public.goals for select to authenticated
  using (private.can(organization_id, 'view_goals'));

drop policy "Members read memberships of their organization" on public.memberships;
create policy "Members read memberships they have permission to see"
  on public.memberships for select to authenticated
  using (
    -- Always their own, which tells the app the organizations and roles of the user.
    user_id = (select auth.uid())
    or private.can(organization_id, 'view_members')
    -- The Goals page shows the names of the sellers.
    or (role = 'seller' and private.can(organization_id, 'view_goals'))
  );
