-- V2: products and services, the lines of each sale, and the ones of each return.
-- Clients can only read these tables. Every write goes through a function that also logs it.

-- Tables ---------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null
    check (name = btrim(name) and char_length(name) between 1 and 80 and name !~ '[[:cntrl:]]'),
  code text not null check (code ~ '^[A-Za-z0-9._-]{1,40}$'),
  price numeric(12, 2) not null check (price > 0 and price <> 'NaN'),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (organization_id, id)
);

create unique index products_name_idx on public.products (organization_id, lower(name));
create unique index products_code_idx on public.products (organization_id, lower(code));

-- What was sold. The name, the code and the price of the list are the ones of that moment.
-- Sales from before this migration have no lines.
create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sale_id uuid not null,
  position smallint not null check (position between 1 and 50),
  product_id uuid not null,
  name text not null,
  code text not null,
  list_price numeric(12, 2) not null,
  price numeric(12, 2) not null check (price > 0 and price <> 'NaN'),
  unique (organization_id, sale_id, position),
  unique (organization_id, sale_id, product_id),
  unique (organization_id, id),
  foreign key (organization_id, sale_id) references public.sales (organization_id, id),
  foreign key (organization_id, product_id) references public.products (organization_id, id)
);

create index sale_items_product_idx on public.sale_items (organization_id, product_id);

alter table public.sale_returns
  add unique (organization_id, id),
  -- The part of `amount` that the customer did not get back. It counts nowhere.
  add column fee numeric(12, 2) not null default 0 check (fee >= 0 and fee <= amount);

create table public.sale_return_items (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  return_id uuid not null,
  sale_item_id uuid not null,
  primary key (organization_id, return_id, sale_item_id),
  foreign key (organization_id, return_id) references public.sale_returns (organization_id, id),
  foreign key (organization_id, sale_item_id) references public.sale_items (organization_id, id)
);

create index sale_return_items_item_idx
  on public.sale_return_items (organization_id, sale_item_id);

-- Private helpers ------------------------------------------------------------
-- SG027: not a list of 1 to 50 lines. SG028: invalid value in a line. SG029: unknown product.
-- SG030: archived product. SG031: the total is above the limit. SG041: the same product twice.
-- The messages never include values, because Postgres logs them. `detail` has the positions of the
-- lines, from 0, and `hint` the name of the field.

-- A line of a sale or of a return, as the caller sent it. The price is null in a return.
create type private.line as (id text, price numeric);

-- Checks the type of each JSON value before its cast, whose error would have the value.
create function private.read_lines(lines jsonb, id_field text, priced boolean)
returns private.line[]
language plpgsql immutable security definer
set search_path = ''
as $$
declare
  result private.line[] := '{}';
  item jsonb;
  item_index int;
  invalid_field text;
begin
  -- On its own, because the length of anything else is an error.
  if lines is null or jsonb_typeof(lines) <> 'array' then
    raise exception 'Send a list of 1 to 50 lines' using errcode = 'SG027';
  end if;
  if jsonb_array_length(lines) not between 1 and 50 then
    raise exception 'Send a list of 1 to 50 lines' using errcode = 'SG027';
  end if;

  for item, item_index in
    select l.value, l.ordinality - 1
    from jsonb_array_elements(lines) with ordinality l
    order by l.ordinality
  loop
    -- A case checks its conditions in order.
    invalid_field := case
      when jsonb_typeof(item -> id_field) is distinct from 'string' then id_field
      when not priced then null
      when jsonb_typeof(item -> 'price') is distinct from 'number' then 'price'
      when (item -> 'price')::numeric <= 0
        or (item -> 'price')::numeric > 9999999999.99
        or (item -> 'price')::numeric <> round((item -> 'price')::numeric, 2) then 'price'
    end;
    if invalid_field is not null then
      raise exception 'Invalid value in a line'
        using errcode = 'SG028', detail = item_index::text, hint = invalid_field;
    end if;

    result := array_append(result, row(
      item ->> id_field,
      case when priced then (item -> 'price')::numeric end
    )::private.line);
  end loop;

  return result;
end;
$$;

-- The products of a sale for the log or, with a return, the ones that came back in it.
create function private.items_payload(org_id uuid, sale_id uuid, return_id uuid default null)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
    'name', i.name,
    'price', i.price,
    'list_price', i.list_price
  ) order by i.position)
  from public.sale_items i
  left join public.sale_return_items r
    on r.organization_id = i.organization_id
    and r.sale_item_id = i.id
    and r.return_id = items_payload.return_id
  where i.organization_id = org_id
    and i.sale_id = items_payload.sale_id
    and (items_payload.return_id is null or r.return_id is not null);
$$;

-- The common end of both ways to record a sale. Trusts its caller, which has already locked the
-- organization and checked the access and the seller.
create function private.add_sale(
  org public.organizations,
  credited_id uuid,
  lines private.line[],
  by_code boolean,
  external_id text default null,
  token_id uuid default null
)
returns public.sales
language plpgsql security definer
set search_path = ''
as $$
declare
  total numeric := (select sum(l.price) from unnest(lines) l);
  unknown_lines text;
  archived_lines text;
  repeated_lines text;
  new_number int;
  sale public.sales;
begin
  if total > 9999999999.99 then
    raise exception 'The total is above the limit' using errcode = 'SG031';
  end if;

  select
    string_agg((l.ordinality - 1)::text, ',' order by l.ordinality) filter (where l.product_id is null),
    string_agg((l.ordinality - 1)::text, ',' order by l.ordinality)
      filter (where l.archived_at is not null),
    -- Every line after the first one with the same product.
    string_agg((l.ordinality - 1)::text, ',' order by l.ordinality) filter (where l.times > 1)
  into unknown_lines, archived_lines, repeated_lines
  from (
    select
      u.ordinality,
      p.id as product_id,
      p.archived_at,
      row_number() over (partition by p.id order by u.ordinality) as times
    from unnest(lines) with ordinality u
    left join public.products p
      on p.organization_id = org.id
      and lower(case when by_code then p.code else p.id::text end) = lower(u.id)
  ) l;

  if unknown_lines is not null then
    raise exception 'Unknown product' using errcode = 'SG029', detail = unknown_lines;
  end if;
  if archived_lines is not null then
    raise exception 'Archived product' using errcode = 'SG030', detail = archived_lines;
  end if;
  if repeated_lines is not null then
    raise exception 'Repeated product' using errcode = 'SG041', detail = repeated_lines;
  end if;

  update public.organizations o
  set sale_count = o.sale_count + 1
  where o.id = org.id
  returning o.sale_count into new_number;

  insert into public.sales
    (organization_id, number, seller_id, amount, sold_on, source, external_id)
  values (
    org.id,
    new_number,
    credited_id,
    total,
    private.day_at(org.time_zone, now()),
    (case when add_sale.token_id is null then 'manual' else 'webhook' end)::public.sale_source,
    add_sale.external_id
  )
  returning * into sale;

  insert into public.sale_items (
    organization_id, sale_id, position, product_id, name, code, list_price, price
  )
  select org.id, sale.id, l.ordinality, p.id, p.name, p.code, p.price, l.price
  from unnest(lines) with ordinality l
  join public.products p
    on p.organization_id = org.id
    and lower(case when by_code then p.code else p.id::text end) = lower(l.id);

  perform private.write_audit(org.id, 'sale.recorded', 'sale', sale.id, jsonb_build_object(
    'number', sale.number,
    'seller_id', sale.seller_id,
    'day', sale.sold_on,
    'currency', org.currency,
    'amount', sale.amount,
    'items', private.items_payload(org.id, sale.id)
  ) || case
    when add_sale.token_id is null then '{}'
    else jsonb_build_object('external_id', sale.external_id, 'token_id', add_sale.token_id)
  end);

  return sale;
end;
$$;

-- What both functions that write a product check. `product_id` is null for a new one.
-- The checks of the table do the same, but their errors have the values.
create function private.check_product(
  org_id uuid,
  product_id uuid,
  name text,
  price numeric,
  code text
)
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if check_product.name is null
    or check_product.name <> btrim(check_product.name)
    or char_length(check_product.name) not between 1 and 80
    or check_product.name ~ '[[:cntrl:]]' then
    raise exception 'Invalid name' using errcode = 'SG039';
  end if;

  if check_product.code is null or check_product.code !~ '^[A-Za-z0-9._-]{1,40}$' then
    raise exception 'Invalid code' using errcode = 'SG040';
  end if;

  perform private.check_amount(check_product.price);

  if exists (
    select 1
    from public.products p
    where p.organization_id = org_id
      and lower(p.name) = lower(check_product.name)
      and p.id is distinct from check_product.product_id
  ) then
    raise exception 'The name is used by another product' using errcode = 'SG035';
  end if;

  if exists (
    select 1
    from public.products p
    where p.organization_id = org_id
      and lower(p.code) = lower(check_product.code)
      and p.id is distinct from check_product.product_id
  ) then
    raise exception 'The code is used by another product' using errcode = 'SG036';
  end if;
end;
$$;

-- API functions for products -------------------------------------------------
-- SG005 as in S2. SG035: the name is used by another product. SG036: so is the code.
-- SG037: the organization has 1,000 products. SG038: product not found. SG039: invalid name.
-- SG040: invalid code.

-- Without a code, it gets a random one.
create function public.create_product(
  organization_id uuid,
  name text,
  price numeric,
  code text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  product public.products;
begin
  -- The API returns at most 1,000 rows, so more would disappear without notice.
  if (select count(*) from public.products p where p.organization_id = org.id) >= 1000 then
    raise exception 'The organization has 1,000 products' using errcode = 'SG037';
  end if;

  product.code := coalesce(
    create_product.code,
    'prd_' || left(replace(gen_random_uuid()::text, '-', ''), 12)
  );
  perform private.check_product(
    org.id, null, create_product.name, create_product.price, product.code
  );

  insert into public.products (organization_id, name, code, price)
  values (org.id, create_product.name, product.code, create_product.price)
  returning * into product;

  perform private.write_audit(org.id, 'product.created', 'product', product.id, jsonb_build_object(
    'name', product.name,
    'code', product.code,
    'price', product.price,
    'currency', org.currency
  ));
end;
$$;

-- Past sales keep what they had. Changing nothing does nothing.
create function public.update_product(
  organization_id uuid,
  product_id uuid,
  name text,
  price numeric,
  code text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  old_product public.products;
  new_product public.products;
begin
  select p.* into old_product
  from public.products p
  where p.organization_id = org.id and p.id = update_product.product_id;

  if not found then
    raise exception 'Product not found' using errcode = 'SG038';
  end if;

  perform private.check_product(
    org.id, old_product.id, update_product.name, update_product.price, update_product.code
  );

  if update_product.name = old_product.name
    and update_product.price = old_product.price
    and update_product.code = old_product.code then
    return;
  end if;

  update public.products p
  set name = update_product.name, price = update_product.price, code = update_product.code
  where p.id = old_product.id
  returning * into new_product;

  perform private.write_audit(
    org.id, 'product.updated', 'product', new_product.id,
    jsonb_build_object(
      'currency', org.currency,
      'old', jsonb_build_object(
        'name', old_product.name, 'code', old_product.code, 'price', old_product.price
      ),
      'new', jsonb_build_object(
        'name', new_product.name, 'code', new_product.code, 'price', new_product.price
      )
    )
  );
end;
$$;

-- An archived product cannot be sold. Archiving it again does nothing.
create function public.set_product_archived(
  organization_id uuid,
  product_id uuid,
  archived boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  product public.products;
begin
  select p.* into product
  from public.products p
  where p.organization_id = org.id and p.id = set_product_archived.product_id;

  if not found then
    raise exception 'Product not found' using errcode = 'SG038';
  end if;

  if archived is null then
    raise exception 'Say whether it is archived' using errcode = '22004';
  end if;

  if archived = (product.archived_at is not null) then
    return;
  end if;

  update public.products p
  set archived_at = case when archived then now() end
  where p.id = product.id;

  perform private.write_audit(
    org.id, case when archived then 'product.archived' else 'product.restored' end,
    'product', product.id,
    jsonb_build_object('name', product.name, 'code', product.code)
  );
end;
$$;

-- API functions for sales ----------------------------------------------------
-- The old versions had an amount instead of products. Left there, they would still be callable.
-- SG032: products for a sale without them, or only an amount for a sale with them.
-- SG033: already returned. SG034: the refund is above the value of the products.

drop function public.record_sale(uuid, numeric, uuid);
drop function public.return_sale(uuid, uuid, numeric);
drop function public.record_webhook_sale(text, text, text, numeric, text);

-- Returns the number of the sale. Each item has product_id and price.
create function public.record_sale(organization_id uuid, items jsonb, seller_id uuid default null)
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

  sale := private.add_sale(
    org, credited_id, private.read_lines(record_sale.items, 'product_id', true), false
  );
  return sale.number;
end;
$$;

-- `amount` is the money given back. Each item has sale_item_id.
-- The products leave the sale at their full price, and the money kept is only recorded as a fee.
create function public.return_sale(
  organization_id uuid,
  sale_id uuid,
  amount numeric,
  items jsonb default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization_for(organization_id, 'return_sales');
  sale public.sales := private.writable_sale(org.id, sale_id);
  today date := private.day_at(org.time_zone, now());
  has_lines boolean;
  lines private.line[];
  problems text;
  value numeric;
  returned numeric;
  new_return_id uuid;
begin
  if sale.canceled_at is not null then
    raise exception 'The sale is canceled' using errcode = 'SG009';
  end if;

  if sale.sold_on >= today then
    raise exception 'Returns start on the day after the sale' using errcode = 'SG012';
  end if;

  has_lines := exists (
    select 1
    from public.sale_items i
    where i.organization_id = org.id and i.sale_id = sale.id
  );
  if has_lines <> (return_sale.items is not null) then
    raise exception 'Sales with products are returned by product, and the others by amount'
      using errcode = 'SG032';
  end if;

  if has_lines then
    lines := private.read_lines(return_sale.items, 'sale_item_id', false);

    -- Not a line of this sale, or repeated.
    select min(l.ordinality - 1)::text into problems
    from (
      select u.ordinality, u.id, row_number() over (partition by lower(u.id) order by u.ordinality) as times
      from unnest(lines) with ordinality u
    ) l
    left join public.sale_items i
      on i.organization_id = org.id and i.sale_id = sale.id and i.id::text = lower(l.id)
    where i.id is null or l.times > 1;
    if problems is not null then
      raise exception 'Invalid value in a line'
        using errcode = 'SG028', detail = problems, hint = 'sale_item_id';
    end if;

    select string_agg((l.ordinality - 1)::text, ',' order by l.ordinality) into problems
    from unnest(lines) with ordinality l
    join public.sale_items i
      on i.organization_id = org.id and i.sale_id = sale.id and i.id::text = lower(l.id)
    where exists (
      select 1
      from public.sale_return_items t
      join public.sale_returns r on r.organization_id = t.organization_id and r.id = t.return_id
      where t.organization_id = org.id and t.sale_item_id = i.id and r.canceled_at is null
    );
    if problems is not null then
      raise exception 'Already returned' using errcode = 'SG033', detail = problems;
    end if;

    select sum(i.price) into value
    from unnest(lines) l
    join public.sale_items i
      on i.organization_id = org.id and i.sale_id = sale.id and i.id::text = lower(l.id);

    -- Not check_amount, because the refund can be zero.
    if amount is null or amount = 'NaN' or amount < 0 or amount <> round(amount, 2) then
      raise exception 'Invalid amount' using errcode = 'SG005';
    end if;
    if amount > value then
      raise exception 'The refund is above the value of the products' using errcode = 'SG034';
    end if;
  else
    perform private.check_amount(amount);
    value := amount;

    -- The sum of no rows is null, which would skip the check below.
    select coalesce(sum(r.amount), 0) into returned
    from public.sale_returns r
    where r.organization_id = org.id and r.sale_id = sale.id and r.canceled_at is null;

    if value > sale.amount - returned then
      raise exception 'The return is above the amount left' using errcode = 'SG013';
    end if;
  end if;

  insert into public.sale_returns (organization_id, sale_id, amount, fee, returned_on)
  values (org.id, sale.id, value, value - return_sale.amount, today)
  returning id into new_return_id;

  if has_lines then
    insert into public.sale_return_items (organization_id, return_id, sale_item_id)
    select org.id, new_return_id, l.id::uuid
    from unnest(lines) l;
  end if;

  perform private.write_audit(org.id, 'return.recorded', 'sale_return', new_return_id, jsonb_build_object(
    'sale_number', sale.number,
    'seller_id', sale.seller_id,
    'day', today,
    'currency', org.currency,
    'amount', value
  ) || case
    when has_lines then jsonb_build_object(
      'fee', value - return_sale.amount,
      'items', private.items_payload(org.id, sale.id, new_return_id)
    )
    else '{}'
  end);
end;
$$;

-- Same as in S3b, with products instead of an amount. Each item has product_code and price.
create function public.record_webhook_sale(
  token text,
  external_id text default null,
  seller_code text default null,
  currency text default null,
  items jsonb default null
)
returns table (number int, sold_on date, created boolean)
language plpgsql security definer
set search_path = ''
as $$
declare
  webhook_token public.webhook_tokens;
  org public.organizations;
  credited_id uuid;
  lines private.line[];
  line_count bigint;
  is_same boolean;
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

  lines := private.read_lines(record_webhook_sale.items, 'product_code', true);

  select s.* into sale
  from public.sales s
  where s.organization_id = org.id and s.external_id = record_webhook_sale.external_id;

  -- Compared with what the sale kept, and before looking for the products, so that repeating an
  -- old delivery stays harmless after they are renamed or archived.
  if found then
    select count(*) into line_count
    from public.sale_items i
    where i.organization_id = org.id and i.sale_id = sale.id;

    if line_count = 0 then
      is_same := sale.amount = (select sum(l.price) from unnest(lines) l);
    else
      is_same := line_count = cardinality(lines) and not exists (
        select lower(i.code), i.price
        from public.sale_items i
        where i.organization_id = org.id and i.sale_id = sale.id
        except all
        select lower(l.id), l.price
        from unnest(lines) l
      );
    end if;

    if sale.seller_id <> credited_id or not is_same then
      raise exception 'The external id belongs to a different sale' using errcode = 'SG017';
    end if;
    return query select sale.number, sale.sold_on, false;
    return;
  end if;

  -- After the search above, for the same reason.
  if not exists (
    select 1
    from public.seller_permissions p
    where p.organization_id = org.id
      and p.seller_id = credited_id
      and p.permission = 'record_sales'
  ) then
    raise exception 'The seller cannot record sales' using errcode = 'SG018';
  end if;

  sale := private.add_sale(
    org, credited_id, lines, true, record_webhook_sale.external_id, webhook_token.id
  );
  return query select sale.number, sale.sold_on, true;
end;
$$;

-- Privileges -----------------------------------------------------------------

revoke all on public.products, public.sale_items, public.sale_return_items
  from public, anon, authenticated;
grant select on public.products, public.sale_items, public.sale_return_items to authenticated;

revoke execute on function
  private.read_lines(jsonb, text, boolean),
  private.items_payload(uuid, uuid, uuid),
  private.add_sale(public.organizations, uuid, private.line[], boolean, text, uuid),
  private.check_product(uuid, uuid, text, numeric, text),
  public.create_product(uuid, text, numeric, text),
  public.update_product(uuid, uuid, text, numeric, text),
  public.set_product_archived(uuid, uuid, boolean),
  public.record_sale(uuid, jsonb, uuid),
  public.return_sale(uuid, uuid, numeric, jsonb),
  public.record_webhook_sale(text, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.create_product(uuid, text, numeric, text),
  public.update_product(uuid, uuid, text, numeric, text),
  public.set_product_archived(uuid, uuid, boolean),
  public.record_sale(uuid, jsonb, uuid),
  public.return_sale(uuid, uuid, numeric, jsonb)
  to authenticated;
grant execute on function
  public.record_webhook_sale(text, text, text, text, jsonb)
  to anon;

-- Policies -------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.sale_items enable row level security;
alter table public.sale_return_items enable row level security;

create policy "Members who can record sales read products"
  on public.products for select to authenticated
  using (private.can(organization_id, 'record_sales'));

-- The subqueries go through the policies of sales and of returns.
create policy "Members read the lines of the sales they can read"
  on public.sale_items for select to authenticated
  using (exists (
    select 1 from public.sales s
    where s.organization_id = sale_items.organization_id and s.id = sale_items.sale_id
  ));

create policy "Members read the lines of the returns they can read"
  on public.sale_return_items for select to authenticated
  using (exists (
    select 1 from public.sale_returns r
    where r.organization_id = sale_return_items.organization_id
      and r.id = sale_return_items.return_id
  ));
