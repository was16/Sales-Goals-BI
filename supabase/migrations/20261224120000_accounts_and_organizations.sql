-- S1: organizations, memberships and invitations, isolated per tenant with RLS.

-- Helpers live here because the API only exposes the public schema.
create schema private;
grant usage on schema private to authenticated;

-- Declared from least to most privileged: private.has_role compares by order.
create type public.member_role as enum ('seller', 'manager', 'owner');

-- Tables ---------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (name = btrim(name) and char_length(name) between 2 and 80),
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  role public.member_role not null,
  display_name text not null
    check (display_name = btrim(display_name) and char_length(display_name) between 2 and 80),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  -- Target for composite foreign keys, so a seller_id can never cross tenants.
  unique (organization_id, id)
);

create index memberships_user_id_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null
    check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  role public.member_role not null check (role <> 'owner'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid not null default auth.uid() references auth.users (id),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index invitations_one_pending_per_email_idx
  on public.invitations (organization_id, email)
  where accepted_at is null;

-- Authorization helpers ------------------------------------------------------
-- Security definer: reading memberships here must not trigger its own policy.

create function private.is_member(org_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = org_id and m.user_id = auth.uid()
  );
$$;

-- True when the caller has at least the given role.
create function private.has_role(org_id uuid, minimum_role public.member_role)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and m.role >= minimum_role
  );
$$;

-- Must match hashInvitationToken in src/server/invitations/token.ts.
create function private.hash_token(token text)
returns text
language sql immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;

-- Returns and locks the invitation if the caller may accept it.
-- SG001: not valid for this caller. SG002: already a member (detail = org id).
create function private.usable_invitation(token text)
returns public.invitations
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation public.invitations;
begin
  select i.* into invitation
  from public.invitations i
  join auth.users u on u.id = auth.uid()
  where i.token_hash = private.hash_token(token)
    and i.email = lower(u.email)
    and u.email_confirmed_at is not null
    and i.accepted_at is null
    and i.expires_at > now()
  for update of i;

  if not found then
    raise exception 'Invitation is not valid for this account' using errcode = 'SG001';
  end if;

  if private.is_member(invitation.organization_id) then
    raise exception 'Already a member of this organization'
      using errcode = 'SG002', detail = invitation.organization_id::text;
  end if;

  return invitation;
end;
$$;

-- API functions --------------------------------------------------------------

create function public.create_organization(name text, display_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  org_id uuid;
begin
  insert into public.organizations (name)
  values (btrim(create_organization.name))
  returning id into org_id;

  insert into public.memberships (organization_id, user_id, role, display_name)
  values (org_id, auth.uid(), 'owner', btrim(create_organization.display_name));

  return org_id;
end;
$$;

create function public.preview_invitation(token text)
returns table (organization_name text, role public.member_role)
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation public.invitations := private.usable_invitation(token);
begin
  return query
    select o.name, invitation.role
    from public.organizations o
    where o.id = invitation.organization_id;
end;
$$;

create function public.accept_invitation(token text, display_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  invitation public.invitations := private.usable_invitation(token);
begin
  insert into public.memberships (organization_id, user_id, role, display_name)
  values (
    invitation.organization_id,
    auth.uid(),
    invitation.role,
    btrim(accept_invitation.display_name)
  );

  update public.invitations set accepted_at = now() where id = invitation.id;

  return invitation.organization_id;
end;
$$;

-- Privileges -----------------------------------------------------------------
-- Start from nothing, because Supabase projects may grant access by default.

revoke all on public.organizations, public.memberships, public.invitations
  from public, anon, authenticated;

grant select on public.organizations, public.memberships to authenticated;

-- token_hash cannot be read; inviter, expiry and acceptance cannot be set.
grant select (id, organization_id, email, role, invited_by, expires_at, accepted_at, created_at)
  on public.invitations to authenticated;
grant insert (organization_id, email, role, token_hash)
  on public.invitations to authenticated;
grant delete on public.invitations to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.is_member(uuid),
  private.has_role(uuid, public.member_role)
  to authenticated;

revoke execute on function
  public.create_organization(text, text),
  public.preview_invitation(text),
  public.accept_invitation(text, text)
  from public, anon;
grant execute on function
  public.create_organization(text, text),
  public.preview_invitation(text),
  public.accept_invitation(text, text)
  to authenticated;

-- Policies -------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;

create policy "Members read their organization"
  on public.organizations for select to authenticated
  using (private.is_member(id));

create policy "Members read memberships of their organization"
  on public.memberships for select to authenticated
  using (private.is_member(organization_id));

create policy "Owners read invitations"
  on public.invitations for select to authenticated
  using (private.has_role(organization_id, 'owner'));

create policy "Owners create invitations"
  on public.invitations for insert to authenticated
  with check (private.has_role(organization_id, 'owner'));

create policy "Owners revoke pending invitations"
  on public.invitations for delete to authenticated
  using (private.has_role(organization_id, 'owner') and accepted_at is null);
