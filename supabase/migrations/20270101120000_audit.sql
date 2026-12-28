-- S5b: the notice of attempts to see hidden amounts, and the reading of the audit log.

-- Until when each owner or manager has seen the attempts. Only the functions below use it.
create table public.attempt_dismissals (
  member_id uuid primary key,
  organization_id uuid not null,
  dismissed_until timestamptz not null,
  foreign key (organization_id, member_id)
    references public.memberships (organization_id, id) on delete cascade
);
alter table public.attempt_dismissals enable row level security;
revoke all on public.attempt_dismissals from public, anon, authenticated;

-- The Realtime channel of the notices. Not the one of the TV, which anyone with the link knows.
alter table public.tv_settings
  add column attempts_channel uuid not null default gen_random_uuid();

create index audit_log_attempts_idx on public.audit_log (organization_id, created_at)
  where action = 'tv.amounts_refused';

-- Only sends, so that the tests can replace it. The message is empty, so the channel is public.
create function private.send_to_managers(channel uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'attempts:' || channel::text, false);
end;
$$;

-- A failure never undoes the record of the attempt.
create function private.announce_attempt()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.send_to_managers(s.attempts_channel)
  from public.tv_settings s
  where s.organization_id = new.organization_id;
  return null;
exception when others then
  raise warning 'Nobody was told about an attempt: %', sqlstate;
  return null;
end;
$$;

create trigger announce_attempt
  after insert on public.audit_log
  for each row when (new.action = 'tv.amounts_refused')
  execute function private.announce_attempt();

-- One row for each organization that the caller owns or manages, also without attempts, because
-- the page needs the channel.
create function public.tv_attempts()
returns table (
  organization_id uuid, organization_name text, channel uuid,
  recorded bigint, last_attempt uuid, last_day date, last_time text
)
language sql stable security definer
set search_path = ''
as $$
  select o.id, o.name, s.attempts_channel, a.recorded, a.last_attempt,
    private.day_at(o.time_zone, a.last_at),
    to_char(a.last_at at time zone o.time_zone, 'HH24:MI')
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.tv_settings s on s.organization_id = o.id
  left join public.attempt_dismissals d on d.member_id = m.id
  cross join lateral (
    select count(*) as recorded, max(l.created_at) as last_at,
      (array_agg(l.id order by l.created_at desc, l.id desc))[1] as last_attempt
    from public.audit_log l
    where l.organization_id = m.organization_id and l.action = 'tv.amounts_refused'
      and l.created_at > greatest(m.created_at, d.dismissed_until)
  ) a
  where m.user_id = auth.uid() and m.role >= 'manager'
  order by m.created_at, m.id;
$$;

-- An id that is not an attempt of the organization does nothing.
create function public.dismiss_tv_attempts(organization_id uuid, last_attempt uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.has_role(dismiss_tv_attempts.organization_id, 'manager') then
    raise exception 'Only owners and managers of this organization can do this'
      using errcode = '42501';
  end if;

  insert into public.attempt_dismissals as d (member_id, organization_id, dismissed_until)
  select m.id, m.organization_id, l.created_at
  from public.memberships m
  join public.audit_log l on l.organization_id = m.organization_id
  where m.organization_id = dismiss_tv_attempts.organization_id and m.user_id = auth.uid()
    and l.id = dismiss_tv_attempts.last_attempt and l.action = 'tv.amounts_refused'
  on conflict (member_id) do update
    set dismissed_until = greatest(d.dismissed_until, excluded.dismissed_until);
end;
$$;

-- The audit log, the newest first. The author is a name, and someone who is not a member stays
-- anonymous, so managers never get the id of a stranger.
-- done_by is 'webhook', 'tv' or the id of a member. before is the last entry of the previous page.
create function public.audit_entries(
  organization_id uuid,
  max_entries int,
  actions text[] default null,
  month date default null,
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
  month_start timestamp := date_trunc('month', audit_entries.month::timestamp);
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
    and (month_start is null or (
      l.created_at >= month_start at time zone zone
      and l.created_at < (month_start + interval '1 month') at time zone zone))
    and (audit_entries.done_by is null
      or (audit_entries.done_by = 'webhook' and l.payload ? 'token_id')
      or (audit_entries.done_by = 'tv' and l.action = 'tv.amounts_refused' and author.id is null)
      or author.id::text = audit_entries.done_by)
    and (before_at is null or (l.created_at, l.id) < (before_at, audit_entries.before))
  order by l.created_at desc, l.id desc
  limit least(audit_entries.max_entries, 100);
end;
$$;

-- Every column except actor_id: audit_entries gives the name, and only the one of a member.
revoke select on public.audit_log from authenticated;
grant select (id, organization_id, action, entity, entity_id, payload, created_at)
  on public.audit_log to authenticated;

revoke execute on function
  private.send_to_managers(uuid),
  private.announce_attempt(),
  public.tv_attempts(),
  public.dismiss_tv_attempts(uuid, uuid),
  public.audit_entries(uuid, int, text[], date, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.tv_attempts(),
  public.dismiss_tv_attempts(uuid, uuid),
  public.audit_entries(uuid, int, text[], date, text, uuid)
  to authenticated;
