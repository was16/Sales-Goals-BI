-- A call that is refused because of who made it is recorded, and the owner and the managers get a
-- notice. A refusal becomes an answer with the status 403, because an exception would undo the record.
-- Also names made only of invisible characters, which are refused.

-- Recording --------------------------------------------------------------------

create index audit_log_refusals_idx on public.audit_log (organization_id, actor_id, created_at) where action = 'access.refused';

create function private.record_attempt(org_id uuid, what jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  author_role text;
begin
  -- Two calls at the same time must not both pass the limits.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || org_id::text, 0));

  if (select count(*) >= 10 or coalesce(bool_or(l.payload @> what), false)
      from public.audit_log l
      where l.organization_id = org_id and l.actor_id = auth.uid()
        and l.action = 'access.refused' and l.created_at > now() - interval '1 minute') then
    return;
  end if;

  select m.role::text into author_role from public.memberships m
  where m.organization_id = org_id and m.user_id = auth.uid();
  perform private.write_audit(org_id, 'access.refused', 'attempt', org_id,
    what || jsonb_build_object('by', coalesce(author_role, 'outsider')));
exception when others then
  -- No organization, an unknown one, or any failure: the call is refused anyway.
  raise warning 'An attempt was not recorded: %', sqlstate;
end;
$$;

-- The answer of a refused call. Not an exception, which would undo the record.
create function private.refuse(code text default '42501') returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('response.status', case code when '42501' then '403' else '400' end, true);
  perform set_config('response.headers', format('[{"x-refusal":"%s"}]', code), true);
end;
$$;

-- Invitations ------------------------------------------------------------------
-- The app wrote them directly, and a direct write is now an attempt.

-- Replaces an open invitation for the same email.
create function private.create_invitation(
  organization_id uuid, email text, role public.member_role, token_hash text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_as_owner(organization_id);
begin
  delete from public.invitations i
  where i.organization_id = org.id and i.email = create_invitation.email and i.accepted_at is null;

  insert into public.invitations (organization_id, email, role, token_hash)
  values (org.id, create_invitation.email, create_invitation.role, create_invitation.token_hash);
end;
$$;

-- Without an open invitation, does nothing.
create function private.revoke_invitation(organization_id uuid, invitation_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_as_owner(organization_id);
begin
  delete from public.invitations i
  where i.organization_id = org.id and i.id = revoke_invitation.invitation_id
    and i.accepted_at is null;
end;
$$;

drop policy "Owners create invitations" on public.invitations;
drop policy "Owners revoke pending invitations" on public.invitations;

-- Who reads and who is told about an attempt ----------------------------------

-- The one of the managers is attempts_channel.
alter table public.tv_settings
  add column owner_channel uuid not null default gen_random_uuid();

-- Owners read every entry. Managers too, except their own attempts.
-- The same condition for the policy, audit_entries and attempts.
create function private.can_read_entry(org_id uuid, action text, actor_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = org_id and m.user_id = auth.uid()
      and (m.role = 'owner' or (m.role = 'manager' and (
        can_read_entry.action not in ('access.refused', 'tv.amounts_refused')
        or can_read_entry.actor_id is distinct from auth.uid()
      )))
  );
$$;

drop policy "Owners and managers read the audit log" on public.audit_log;
create policy "Owners and managers read the audit log"
  on public.audit_log for select to authenticated
  using (private.can_read_entry(organization_id, action, actor_id));

-- Whether someone with the role of the reader gets a notice of an attempt. Nobody is told about the
-- owner, and only the owner about a manager. An entry of the TV link does not have the role, so it
-- is the one of the membership at that moment.
create function private.gives_notice(entry public.audit_log, reader public.member_role)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case author.role
    when 'owner' then false
    when 'manager' then reader = 'owner'
    else reader >= 'manager'
  end
  from (
    select case entry.action
      when 'access.refused' then entry.payload ->> 'by'
      else (
        select m.role::text
        from public.memberships m
        where m.organization_id = entry.organization_id and m.user_id = entry.actor_id
          and m.created_at <= entry.created_at
      )
    end as role
  ) author;
$$;

-- Announcement -----------------------------------------------------------------

-- A failure never undoes the record of the attempt.
create or replace function private.announce_attempt()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  settings public.tv_settings;
begin
  select s.* into settings
  from public.tv_settings s
  where s.organization_id = new.organization_id;

  if private.gives_notice(new, 'owner') then
    perform private.send_to_managers(settings.owner_channel);
  end if;
  if private.gives_notice(new, 'manager') then
    perform private.send_to_managers(settings.attempts_channel);
  end if;
  return null;
exception when others then
  raise warning 'Nobody was told about an attempt: %', sqlstate;
  return null;
end;
$$;

drop trigger announce_attempt on public.audit_log;
create trigger announce_attempt
  after insert on public.audit_log
  for each row when (new.action in ('access.refused', 'tv.amounts_refused'))
  execute function private.announce_attempt();

-- Notices ----------------------------------------------------------------------

drop index public.audit_log_attempts_idx;
create index audit_log_attempts_idx on public.audit_log (organization_id, created_at)
  where action in ('access.refused', 'tv.amounts_refused');

drop function public.tv_attempts();
drop function public.dismiss_tv_attempts(uuid, uuid);

-- One row for each organization that the caller owns or manages, also without attempts, because
-- the page needs the channel. From last_attempt on, the columns are about the last one.
create function public.attempts()
returns table (
  organization_id uuid, organization_name text, channel uuid, recorded bigint,
  last_attempt uuid, last_day date, last_time text,
  action text, payload jsonb, author_kind text, author_name text
)
language sql stable security definer
set search_path = ''
as $$
  select o.id, o.name,
    case m.role when 'owner' then s.owner_channel else s.attempts_channel end,
    a.recorded, l.id,
    private.day_at(o.time_zone, l.created_at),
    to_char(l.created_at at time zone o.time_zone, 'HH24:MI'),
    l.action, l.payload,
    case
      when author.id is not null then 'member'
      when l.actor_id is not null then 'outsider'
      when l.id is not null then 'tv'
    end,
    author.display_name
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.tv_settings s on s.organization_id = o.id
  left join public.attempt_dismissals d on d.member_id = m.id
  cross join lateral (
    select count(*) as recorded,
      (array_agg(l.id order by l.created_at desc, l.id desc))[1] as last_attempt
    from public.audit_log l
    where l.organization_id = m.organization_id
      and l.action in ('access.refused', 'tv.amounts_refused')
      and l.created_at > greatest(m.created_at, d.dismissed_until)
      and private.gives_notice(l, m.role)
      and private.can_read_entry(l.organization_id, l.action, l.actor_id)
  ) a
  left join public.audit_log l on l.id = a.last_attempt
  left join public.memberships author
    on author.organization_id = l.organization_id and author.user_id = l.actor_id
    and author.created_at <= l.created_at
  where m.user_id = auth.uid() and m.role >= 'manager'
  order by m.created_at, m.id;
$$;

-- An id that is not an attempt that the caller gets notices about does nothing.
create function private.dismiss_attempts(organization_id uuid, last_attempt uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.has_role(dismiss_attempts.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  insert into public.attempt_dismissals as d (member_id, organization_id, dismissed_until)
  select m.id, m.organization_id, l.created_at
  from public.memberships m
  join public.audit_log l on l.organization_id = m.organization_id
  where m.organization_id = dismiss_attempts.organization_id and m.user_id = auth.uid()
    and l.id = dismiss_attempts.last_attempt
    and l.action in ('access.refused', 'tv.amounts_refused')
    and private.gives_notice(l, m.role)
    and private.can_read_entry(l.organization_id, l.action, l.actor_id)
  on conflict (member_id) do update
    set dismissed_until = greatest(d.dismissed_until, excluded.dismissed_until);
end;
$$;

-- Functions --------------------------------------------------------------------
-- The ones that refuse by role or permission move to private, with the same name and body. A public
-- one with the same signature calls each of them, and turns the exception of a refusal into an
-- answer that is recorded. What the function had written is undone. Other errors are still raised.

alter function public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean) set schema private;
alter function public.audit_entries(uuid, int, text[], date, date, text, uuid) set schema private;
alter function public.cancel_return(uuid, uuid) set schema private;
alter function public.cancel_sale(uuid, uuid) set schema private;
alter function public.create_product(uuid, text, numeric, text) set schema private;
alter function public.create_tv_link(uuid, text) set schema private;
alter function public.create_webhook_token(uuid, text, text) set schema private;
alter function public.dashboard(uuid, date) set schema private;
alter function public.end_tv_link(uuid) set schema private;
alter function public.get_company_details(uuid) set schema private;
alter function public.get_time_zone(uuid) set schema private;
alter function public.record_sale(uuid, jsonb, uuid) set schema private;
alter function public.remove_calendar_date(uuid, uuid) set schema private;
alter function public.return_sale(uuid, uuid, numeric, jsonb) set schema private;
alter function public.revoke_webhook_token(uuid, uuid) set schema private;
alter function public.set_company_details(uuid, text, text, text, text, text, text) set schema private;
alter function public.set_currency(uuid, public.currency_code) set schema private;
alter function public.set_goals(uuid, date, jsonb) set schema private;
alter function public.set_product_archived(uuid, uuid, boolean) set schema private;
alter function public.set_seller_permissions(uuid, uuid, public.seller_permission[]) set schema private;
alter function public.set_time_zone(uuid, text) set schema private;
alter function public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order) set schema private;
alter function public.set_work_week(uuid, int[]) set schema private;
alter function public.tv(uuid, boolean, public.tv_order) set schema private;
alter function public.update_product(uuid, uuid, text, numeric, text) set schema private;

-- Same as before, with the attempts: a manager does not find their own, the author has to have been
-- a member at that moment, and someone outside can be searched.
-- done_by is 'webhook', 'tv', 'outsider' or the id of a member. before is the last entry of the
-- previous page.
create or replace function private.audit_entries(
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
      when l.action not in ('access.refused', 'tv.amounts_refused') then 'unknown'
      when l.actor_id is null then 'tv'
      else 'outsider'
    end,
    author.display_name, seller.display_name, token.label
  from public.audit_log l
  left join public.memberships author
    on author.organization_id = l.organization_id and author.user_id = l.actor_id
    and author.created_at <= l.created_at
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
    and private.can_read_entry(l.organization_id, l.action, l.actor_id)
    and (audit_entries.actions is null or l.action = any (audit_entries.actions))
    -- The first two use the index. The last two are exact, also where midnight happens twice in a year.
    and (from_day is null or l.created_at >= (from_day - 1)::timestamp at time zone zone)
    and (to_day is null or l.created_at < (to_day + 2)::timestamp at time zone zone)
    and (from_day is null or private.day_at(zone, l.created_at) >= from_day)
    and (to_day is null or private.day_at(zone, l.created_at) <= to_day)
    and (audit_entries.done_by is null
      or (audit_entries.done_by = 'webhook' and l.payload ? 'token_id')
      or (audit_entries.done_by = 'tv' and l.action = 'tv.amounts_refused' and l.actor_id is null)
      or (audit_entries.done_by = 'outsider' and author.id is null and l.actor_id is not null
        and l.action in ('access.refused', 'tv.amounts_refused'))
      or author.id::text = audit_entries.done_by)
    and (before_at is null or (l.created_at, l.id) < (before_at, audit_entries.before))
  order by l.created_at desc, l.id desc
  limit least(audit_entries.max_entries, 100);
end;
$$;

-- The public ones are volatile, because a stable function cannot record. The ones that read stay
-- stable in private, so an answer never mixes two moments.

create function public.add_calendar_date(
  organization_id uuid, day date, name text, kind public.calendar_date_kind, repeats boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.add_calendar_date(
    add_calendar_date.organization_id, add_calendar_date.day, add_calendar_date.name,
    add_calendar_date.kind, add_calendar_date.repeats
  );
exception when insufficient_privilege then
  perform private.record_attempt(add_calendar_date.organization_id, '{"target":"add_calendar_date"}');
  perform private.refuse();
end;
$$;

create function public.audit_entries(
  organization_id uuid, max_entries int, actions text[] default null, from_day date default null,
  to_day date default null, done_by text default null, before uuid default null
)
returns table (
  id uuid, action text, payload jsonb, day date, "time" text,
  author_kind text, author_name text, seller_name text, token_label text
)
language plpgsql security definer
set search_path = ''
as $$
begin
  return query select * from private.audit_entries(
    audit_entries.organization_id, audit_entries.max_entries, audit_entries.actions,
    audit_entries.from_day, audit_entries.to_day, audit_entries.done_by, audit_entries.before
  );
exception when insufficient_privilege then
  perform private.record_attempt(audit_entries.organization_id, '{"target":"audit_entries"}');
  perform private.refuse();
end;
$$;

create function public.cancel_return(organization_id uuid, return_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.cancel_return(cancel_return.organization_id, cancel_return.return_id);
exception
  when insufficient_privilege then
    perform private.record_attempt(cancel_return.organization_id, '{"target":"cancel_return"}');
    perform private.refuse();
  when sqlstate 'SG008' then
    -- Of someone else. The answer is the one of an unknown id.
    if exists (
      select 1 from public.sale_returns t
      where t.organization_id = cancel_return.organization_id and t.id = cancel_return.return_id
    ) then
      perform private.record_attempt(cancel_return.organization_id, '{"target":"cancel_return"}');
    end if;
    perform private.refuse('SG008');
end;
$$;

create function public.cancel_sale(organization_id uuid, sale_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.cancel_sale(cancel_sale.organization_id, cancel_sale.sale_id);
exception
  when insufficient_privilege then
    perform private.record_attempt(cancel_sale.organization_id, '{"target":"cancel_sale"}');
    perform private.refuse();
  when sqlstate 'SG008' then
    -- Of someone else. The answer is the one of an unknown id.
    if exists (
      select 1 from public.sales t
      where t.organization_id = cancel_sale.organization_id and t.id = cancel_sale.sale_id
    ) then
      perform private.record_attempt(cancel_sale.organization_id, '{"target":"cancel_sale"}');
    end if;
    perform private.refuse('SG008');
end;
$$;

create function public.create_invitation(
  organization_id uuid, email text, role public.member_role, token_hash text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_invitation(
    create_invitation.organization_id, create_invitation.email, create_invitation.role,
    create_invitation.token_hash
  );
exception when insufficient_privilege then
  perform private.record_attempt(create_invitation.organization_id, '{"target":"create_invitation"}');
  perform private.refuse();
end;
$$;

create function public.create_product(
  organization_id uuid, name text, price numeric, code text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_product(
    create_product.organization_id, create_product.name, create_product.price, create_product.code
  );
exception when insufficient_privilege then
  perform private.record_attempt(create_product.organization_id, '{"target":"create_product"}');
  perform private.refuse();
end;
$$;

create function public.create_tv_link(organization_id uuid, token_hash text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_tv_link(create_tv_link.organization_id, create_tv_link.token_hash);
exception when insufficient_privilege then
  perform private.record_attempt(create_tv_link.organization_id, '{"target":"create_tv_link"}');
  perform private.refuse();
end;
$$;

create function public.create_webhook_token(organization_id uuid, label text, token_hash text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_webhook_token(
    create_webhook_token.organization_id, create_webhook_token.label,
    create_webhook_token.token_hash
  );
exception when insufficient_privilege then
  perform private.record_attempt(create_webhook_token.organization_id, '{"target":"create_webhook_token"}');
  perform private.refuse();
end;
$$;

create function public.dashboard(organization_id uuid, month date default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  return private.dashboard(dashboard.organization_id, dashboard.month);
exception when insufficient_privilege then
  perform private.record_attempt(dashboard.organization_id, '{"target":"dashboard"}');
  perform private.refuse();
  return null;
end;
$$;

create function public.dismiss_attempts(organization_id uuid, last_attempt uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.dismiss_attempts(dismiss_attempts.organization_id, dismiss_attempts.last_attempt);
exception when insufficient_privilege then
  perform private.record_attempt(dismiss_attempts.organization_id, '{"target":"dismiss_attempts"}');
  perform private.refuse();
end;
$$;

create function public.end_tv_link(organization_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.end_tv_link(end_tv_link.organization_id);
exception when insufficient_privilege then
  perform private.record_attempt(end_tv_link.organization_id, '{"target":"end_tv_link"}');
  perform private.refuse();
end;
$$;

create function public.get_company_details(organization_id uuid)
returns table (
  name text, legal_name text, tax_id text, email text, phone text, website text
)
language plpgsql security definer
set search_path = ''
as $$
begin
  return query select * from private.get_company_details(get_company_details.organization_id);
exception when insufficient_privilege then
  perform private.record_attempt(get_company_details.organization_id, '{"target":"get_company_details"}');
  perform private.refuse();
  -- The app asks for exactly one row, and without one PostgREST would undo the record.
  return next;
end;
$$;

create function public.get_time_zone(organization_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
begin
  return private.get_time_zone(get_time_zone.organization_id);
exception when insufficient_privilege then
  perform private.record_attempt(get_time_zone.organization_id, '{"target":"get_time_zone"}');
  perform private.refuse();
  return null;
end;
$$;

create function public.record_sale(
  organization_id uuid, items jsonb, seller_id uuid default null
)
returns int
language plpgsql security definer
set search_path = ''
as $$
begin
  return private.record_sale(record_sale.organization_id, record_sale.items, record_sale.seller_id);
exception when insufficient_privilege then
  perform private.record_attempt(record_sale.organization_id, '{"target":"record_sale"}');
  perform private.refuse();
  return null;
end;
$$;

create function public.remove_calendar_date(organization_id uuid, date_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.remove_calendar_date(
    remove_calendar_date.organization_id, remove_calendar_date.date_id
  );
exception when insufficient_privilege then
  perform private.record_attempt(remove_calendar_date.organization_id, '{"target":"remove_calendar_date"}');
  perform private.refuse();
end;
$$;

create function public.return_sale(
  organization_id uuid, sale_id uuid, amount numeric, items jsonb default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.return_sale(
    return_sale.organization_id, return_sale.sale_id, return_sale.amount, return_sale.items
  );
exception
  when insufficient_privilege then
    perform private.record_attempt(return_sale.organization_id, '{"target":"return_sale"}');
    perform private.refuse();
  when sqlstate 'SG008' then
    -- Of someone else. The answer is the one of an unknown id.
    if exists (
      select 1 from public.sales t
      where t.organization_id = return_sale.organization_id and t.id = return_sale.sale_id
    ) then
      perform private.record_attempt(return_sale.organization_id, '{"target":"return_sale"}');
    end if;
    perform private.refuse('SG008');
end;
$$;

create function public.revoke_invitation(organization_id uuid, invitation_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.revoke_invitation(
    revoke_invitation.organization_id, revoke_invitation.invitation_id
  );
exception when insufficient_privilege then
  perform private.record_attempt(revoke_invitation.organization_id, '{"target":"revoke_invitation"}');
  perform private.refuse();
end;
$$;

create function public.revoke_webhook_token(organization_id uuid, token_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.revoke_webhook_token(
    revoke_webhook_token.organization_id, revoke_webhook_token.token_id
  );
exception when insufficient_privilege then
  perform private.record_attempt(revoke_webhook_token.organization_id, '{"target":"revoke_webhook_token"}');
  perform private.refuse();
end;
$$;

create function public.set_company_details(
  organization_id uuid, name text, legal_name text, tax_id text, email text, phone text,
  website text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_company_details(
    set_company_details.organization_id, set_company_details.name, set_company_details.legal_name,
    set_company_details.tax_id, set_company_details.email, set_company_details.phone,
    set_company_details.website
  );
exception when insufficient_privilege then
  perform private.record_attempt(set_company_details.organization_id, '{"target":"set_company_details"}');
  perform private.refuse();
end;
$$;

create function public.set_currency(organization_id uuid, currency public.currency_code)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_currency(set_currency.organization_id, set_currency.currency);
exception when insufficient_privilege then
  perform private.record_attempt(set_currency.organization_id, '{"target":"set_currency"}');
  perform private.refuse();
end;
$$;

create function public.set_goals(organization_id uuid, period date, changes jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_goals(set_goals.organization_id, set_goals.period, set_goals.changes);
exception when insufficient_privilege then
  perform private.record_attempt(set_goals.organization_id, '{"target":"set_goals"}');
  perform private.refuse();
end;
$$;

create function public.set_product_archived(organization_id uuid, product_id uuid, archived boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_product_archived(
    set_product_archived.organization_id, set_product_archived.product_id,
    set_product_archived.archived
  );
exception when insufficient_privilege then
  perform private.record_attempt(set_product_archived.organization_id, '{"target":"set_product_archived"}');
  perform private.refuse();
end;
$$;

create function public.set_seller_permissions(
  organization_id uuid, seller_id uuid, permissions public.seller_permission[]
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_seller_permissions(
    set_seller_permissions.organization_id, set_seller_permissions.seller_id,
    set_seller_permissions.permissions
  );
exception when insufficient_privilege then
  perform private.record_attempt(set_seller_permissions.organization_id, '{"target":"set_seller_permissions"}');
  perform private.refuse();
end;
$$;

create function public.set_time_zone(organization_id uuid, time_zone text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_time_zone(set_time_zone.organization_id, set_time_zone.time_zone);
exception when insufficient_privilege then
  perform private.record_attempt(set_time_zone.organization_id, '{"target":"set_time_zone"}');
  perform private.refuse();
end;
$$;

create function public.set_tv_settings(
  organization_id uuid, show_ranking boolean, show_company boolean, show_amounts boolean,
  ranking_order public.tv_order
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_tv_settings(
    set_tv_settings.organization_id, set_tv_settings.show_ranking, set_tv_settings.show_company,
    set_tv_settings.show_amounts, set_tv_settings.ranking_order
  );
exception when insufficient_privilege then
  perform private.record_attempt(set_tv_settings.organization_id, '{"target":"set_tv_settings"}');
  perform private.refuse();
end;
$$;

create function public.set_work_week(organization_id uuid, weekdays int[])
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.set_work_week(set_work_week.organization_id, set_work_week.weekdays);
exception when insufficient_privilege then
  perform private.record_attempt(set_work_week.organization_id, '{"target":"set_work_week"}');
  perform private.refuse();
end;
$$;

create function public.tv(
  organization_id uuid, amounts boolean, ranking_order public.tv_order
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  return private.tv(tv.organization_id, tv.amounts, tv.ranking_order);
exception when insufficient_privilege then
  perform private.record_attempt(tv.organization_id, '{"target":"tv"}');
  perform private.refuse();
  return null;
end;
$$;

create function public.update_product(
  organization_id uuid, product_id uuid, name text, price numeric, code text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.update_product(
    update_product.organization_id, update_product.product_id, update_product.name,
    update_product.price, update_product.code
  );
exception when insufficient_privilege then
  perform private.record_attempt(update_product.organization_id, '{"target":"update_product"}');
  perform private.refuse();
end;
$$;

-- Tables -----------------------------------------------------------------------
-- A direct write is allowed to start, so that it can be recorded. A trigger refuses it, and the
-- policies and another trigger refuse it again if that one is missing.

-- Once for each organization and call. Never raises: an error would tell that a row was there.
create function private.note_organization(org_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  noted text := 'app.noted_' || replace(org_id::text, '-', '');
begin
  if org_id is null or current_setting(noted, true) = '1' then
    return;
  end if;
  perform set_config(noted, '1', true);
  perform private.record_attempt(org_id, current_setting('app.direct_call')::jsonb);
exception when others then
  raise warning 'An attempt was not recorded: %', sqlstate;
end;
$$;

-- Always false, so the row stays hidden. The cost makes Postgres run simple comparisons first.
create function private.note_hidden(org_id uuid) returns boolean
language plpgsql volatile security definer cost 100 set search_path = '' as $$
begin
  -- Cheaper than is_member, for a call over many rows.
  if current_setting('app.noted_' || replace(org_id::text, '-', ''), true) = '1' then
    return false;
  end if;
  if private.is_member(org_id) then
    perform private.note_organization(org_id);
  end if;
  return false;
exception when others then
  return false;
end;
$$;

create function private.refuse_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform private.refuse();
  perform set_config('app.direct_call',
    jsonb_build_object('target', tg_table_name, 'operation', lower(tg_op))::text, true);
  perform set_config('app.direct_write', case tg_op when 'INSERT' then '' else tg_table_name end, true);
  return null;
end;
$$;

create function private.refuse_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not (tg_op = 'INSERT' and tg_table_name = 'organizations') then
    perform private.note_organization(
      (to_jsonb(case tg_op when 'INSERT' then new else old end) ->> tg_argv[0])::uuid);
  end if;
  return null;
end;
$$;

create function private.never_deleted() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Nobody deletes rows directly' using errcode = '42501';
end;
$$;

-- A new table needs the same. A test looks for it in the catalog.
do $tables$
declare
  org_column text;
  table_name text;
begin
  foreach table_name in array array[
    'attempt_dismissals', 'audit_log', 'calendar_dates', 'goal_versions', 'goals', 'invitations',
    'memberships', 'organizations', 'products', 'sale_items', 'sale_return_items', 'sale_returns',
    'sales', 'seller_codes', 'seller_permissions', 'tv_settings', 'webhook_tokens', 'work_weeks'
  ] loop
    org_column := case table_name when 'organizations' then 'id' else 'organization_id' end;

    execute format('grant insert, update, delete on public.%I to authenticated', table_name);
    execute format($sql$
      create trigger refuse_call before insert or update or delete on public.%I
        for each statement when (current_user = 'authenticated')
        execute function private.refuse_write()
    $sql$, table_name);
    execute format($sql$
      create trigger refuse_row before insert or update or delete on public.%I
        for each row when (current_user = 'authenticated')
        execute function private.refuse_row(%L)
    $sql$, table_name, org_column);
    -- The comparison comes first, so a normal reading never runs note_hidden. On a new connection
    -- the setting is null, which would not stop the "and".
    execute format($sql$
      create policy "Direct writes note hidden rows" on public.%I for select to authenticated
        using (
          coalesce(current_setting('app.direct_write', true), '') = %L
          and private.note_hidden(%I)
        )
    $sql$, table_name, table_name, org_column);

    -- Second barrier. Without a policy for inserting, an insert is refused too.
    execute format($sql$
      create policy "Nobody changes rows directly" on public.%I for update to authenticated
        using (private.is_member(%I)) with check (false)
    $sql$, table_name, org_column);
    execute format($sql$
      create policy "Direct deletions reach a trigger" on public.%I for delete to authenticated
        using (private.is_member(%I))
    $sql$, table_name, org_column);
    execute format($sql$
      create trigger never_deleted after delete on public.%I
        for each row when (current_user = 'authenticated')
        execute function private.never_deleted()
    $sql$, table_name);
  end loop;
end;
$tables$;

-- Names ------------------------------------------------------------------------
-- SG045: the name has no visible character. The detail is the column, because creating an
-- organization sends two names.

-- Must match src/lib/visible.ts.
create function private.has_visible_text(value text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select value ~ ('[^'
    -- Controls and spaces
    '\u0001-\u0020\u007F-\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF'
    -- Characters that show nothing
    '\u00AD\u034F\u061C\u115F-\u1160\u17B4-\u17B5\u180B-\u180F\u2800\u3164\uFE00-\uFE0F\uFFA0'
    '\uFFF0-\uFFFB\U0001BCA0-\U0001BCA3\U0001D159\U0001D173-\U0001D17A\U000E0000-\U000E0FFF'
    ']');
$$;

create function private.check_visible_name()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.has_visible_text(to_jsonb(new) ->> tg_argv[0]) then
    raise exception 'The name needs a visible character'
      using errcode = 'SG045', detail = tg_argv[0];
  end if;
  return new;
end;
$$;

-- Not a check of the table: each sale updates the organization, and must go on with an old name.
-- A direct write is left to the triggers that refuse and record it.
create trigger check_visible_name
  before insert or update of display_name on public.memberships
  for each row when (current_user <> 'authenticated')
  execute function private.check_visible_name('display_name');
create trigger check_visible_name
  before insert or update of name on public.organizations
  for each row when (current_user <> 'authenticated')
  execute function private.check_visible_name('name');

-- Privileges -------------------------------------------------------------------

revoke execute on function
  private.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean),
  private.audit_entries(uuid, int, text[], date, date, text, uuid),
  private.cancel_return(uuid, uuid),
  private.cancel_sale(uuid, uuid),
  private.create_product(uuid, text, numeric, text),
  private.create_tv_link(uuid, text),
  private.create_webhook_token(uuid, text, text),
  private.dashboard(uuid, date),
  private.end_tv_link(uuid),
  private.get_company_details(uuid),
  private.get_time_zone(uuid),
  private.record_sale(uuid, jsonb, uuid),
  private.remove_calendar_date(uuid, uuid),
  private.return_sale(uuid, uuid, numeric, jsonb),
  private.revoke_webhook_token(uuid, uuid),
  private.set_company_details(uuid, text, text, text, text, text, text),
  private.set_currency(uuid, public.currency_code),
  private.set_goals(uuid, date, jsonb),
  private.set_product_archived(uuid, uuid, boolean),
  private.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  private.set_time_zone(uuid, text),
  private.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  private.set_work_week(uuid, int[]),
  private.tv(uuid, boolean, public.tv_order),
  private.update_product(uuid, uuid, text, numeric, text)
  from authenticated;

revoke execute on function
  private.record_attempt(uuid, jsonb),
  private.refuse(text),
  private.create_invitation(uuid, text, public.member_role, text),
  private.revoke_invitation(uuid, uuid),
  private.can_read_entry(uuid, text, uuid),
  private.gives_notice(public.audit_log, public.member_role),
  private.dismiss_attempts(uuid, uuid),
  private.note_organization(uuid),
  private.note_hidden(uuid),
  private.refuse_write(),
  private.refuse_row(),
  private.never_deleted(),
  private.has_visible_text(text),
  private.check_visible_name(),
  public.attempts(),
  public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean),
  public.audit_entries(uuid, int, text[], date, date, text, uuid),
  public.cancel_return(uuid, uuid),
  public.cancel_sale(uuid, uuid),
  public.create_invitation(uuid, text, public.member_role, text),
  public.create_product(uuid, text, numeric, text),
  public.create_tv_link(uuid, text),
  public.create_webhook_token(uuid, text, text),
  public.dashboard(uuid, date),
  public.dismiss_attempts(uuid, uuid),
  public.end_tv_link(uuid),
  public.get_company_details(uuid),
  public.get_time_zone(uuid),
  public.record_sale(uuid, jsonb, uuid),
  public.remove_calendar_date(uuid, uuid),
  public.return_sale(uuid, uuid, numeric, jsonb),
  public.revoke_invitation(uuid, uuid),
  public.revoke_webhook_token(uuid, uuid),
  public.set_company_details(uuid, text, text, text, text, text, text),
  public.set_currency(uuid, public.currency_code),
  public.set_goals(uuid, date, jsonb),
  public.set_product_archived(uuid, uuid, boolean),
  public.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  public.set_time_zone(uuid, text),
  public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  public.set_work_week(uuid, int[]),
  public.tv(uuid, boolean, public.tv_order),
  public.update_product(uuid, uuid, text, numeric, text)
  from public, anon, authenticated;

grant execute on function
  -- Used by the triggers and the policies.
  private.refuse(text),
  private.note_organization(uuid),
  private.note_hidden(uuid),
  private.can_read_entry(uuid, text, uuid),
  public.attempts(),
  public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean),
  public.audit_entries(uuid, int, text[], date, date, text, uuid),
  public.cancel_return(uuid, uuid),
  public.cancel_sale(uuid, uuid),
  public.create_invitation(uuid, text, public.member_role, text),
  public.create_product(uuid, text, numeric, text),
  public.create_tv_link(uuid, text),
  public.create_webhook_token(uuid, text, text),
  public.dashboard(uuid, date),
  public.dismiss_attempts(uuid, uuid),
  public.end_tv_link(uuid),
  public.get_company_details(uuid),
  public.get_time_zone(uuid),
  public.record_sale(uuid, jsonb, uuid),
  public.remove_calendar_date(uuid, uuid),
  public.return_sale(uuid, uuid, numeric, jsonb),
  public.revoke_invitation(uuid, uuid),
  public.revoke_webhook_token(uuid, uuid),
  public.set_company_details(uuid, text, text, text, text, text, text),
  public.set_currency(uuid, public.currency_code),
  public.set_goals(uuid, date, jsonb),
  public.set_product_archived(uuid, uuid, boolean),
  public.set_seller_permissions(uuid, uuid, public.seller_permission[]),
  public.set_time_zone(uuid, text),
  public.set_tv_settings(uuid, boolean, boolean, boolean, public.tv_order),
  public.set_work_week(uuid, int[]),
  public.tv(uuid, boolean, public.tv_order),
  public.update_product(uuid, uuid, text, numeric, text)
  to authenticated;
