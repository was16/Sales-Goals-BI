-- S3b: sales sent by external systems, the tokens that authorize them, and seller codes.
-- Clients can only read these tables. Every write goes through a function that also logs it.

-- Tables ---------------------------------------------------------------------

-- Used by the column and by record_webhook_sale. Null for null.
create function private.is_external_id(value text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select char_length(value) between 1 and 100
    and value !~ '^[\s\ufeff]|[\s\ufeff]$'
    and value !~ '[[:cntrl:]]';
$$;

create type public.sale_source as enum ('manual', 'webhook');

alter table public.sales
  add column source public.sale_source not null default 'manual',
  -- The id of the sale in the system that sent it.
  add column external_id text check (private.is_external_id(external_id)),
  add constraint sales_external_id_only_from_webhook
    check ((source = 'webhook') = (external_id is not null)),
  add unique (organization_id, external_id);

create table public.webhook_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  label text not null check (label = btrim(label) and char_length(label) between 2 and 80),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index webhook_tokens_organization_id_idx on public.webhook_tokens (organization_id);

-- In its own table because every member with permission can read memberships.
create table public.seller_codes (
  -- No foreign key of its own to organizations, for the same reason as seller_permissions.
  organization_id uuid not null,
  seller_id uuid not null,
  code text not null,
  primary key (organization_id, seller_id),
  unique (organization_id, code),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id) on delete cascade
);

-- A webhook has no user: its entries identify the token instead.
alter table public.audit_log
  alter column actor_id drop not null,
  add constraint audit_log_has_an_author check (actor_id is not null or payload ? 'token_id');

-- Private helpers ------------------------------------------------------------

-- An identifier, not a key: it gives access to nothing.
create function private.new_seller_code()
returns text
language sql volatile
set search_path = ''
as $$
  select 'sel_' || left(replace(gen_random_uuid()::text, '-', ''), 12);
$$;

create function private.create_seller_code()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.seller_codes (organization_id, seller_id, code)
  values (new.organization_id, new.id, private.new_seller_code());
  return null;
end;
$$;

create trigger create_seller_code
  after insert on public.memberships
  for each row when (new.role = 'seller')
  execute function private.create_seller_code();

-- A code for the sellers that already exist.
insert into public.seller_codes (organization_id, seller_id, code)
select m.organization_id, m.id, private.new_seller_code()
from public.memberships m
where m.role = 'seller';

-- Like private.lock_organization, for functions that only owners can call.
create function private.lock_organization_as_owner(org_id uuid)
returns public.organizations
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations;
begin
  if not private.has_role(org_id, 'owner') then
    raise exception 'Only owners of this organization can do this' using errcode = '42501';
  end if;

  select o.* into org
  from public.organizations o
  where o.id = org_id
  for no key update;

  return org;
end;
$$;

-- API functions --------------------------------------------------------------
-- SG005 as in S2. SG014: unknown or revoked token. SG015: not the currency of the organization.
-- SG016: unknown seller code. SG017: the external id belongs to a different sale.
-- SG018: the seller cannot record sales. SG019: invalid external id.
-- The messages never include arguments, because Postgres logs them.

create function public.create_webhook_token(organization_id uuid, label text, token_hash text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_as_owner(organization_id);
  token_id uuid;
begin
  insert into public.webhook_tokens (organization_id, label, token_hash)
  values (org.id, create_webhook_token.label, create_webhook_token.token_hash)
  returning id into token_id;

  perform private.write_audit(
    org.id, 'token.created', 'webhook_token', token_id,
    jsonb_build_object('label', create_webhook_token.label)
  );
end;
$$;

-- Revoking a revoked token does nothing.
create function public.revoke_webhook_token(organization_id uuid, token_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_as_owner(organization_id);
  webhook_token public.webhook_tokens;
begin
  select t.* into webhook_token
  from public.webhook_tokens t
  where t.organization_id = org.id and t.id = revoke_webhook_token.token_id;

  if not found then
    raise exception 'Token not found' using errcode = 'SG014';
  end if;

  if webhook_token.revoked_at is not null then
    return;
  end if;

  update public.webhook_tokens t set revoked_at = now() where t.id = webhook_token.id;

  perform private.write_audit(
    org.id, 'token.revoked', 'webhook_token', webhook_token.id,
    jsonb_build_object('label', webhook_token.label)
  );
end;
$$;

-- The only function open to signed-out callers. The token takes the place of the user, so it is
-- checked before anything else, and every rule about the sale is enforced here.
-- Repeating a delivery returns the original sale, with created = false.
create function public.record_webhook_sale(
  token text,
  external_id text default null,
  seller_code text default null,
  amount numeric default null,
  currency text default null
)
returns table (number int, sold_on date, created boolean)
language plpgsql security definer
set search_path = ''
as $$
declare
  webhook_token public.webhook_tokens;
  org public.organizations;
  credited_id uuid;
  sale public.sales;
begin
  select t.* into webhook_token
  from public.webhook_tokens t
  where t.token_hash = private.hash_token(record_webhook_sale.token) and t.revoked_at is null;

  if not found then
    raise exception 'Unknown or revoked token' using errcode = 'SG014';
  end if;

  select o.* into org
  from public.organizations o
  where o.id = webhook_token.organization_id
  for no key update;

  -- It may have been revoked while this call waited for the lock.
  if not exists (
    select 1
    from public.webhook_tokens t
    where t.id = webhook_token.id and t.revoked_at is null
  ) then
    raise exception 'Unknown or revoked token' using errcode = 'SG014';
  end if;

  if private.is_external_id(record_webhook_sale.external_id) is not true then
    raise exception 'Invalid external id' using errcode = 'SG019';
  end if;

  if record_webhook_sale.currency is distinct from org.currency::text then
    raise exception 'Not the currency of the organization' using errcode = 'SG015';
  end if;

  select c.seller_id into credited_id
  from public.seller_codes c
  where c.organization_id = org.id and c.code = record_webhook_sale.seller_code;

  if not found then
    raise exception 'Unknown seller code' using errcode = 'SG016';
  end if;

  perform private.check_amount(record_webhook_sale.amount);

  select s.* into sale
  from public.sales s
  where s.organization_id = org.id and s.external_id = record_webhook_sale.external_id;

  if found then
    if sale.seller_id <> credited_id or sale.amount <> record_webhook_sale.amount then
      raise exception 'The external id belongs to a different sale' using errcode = 'SG017';
    end if;
    return query select sale.number, sale.sold_on, false;
    return;
  end if;

  -- After the search above, so that repeating an old delivery stays harmless.
  if not exists (
    select 1
    from public.seller_permissions p
    where p.organization_id = org.id
      and p.seller_id = credited_id
      and p.permission = 'record_sales'
  ) then
    raise exception 'The seller cannot record sales' using errcode = 'SG018';
  end if;

  update public.organizations o
  set sale_count = o.sale_count + 1
  where o.id = org.id
  returning o.sale_count into org.sale_count;

  insert into public.sales
    (organization_id, number, seller_id, amount, sold_on, source, external_id)
  values (
    org.id,
    org.sale_count,
    credited_id,
    record_webhook_sale.amount,
    private.day_at(org.time_zone, now()),
    'webhook',
    record_webhook_sale.external_id
  )
  returning * into sale;

  perform private.write_audit(org.id, 'sale.recorded', 'sale', sale.id, jsonb_build_object(
    'number', sale.number,
    'seller_id', sale.seller_id,
    'day', sale.sold_on,
    'currency', org.currency,
    'amount', sale.amount,
    'external_id', sale.external_id,
    'token_id', webhook_token.id
  ));

  return query select sale.number, sale.sold_on, true;
end;
$$;

-- Privileges -----------------------------------------------------------------

revoke all on public.webhook_tokens, public.seller_codes from public, anon, authenticated;
-- Every column except token_hash.
grant select (id, organization_id, label, created_at, revoked_at)
  on public.webhook_tokens to authenticated;
grant select on public.seller_codes to authenticated;

revoke execute on function
  private.is_external_id(text),
  private.new_seller_code(),
  private.create_seller_code(),
  private.lock_organization_as_owner(uuid),
  public.create_webhook_token(uuid, text, text),
  public.revoke_webhook_token(uuid, uuid),
  public.record_webhook_sale(text, text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function
  public.create_webhook_token(uuid, text, text),
  public.revoke_webhook_token(uuid, uuid)
  to authenticated;
grant execute on function
  public.record_webhook_sale(text, text, text, numeric, text)
  to anon;

-- Policies -------------------------------------------------------------------

alter table public.webhook_tokens enable row level security;
alter table public.seller_codes enable row level security;

create policy "Owners read webhook tokens"
  on public.webhook_tokens for select to authenticated
  using (private.has_role(organization_id, 'owner'));

create policy "Owners read seller codes"
  on public.seller_codes for select to authenticated
  using (private.has_role(organization_id, 'owner'));
