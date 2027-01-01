-- V4: details of the company, the goals of a month saved together, the end of two permissions, and
-- the audit by days.

-- The two permissions end -----------------------------------------------------
-- The pages that they opened are now in Settings, where sellers do not go. A value cannot leave an
-- enum, so a check refuses them.

delete from public.seller_permissions where permission in ('view_goals', 'view_members');
alter table public.seller_permissions add constraint seller_permissions_not_ended
  check (permission not in ('view_goals', 'view_members'));

-- Same as before, without the two.
create or replace function private.grant_default_permissions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.seller_permissions (organization_id, seller_id, permission)
  values
    (new.organization_id, new.id, 'record_sales'),
    (new.organization_id, new.id, 'view_own_progress'),
    (new.organization_id, new.id, 'view_company_progress'),
    (new.organization_id, new.id, 'view_ranking'),
    (new.organization_id, new.id, 'view_charts'),
    (new.organization_id, new.id, 'view_top_products');
  return null;
end;
$$;

drop policy "Members with permission read goals" on public.goals;
create policy "Owners and managers read goals"
  on public.goals for select to authenticated
  using (private.has_role(organization_id, 'manager'));

drop policy "Members read memberships they have permission to see" on public.memberships;
-- Their own tells the app the organizations and roles of the user.
create policy "Owners and managers read memberships, everyone their own"
  on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(organization_id, 'manager'));

-- Details of the company ------------------------------------------------------
-- Without a grant, so only get_company_details gives them.

alter table public.organizations
  add column legal_name text
    check (btrim(legal_name) = legal_name and char_length(legal_name) between 1 and 120),
  add column tax_id text
    check (btrim(tax_id) = tax_id and char_length(tax_id) between 1 and 40),
  add column email text
    check (
      btrim(email) = email and char_length(email) <= 254
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    ),
  add column phone text
    check (
      btrim(phone) = phone and char_length(phone) <= 30
      and phone ~ '^[0-9+(). -]*$' and phone ~ '[0-9]'
    ),
  add column website text
    check (
      btrim(website) = website and char_length(website) <= 200
      and website ~* '^https?://[^[:space:]]+$'
    );

create function public.get_company_details(organization_id uuid)
returns table (
  name text, legal_name text, tax_id text, email text, phone text, website text
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not private.has_role(get_company_details.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  return query
  select o.name, o.legal_name, o.tax_id, o.email, o.phone, o.website
  from public.organizations o
  where o.id = get_company_details.organization_id;
end;
$$;

-- SG043: a detail that is not valid. An empty text clears a detail, but not the name.
create function public.set_company_details(
  organization_id uuid,
  name text,
  legal_name text,
  tax_id text,
  email text,
  phone text,
  website text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  saved public.organizations;
  old_details jsonb;
  new_details jsonb;
  changes jsonb;
begin
  begin
    update public.organizations o
    set name = btrim(set_company_details.name),
      legal_name = nullif(btrim(set_company_details.legal_name), ''),
      tax_id = nullif(btrim(set_company_details.tax_id), ''),
      email = nullif(btrim(set_company_details.email), ''),
      phone = nullif(btrim(set_company_details.phone), ''),
      website = nullif(btrim(set_company_details.website), '')
    where o.id = org.id
    returning o.* into saved;
  exception when check_violation or not_null_violation then
    raise exception 'Invalid company details' using errcode = 'SG043';
  end;

  old_details := jsonb_build_object(
    'name', org.name, 'legal_name', org.legal_name, 'tax_id', org.tax_id,
    'email', org.email, 'phone', org.phone, 'website', org.website
  );
  new_details := jsonb_build_object(
    'name', saved.name, 'legal_name', saved.legal_name, 'tax_id', saved.tax_id,
    'email', saved.email, 'phone', saved.phone, 'website', saved.website
  );

  -- Null when nothing changed.
  select jsonb_build_object(
    'old', jsonb_object_agg(d.key, d.value),
    'new', jsonb_object_agg(d.key, new_details -> d.key)
  ) into changes
  from jsonb_each(old_details) d
  where d.value <> new_details -> d.key
  having count(*) > 0;

  if changes is not null then
    perform private.write_audit(
      org.id, 'organization.details_changed', 'organization', org.id, changes
    );
  end if;
end;
$$;

-- The TV shows the name, so an open one hears about a new name too. The function keeps its name, and
-- now serves both: it tells the TV that something of the organization changed.
drop trigger announce_time_zone on public.organizations;
-- Not every update, because each sale changes sale_count in this table.
create trigger announce_organization
  after update of time_zone, name on public.organizations
  for each row when (old.time_zone is distinct from new.time_zone or old.name is distinct from new.name)
  execute function private.announce_time_zone();

-- Goals -----------------------------------------------------------------------
-- One goal at a time would be a way around the rule of the total.

drop function public.set_goal(uuid, date, numeric, uuid);
drop function public.remove_goal(uuid, date, uuid);

-- Changes goals of one month, all or none of them. changes is a list like
--   [{"seller_id": null, "amount": 100000.00}, {"seller_id": "…", "amount": null}]
-- where a null seller is the company, and a null amount removes the goal.
-- SG003: the month is closed. SG004: not a seller of the organization. SG005: invalid amount.
-- SG042: the sellers end below the company. The detail says by how much.
create function public.set_goals(organization_id uuid, period date, changes jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  change record;
  goal_id uuid;
  old_amount numeric;
  action text;
  missing numeric;
begin
  -- Before everything else, because removing a goal would not reach the check of the table.
  if set_goals.period is null or not isfinite(set_goals.period)
    or extract(day from set_goals.period) <> 1 then
    raise exception 'The period must be the first day of a month' using errcode = '22023';
  end if;

  if set_goals.period < private.month_at(org.time_zone, now()) then
    raise exception 'The month is closed' using errcode = 'SG003';
  end if;

  if jsonb_typeof(changes) is distinct from 'array' then
    raise exception 'The changes must be a list' using errcode = '22023';
  end if;
  -- Without the keys, an empty object would remove the goal of the company.
  if exists (
    select 1 from jsonb_array_elements(changes) as c (item)
    where jsonb_typeof(c.item) <> 'object' or not c.item ?& array['seller_id', 'amount']
  ) then
    raise exception 'Each change needs seller_id and amount' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(changes) as c (item)
    group by (c.item ->> 'seller_id')::uuid
    having count(*) > 1
  ) then
    raise exception 'Only one change for each goal' using errcode = '22023';
  end if;

  for change in
    select c.seller_id, c.amount
    from jsonb_to_recordset(changes) as c (seller_id uuid, amount numeric)
  loop
    if change.seller_id is not null and not exists (
      select 1
      from public.memberships m
      where m.id = change.seller_id and m.organization_id = org.id and m.role = 'seller'
    ) then
      raise exception 'Not a seller of this organization' using errcode = 'SG004';
    end if;

    -- The column would round extra decimals instead of refusing them.
    if change.amount = 'NaN' or change.amount <= 0
      or change.amount > 9999999999.99 or change.amount <> round(change.amount, 2) then
      raise exception 'Invalid amount' using errcode = 'SG005';
    end if;

    -- Both are null without a goal.
    select g.id, g.target_amount into goal_id, old_amount
    from public.goals g
    where g.organization_id = org.id
      and g.period = set_goals.period
      and g.seller_id is not distinct from change.seller_id;

    if old_amount is not distinct from change.amount then
      continue;
    elsif change.amount is null then
      delete from public.goals g where g.id = goal_id;
      action := 'goal.removed';
    elsif goal_id is null then
      insert into public.goals (organization_id, period, seller_id, target_amount)
      values (org.id, set_goals.period, change.seller_id, change.amount)
      returning id into goal_id;
      action := 'goal.created';
    else
      update public.goals g
      set target_amount = change.amount, updated_at = now()
      where g.id = goal_id;
      action := 'goal.updated';
    end if;

    perform private.write_audit(org.id, action, 'goal', goal_id, jsonb_build_object(
      'period', set_goals.period,
      'seller_id', change.seller_id,
      'currency', org.currency,
      'old_amount', old_amount,
      'new_amount', change.amount
    ));
  end loop;

  -- The whole month, with the goals that this call did not change. Null without a company goal.
  select company.target_amount - coalesce((
      select sum(g.target_amount)
      from public.goals g
      where g.organization_id = org.id and g.period = set_goals.period and g.seller_id is not null
    ), 0)
    into missing
  from public.goals company
  where company.organization_id = org.id and company.period = set_goals.period
    and company.seller_id is null;

  if missing > 0 and exists (
    select 1 from public.memberships m where m.organization_id = org.id and m.role = 'seller'
  ) then
    raise exception 'The goals of the sellers are below the goal of the company'
      using errcode = 'SG042', detail = missing::text;
  end if;
end;
$$;

-- Audit -----------------------------------------------------------------------
-- Same as before, with two days in place of the month. Both are included, and each works alone.

drop function public.audit_entries(uuid, int, text[], date, text, uuid);

create function public.audit_entries(
  organization_id uuid,
  max_entries int,
  actions text[] default null,
  from_day date default null,
  to_day date default null,
  done_by text default null,
  before uuid default null
)
returns table (
  id uuid, action text, payload jsonb, day date, "time" text,
  author_kind text, author_name text, seller_name text, token_label text
)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  zone text;
  before_at timestamptz;
begin
  if not private.has_role(audit_entries.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  select o.time_zone into zone
  from public.organizations o where o.id = audit_entries.organization_id;

  -- Stays null for an unknown entry, which gives the first page.
  select l.created_at into before_at
  from public.audit_log l
  where l.organization_id = audit_entries.organization_id and l.id = audit_entries.before;

  return query
  select l.id, l.action, l.payload,
    private.day_at(zone, l.created_at), to_char(l.created_at at time zone zone, 'HH24:MI'),
    case
      when l.payload ? 'token_id' then 'webhook'
      when author.id is not null then 'member'
      when l.action <> 'tv.amounts_refused' then 'unknown'
      when l.actor_id is null then 'tv'
      else 'outsider'
    end,
    author.display_name, seller.display_name, token.label
  from public.audit_log l
  left join public.memberships author
    on author.organization_id = l.organization_id and author.user_id = l.actor_id
    and not l.payload ? 'token_id'
  left join public.memberships seller
    on seller.organization_id = l.organization_id
    and seller.id::text = case
      when l.action = 'permissions.changed' then l.entity_id::text
      else l.payload ->> 'seller_id'
    end
  left join public.webhook_tokens token
    on token.organization_id = l.organization_id and token.id::text = l.payload ->> 'token_id'
  where l.organization_id = audit_entries.organization_id
    and (audit_entries.actions is null or l.action = any (audit_entries.actions))
    -- The first two use the index. The last two are exact, also where midnight happens twice in a year.
    and (from_day is null or l.created_at >= (from_day - 1)::timestamp at time zone zone)
    and (to_day is null or l.created_at < (to_day + 2)::timestamp at time zone zone)
    and (from_day is null or private.day_at(zone, l.created_at) >= from_day)
    and (to_day is null or private.day_at(zone, l.created_at) <= to_day)
    and (audit_entries.done_by is null
      or (audit_entries.done_by = 'webhook' and l.payload ? 'token_id')
      or (audit_entries.done_by = 'tv' and l.action = 'tv.amounts_refused' and author.id is null)
      or author.id::text = audit_entries.done_by)
    and (before_at is null or (l.created_at, l.id) < (before_at, audit_entries.before))
  order by l.created_at desc, l.id desc
  limit least(audit_entries.max_entries, 100);
end;
$$;

-- Privileges ------------------------------------------------------------------

revoke execute on function
  public.set_goals(uuid, date, jsonb),
  public.get_company_details(uuid),
  public.set_company_details(uuid, text, text, text, text, text, text),
  public.audit_entries(uuid, int, text[], date, date, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.set_goals(uuid, date, jsonb),
  public.get_company_details(uuid),
  public.set_company_details(uuid, text, text, text, text, text, text),
  public.audit_entries(uuid, int, text[], date, date, text, uuid)
  to authenticated;
