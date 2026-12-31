# Spec — Products and new sale (V2)

> **Story:** [story-v2-products.md](story-v2-products.md) (rev. 4)
> **Status:** IMPLEMENTED (2026-12-31), rev. 4: without quantities, asked by the user after testing. APPROVED (rev. 3, score 4.8, 2026-12-31). Approved in round 2; rev. 3 only settles its LOW findings
> **Branch:** `feat/v2-products`
> **Complexity:** COMPLEX. 1 migration, 1 new page, 1 new shared component, changed contract of the webhook, new seed. No new dependency.

---

## 1. Overview

Owners and managers get a list of products in Settings. Recording a sale, by hand or through the webhook, takes products, each one once and with its price, and the database works out the amount. There are no quantities, because the products are services. A return takes some of those products. The page of a sale and the audit log show them.

### 1.1 Why the dashboard and TV mode do not change

They read `sales.amount` and `sale_returns.amount`. The first stays the total of the sale. The second is the full value of the returned products, so with every one back the returns add up exactly to the sale, also over several returns. That is what `having sum(r.amount) = s.amount` already looks for (`20261230120000_working_days.sql:365`, `20261231120000_tv_mode.sql:116`). The money kept is a new column, `sale_returns.fee`, that neither reads. For the same reason, `sales_total` and the flag `canReturn` (`src/server/sales/view.ts:49`) stay as they are: an amount is left exactly while products are left.

The triggers that tell the TV about a change are on `sales` and `sale_returns`, which keep getting a row for each sale and return.

## 2. Requirements

### 2.1 Functional

- **FR-1** Products with name, code, price and archived state, created, changed, archived and restored by owners and managers, on a page inside Settings. *(D1, D6, D11–D14, D19, D22; AC1)*
- **FR-2** Only owners and managers write products, in the app and in the database. Only people who can record sales read them. *(D21; AC2, AC3)*
- **FR-3** The form of a new sale has lines with product and price, a total that follows them, and keeps everything after an error. *(D2, D3, D20; AC4, AC5)*
- **FR-4** `record_sale` takes lines and works out the amount. Sellers record only for themselves. *(D4, D9, D14; AC5, AC6, AC8)*
- **FR-5** Without active products, a message takes the place of the form. *(AC7)*
- **FR-6** Each line keeps the name, code and list price of its moment. *(D10; AC9)*
- **FR-7** The page of a sale shows its lines, and says when there are none. *(D3, D15; AC9, AC11)*
- **FR-8** `return_sale` takes lines of the sale and the money given back. The difference is a fee. Sales without lines are returned by amount. *(D5, D5a, D5b, D15; AC10, AC10a, AC11)*
- **FR-9** The webhook takes `items`, and its errors name the position, the field and the code. *(D6–D8, D13; AC12)*
- **FR-10** A repeated delivery is recognized by its lines. *(D17; AC13)*
- **FR-11** Audit entries for products, and the lines in those of sales and returns. *(D18; AC14)*
- **FR-12** The Integrations page and the README explain the new payload. *(AC16)*
- **FR-13** The form of the currency says that prices keep their numbers. *(D16; AC15a)*
- **FR-14** Demo data with products. *(D23; AC15)*

### 2.2 Non-functional

- **NFR-1** The rules are enforced by the database functions, not only by Zod and the page. *(AC2, AC8, AC10)*
- **NFR-2** No function answers with the values it received: messages are fixed texts, and the position and the field go in `detail` and `hint`, because Postgres logs them. *(story §2)*
- **NFR-3** Usable at 360, 1024 and 1440 px, in both themes, with the keyboard. Errors are tied to their fields. *(AC17)*

### 2.3 Constraints

- **CON-1** Every tenant table has `organization_id` and RLS. Clients only read; every write goes through a function that logs it.
- **CON-2** Validation with Zod at every server entry. Business rules in `src/server/`.
- **CON-3** The migration is applied to the local Supabase only.
- **CON-4** No new dependency. The dialog uses `radix-ui`, like `sheet.tsx`.

### 2.4 Extensions to the story

None.

## 3. Technical approach

### 3.1 Migration `supabase/migrations/20270102120000_products.sql`

**Tables**

```sql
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
```

`fee <= amount` also refuses `NaN`, which Postgres sorts above every number.

**Private helpers** (`security definer`, empty `search_path`, granted to nobody)

```sql
create type private.line as (id text, price numeric);
```

- `private.read_lines(lines jsonb, id_field text, priced boolean) → private.line[]`, in the order of the input. Checks the JSON type of each value before any cast, so that a cast error never logs a value.
  - Null, not an array, or not between 1 and 50 lines: `SG027`. The type is checked in its own `if`, before the length.
  - `id_field` is not a string: `SG028`. If `priced`, `price` is not a JSON number, not greater than zero, above 9999999999.99, or with more than two decimals: `SG028`.
  - The position goes in `detail`, from 0, and the name of the field of `SG028` in `hint`. `SG028` stops at the first problem, because the app has already found them all. `SG029`, `SG030`, `SG033` and `SG041` have every position with that problem, such as `0,2`.
- `private.add_sale(org public.organizations, credited_id uuid, lines private.line[], by_code boolean, external_id text default null, token_id uuid default null) → public.sales`. The common end of both ways to record a sale. The caller has already locked the organization and checked the access.
  1. The sum of the prices is above 9999999999.99: `SG031`.
  2. Finds the product of each line in the organization, by `lower(code)` or by `id::text`, both against `lower(line.id)`. Some do not exist: `SG029`, with all their positions. If they all exist but some are archived: `SG030`, with all of theirs. The same product again, compared by its id and not by the text received: `SG041`, with the positions after the first one.
  3. Adds 1 to `sale_count`, inserts the sale (`source` is `webhook` when there is a `token_id`) and its lines with positions from 1.
  4. Logs `sale.recorded` with the fields of today, `items`, and, for the webhook, `external_id` and `token_id`.
- `private.items_payload(...)`: the array `[{ name, price, list_price }]` of a sale or of a return, for the log.

**API functions** (`security definer`, empty `search_path`)

The three old signatures are dropped first: `record_sale(uuid, numeric, uuid)`, `return_sale(uuid, uuid, numeric)` and `record_webhook_sale(text, text, text, numeric, text)`.

| Function | Granted to | Behavior |
| --- | --- | --- |
| `create_product(organization_id uuid, name text, price numeric, code text default null) → void` | `authenticated` | `private.lock_organization` (`42501` for sellers and non-members). 1,000 products already: `SG037`. Null code: `prd_` and 12 hexadecimal digits of a random uuid, as seller codes. A name or a code outside the checks of the table, or a null name: `SG039` and `SG040`, before the insert, because the error of a table check has the values. Name used: `SG035`. Code used: `SG036`. `check_amount(price)`. Logs `product.created` |
| `update_product(organization_id uuid, product_id uuid, name text, price numeric, code text) → void` | `authenticated` | Same access. Not in the organization: `SG038`. Same checks, without counting itself. A null code: `SG040`. Nothing changed: returns without logging. Logs `product.updated`. Works for an archived product too |
| `set_product_archived(organization_id uuid, product_id uuid, archived boolean) → void` | `authenticated` | Same access and `SG038`. Already so: returns without logging. Logs `product.archived` or `product.restored` |
| `record_sale(organization_id uuid, items jsonb, seller_id uuid default null) → int` | `authenticated` | Access and seller exactly as today (`20261227120000_sales_and_permissions.sql:206-227`). Then `read_lines(items, 'product_id', true)` and `add_sale` |
| `return_sale(organization_id uuid, sale_id uuid, amount numeric, items jsonb default null) → void` | `authenticated` | Below |
| `record_webhook_sale(token text, external_id text default null, seller_code text default null, currency text default null, items jsonb default null) → table (number int, sold_on date, created boolean)` | `anon` | Below |

`return_sale` starts as today: access, `writable_sale`, `SG009` and `SG012`. `amount` is the money given back. Then:

- **The sale has no lines.** `items` not null: `SG032`. The rest is the code of today, with `fee` 0.
- **The sale has lines.** `items` null: `SG032`. Otherwise:
  1. `read_lines(items, 'sale_item_id', false)`.
  2. A line that is not of this sale, or that is repeated: `SG028` with `sale_item_id`.
  3. Lines that are in a return that is not canceled: `SG033`.
  4. `value` is the sum of their prices. `amount` null, `NaN`, below zero or with more than two decimals: `SG005`. Above `value`: `SG034`.
  5. Inserts the return with `amount = value` and `fee = value - amount`, and its lines. Logs `return.recorded` with `amount` = `value`, `fee` and `items`, the returned ones.

`cancel_return` needs no change: lines and amounts only count while `canceled_at` is null. Its entry in the log keeps `amount`, the value.

`record_webhook_sale` keeps its first steps: token, lock, token again, external id, currency and seller (`20261228120000_sales_webhook.sql:187-224`). Then:

1. `read_lines(items, 'product_code', true)`.
2. A sale with that `external_id` exists. It is the same delivery if the seller is the same and, when the sale has lines, both have the same number of lines and `select lower(code), price … except all …` between them is empty; when it has none, the totals are equal. Then it returns the original with `created = false`. Otherwise: `SG017`. This comes before looking for products, so an old delivery stays valid after a product is renamed or archived.
3. The seller cannot record sales: `SG018`.
4. `add_sale` by code.

| Code | Meaning |
| --- | --- |
| SG027 | Not a list of 1 to 50 lines |
| SG028 | Invalid value in a line |
| SG029 | Unknown product |
| SG030 | Archived product |
| SG031 | The total is above the limit |
| SG032 | Products for a sale without them, or only an amount for a sale with them |
| SG033 | Already returned |
| SG034 | The refund is above the value of the products |
| SG035 | The name is used by another product |
| SG036 | The code is used by another product |
| SG037 | The organization has 1,000 products |
| SG038 | Product not found |
| SG039 | Invalid name of a product |
| SG040 | Invalid code of a product |
| SG041 | The same product twice in a sale |

**Audit payloads**

| Action | Entity | Payload |
| --- | --- | --- |
| `product.created` | `product` | `name`, `code`, `price`, `currency` |
| `product.updated` | `product` | `currency`, `old` and `new`, each with `name`, `code`, `price` |
| `product.archived`, `product.restored` | `product` | `name`, `code` |
| `sale.recorded` | as today | plus `items` |
| `return.recorded` | as today | plus `items` and `fee`, only for sales with lines |

**Policies and grants**

```sql
revoke all on public.products, public.sale_items, public.sale_return_items
  from public, anon, authenticated;
grant select on public.products, public.sale_items, public.sale_return_items to authenticated;
-- RLS enabled on the three tables.
create policy "Members who can record sales read products"
  on public.products for select to authenticated
  using (private.can(organization_id, 'record_sales'));
-- The subqueries go through the policies of sales and of returns.
create policy "Members read the lines of the sales they can read"
  on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s
    where s.organization_id = sale_items.organization_id and s.id = sale_items.sale_id));
create policy "Members read the lines of the returns they can read"
  on public.sale_return_items for select to authenticated
  using (exists (select 1 from public.sale_returns r
    where r.organization_id = sale_return_items.organization_id and r.id = sale_return_items.return_id));
```

`execute` is revoked from `public`, `anon` and `authenticated` on every new function, and granted as in the table above.

### 3.2 Data access

| Table | Select | Insert, update, delete |
| --- | --- | --- |
| `products` | Owners, managers, and sellers with `record_sales` | Only the functions |
| `sale_items` | Whoever can read the sale | Only the functions |
| `sale_return_items` | Whoever can read the return | Only the functions |

**Rollback SQL** (kept here only). Sales and returns keep their amounts; products, lines and fees are lost.

```sql
drop function public.create_product(uuid, text, numeric, text);
drop function public.update_product(uuid, uuid, text, numeric, text);
drop function public.set_product_archived(uuid, uuid, boolean);
drop function private.check_product(uuid, uuid, text, numeric, text);
drop function public.record_sale(uuid, jsonb, uuid);
drop function public.return_sale(uuid, uuid, numeric, jsonb);
drop function public.record_webhook_sale(text, text, text, text, jsonb);
drop function private.add_sale(public.organizations, uuid, private.line[], boolean, text, uuid);
drop function private.read_lines(jsonb, text, boolean);
-- And private.items_payload, with its final arguments.
drop type private.line;
drop table public.sale_return_items;
alter table public.sale_returns
  drop column fee, drop constraint sale_returns_organization_id_id_key;
drop table public.sale_items;
drop table public.products;
-- Then run again, from the earlier migrations, the statements that create, revoke and grant. Without
-- the revoke, anon could execute them, which is the default for new functions in public:
--   20261227120000_sales_and_permissions.sql: record_sale(uuid, numeric, uuid), return_sale(uuid, uuid, numeric),
--     and their lines of the block of privileges
--   20261228120000_sales_webhook.sql: record_webhook_sale(text, text, text, numeric, text)
```

### 3.3 `src/server/form.ts` and field names

`z.flattenError` only keeps the first part of the path, so every problem of a line would be one `items`. A shared `fieldName(path)` in `src/server/field-name.ts` turns `["items", 1, "price"]` into `items[1].price`, with positions from 0. `parseForm` builds `errors` from `error.issues` with it, and `payloadErrors` uses it too, also for unknown fields inside an item. Names without a list stay as today. *(FR-3, FR-9)*

### 3.4 `src/server/products/`

- `schema.ts`: `createProductSchema` (`organizationId`, `name`, `price` with `amountSchema`, `code`, where an empty text becomes undefined), `updateProductSchema` (plus `productId`, with a required code) and `archiveProductSchema` (`organizationId`, `productId`, `archived` from `"true"` or `"false"`). The limits are the ones of the table. The code message: "Use 1 to 40 letters, digits, dots, hyphens or underscores."
- `service.ts` (`server-only`):
  - `getProducts(orgId)`: `requireManager`, `{ currency, products: { id, name, code, price, archived }[] }`, by name, active first.
  - `getSellableProducts(orgId)`: `requirePermission(orgId, "record_sales")`, the active ones, by name, `{ id, name, price }`.
  - `createProduct`, `updateProduct`, `archiveProduct`: `requireManager`, then the function. `productError` gives `{ errors }` for `name` (`SG035`, `SG039`), `code` (`SG036`, `SG040`) and `price` (`SG005`), and `{ error }` for `42501`, `SG037` and `SG038`. It rethrows anything else.
- `actions.ts`: one action for each. They revalidate the page of products and the Sales page, and return `success`, for example `"Installation created."`.

### 3.5 `src/server/sales/`

- `recordSaleSchema`: `organizationId`, `sellerId` as today, and `items`, a text with JSON: `[{ productId, price }]`, with the values as typed. Invalid JSON is an invalid list. Price: `amountSchema`. 1 to 50 lines, and a repeated `productId` is an error on the later line.
- `returnSaleSchema`: `amount`, and an optional `items` with `[{ saleItemId }]`. A new `refundSchema` in `src/server/amount.ts` is `amountSchema` that also takes zero. Without `items`, the schema refuses zero with the message of today, in the field.
- `salesError` keeps giving a message for the codes of today, and the new codes give `{ message }` or `{ errors }`, which the actions return as they are:

| Code | Where | Text |
| --- | --- | --- |
| `SG027` | `items` | "Add from 1 to 50 products." or, in a return, "Choose at least one product." |
| `SG028` | `items[n].<field>` | "Check this value." |
| `SG029` | `items[n].productId` | "This product was not found." |
| `SG030` | `items[n].productId` | "This product was archived." |
| `SG031` | message | "The total goes up to 9999999999.99." |
| `SG032` | message | "This page is out of date. Reload it and try again." |
| `SG033` | `items[n].saleItemId` | "This was already returned." |
| `SG034` | `amount` | "The refund is higher than the value of these products." |
| `SG041` | `items[n].productId` | "This product is already in the sale." |

  `n` is each position of `detail`. The fields of the database become those of the form: `product_id` → `productId`, `sale_item_id` → `saleItemId`.
- `getSales` also returns `products` (from `getSellableProducts`), only for people with `record_sales`, and null for the others.
- `getSale` also reads the lines, by position, and the lines of the returns. `view.ts` gives each line `{ id, name, code, price, listPrice, returned }`, where `returned` leaves out canceled returns, and each return `{ fee, refunded, items: string[] }`, with the names. Sums are in cents.

### 3.6 Pages

**`src/components/ui/dialog.tsx`** — over the `Dialog` of `radix-ui`, in the style of `sheet.tsx`: `Dialog`, `DialogTrigger`, `DialogContent` (centered, at most `max-w-md`, `max-h-[calc(100dvh-2rem)]` with its own scrolling, close button), `DialogTitle`, `DialogDescription`. Only the parts used.

**`src/app/org/[orgId]/settings/products/page.tsx` and `product-forms.tsx`** — title "Products and services", a link back to Settings, and "New product". A table with name and code in one cell, price, "Archived" badge, and the buttons "Edit" and "Archive" or "Restore", whose names for screen readers include the product. The buttons go below the name on narrow screens. "New product" and "Edit" open the dialog with name, price and code; when creating, the code says "Leave it empty to create one", and when editing, "A new price or code applies only to the next sales." The dialog closes when the action succeeds, and the message of success is a `role="status"` on the page. An empty list explains what products are for.

**`settings/page.tsx`** — a card "Products and services" with one line of text and the link. `CurrencyForm` gets `hasProducts` (from `getSettings`, one more query with `limit(1)`) and then says: "The prices of the products keep their numbers."

**`sales/sales-forms.tsx`** — `RecordSaleForm` gets `products`, `currency` and `sellerName` (the name of the person, for sellers).
- The form is sent with `submitWith`, which moves from `calendar-forms.tsx:24-34` to `src/lib/submit-with.ts`, and not with `action`: React resets a form after its action, also after an error, and that would show the first option of each select again. The button gets `pending` from `useActionState`, because `useFormStatus` does not work without an action.
- The lines are React state, and a hidden field `items` sends them as JSON. The fields inside the form, seller included, are a component whose `key` is a counter that only goes up when a sale was recorded, like `addedCount` in `calendar-forms.tsx:148-154`. So a recorded sale empties the form, and an error after it loses nothing.
- Each line has an id in the state. When sending, the form keeps the ids in the order in which they were sent, and finds the line of `items[n]` by that order. An error stays with its line when another one is removed, and disappears when its own line changes.
- Each line is a `fieldset` with the legend "Product 1": the select, the price and "Remove", which is disabled with one line. Choosing a product fills in its price. A product chosen in another line is disabled in the select. When the price differs from the list, a text under it shows "List price: R$250.00".
- "Add product" adds a line and moves the focus to its select. "Remove" moves the focus to "Add product". At 50 lines, or with every product already chosen, "Add product" is disabled.
- The total is an `<output>`, in cents, with "—" while a line is incomplete. It is only information: the database works out the amount.
- Sellers see "Seller" with their own name as text.
- Without products (AC7): "There are no products to sell yet." Owners and managers also get a link to the list; sellers get "Ask an owner or a manager to add them."

**`sales/[number]/page.tsx` and `sale-forms.tsx`**
- A card "Products" with a table: product and code, and price, with "List price: …" when it was different. Without lines: "This sale was recorded before the app had products."
- `ReturnSaleForm` has two forms. Without lines, the one of today. With lines, a `fieldset` "What came back" with one checkbox for each line not returned yet, with its name and price, none marked at the start, and "Amount to refund", which follows the value of the marked ones until the person changes it, and again after the marks change. Under it: "Value of these products: R$500.00." and, when the refund is lower, "R$50.00 is recorded as a fee. The sale still loses the whole value." Only marked lines are sent, with `submitWith`, and errors find their line as in the new sale. With none, the form says "Choose at least one product." The `key` of the form is made of the lines not returned yet, so marks and refund start again when a return is registered or canceled.
- The list of returns shows the names of the products, and "R$450.00 refunded, R$50.00 fee" when there is a fee.

**`integrations/page.tsx`** — the example has `items` with the code and price of the first active product (new in `getIntegrations`), or `PRODUCT_CODE`, 100.00 and a sentence with a link to the list. It says that the codes are on that page.

### 3.7 Webhook

- `webhookSaleSchema`: `amount` leaves, `items` is an array of 1 to 50 strict objects with `product_code` (1 to 40 of the characters of D13) and `price` (the check of `amount` today). The names are the ones of the arguments and of the JSON that the database reads.
- `webhookSaleError(error, sale)` also gets the payload, to name the code: `items[1].product_code`: `No product has the code "PLAN-7M".` or `The product "PLAN-6M" is archived.` `SG041`: `The product "PLAN-6M" is repeated.` Every position of `detail` gets its own error. `SG031`: `items`: "The total goes up to 9999999999.99." `SG027` and `SG028` give the messages of the schema for `items` or `items[n].<field>`, although Zod stops them first. `SG005` no longer happens here, and leaves.
- The answers and their status do not change. The body limit stays 10 KB: 50 items with the longest values fit in it, also with indentation.

### 3.8 Audit

`ACTIONS_BY_SUBJECT` gets `products`, and `audit/page.tsx` its label "Products", after "Sales". `items` and `fee` are optional in the payloads, so older entries read as today. Texts:

- `Recorded sale #387 of Ana Lima: R$1,610.00. Products: Decor plan, 6 months; Installation.`
- `Recorded a return of sale #349 of Ana Lima: R$500.00. Products: Home consultation; Delivery. Fee: R$50.00.`
- `Created the product Installation, code INSTALL: R$420.00.`
- `Changed the product Installation.` with a change for each of name, code and price that is different.
- `Archived the product Installation.` and `Restored the product Installation.`

### 3.9 Demo data

`scripts/generate-seed.ts` gets a list of about six products for each organization, with codes and prices between 40 and 2,000 (Aurora in BRL: consultation, installation, decor plans; Harbor in USD: sports goods and services). One product of Aurora is archived, and was sold only in November. Its `archived_at` is December 1 and moves with the sales when the seed loads.

- Each sale has 1 to 3 different products. About one line in eight has a price 5 to 20% below the list. The amount is the sum. Cheap products come up more often, so that the average sale stays near 900, because the goals of the demo do not change and fit that value.
- Sales from November 1 to 3 keep a random amount and have no lines.
- Returns take all the products of the sale or some of them. Exactly one, in Aurora, has a fee. Returns of sales without lines have an amount.
- Users, members and goals are generated before, so they do not change. The seed also inserts into the new tables.
- `dashboard_seed.test.sql` gets the new expected numbers, worked out by a script that reads the text of `seed.sql`, never from the answers of the database. It also checks that the amount of each sale with lines is their sum, and that each return is the value of its products.

### 3.10 Files

| File | New/changed | Why |
| --- | --- | --- |
| `supabase/migrations/20270102120000_products.sql` | New | FR-1, 2, 4, 6, 8–11 |
| `supabase/seed.sql`, `scripts/generate-seed.ts` | Changed | FR-14 |
| `src/types/database.ts` | Generated | — |
| `src/server/field-name.ts` | New | FR-3, 9 |
| `src/lib/submit-with.ts` | New, moved from `calendar-forms.tsx` | FR-3, 8 |
| `src/app/org/[orgId]/settings/calendar-forms.tsx` | Changed (import) | — |
| `src/server/form.ts`, `src/server/amount.ts` | Changed | FR-3, 8 |
| `src/server/products/{schema,service,actions}.ts` | New | FR-1, 2 |
| `src/server/sales/{schema,service,actions,view}.ts` | Changed | FR-3–8 |
| `src/server/webhooks/{schema,service,handler}.ts` | Changed | FR-9, 10 |
| `src/server/integrations/service.ts`, `src/server/organizations/service.ts` | Changed | FR-12, 13 |
| `src/server/audit/{schema,view}.ts`, `src/app/org/[orgId]/audit/page.tsx` | Changed | FR-11 |
| `src/components/ui/dialog.tsx` | New | FR-1 |
| `src/app/org/[orgId]/settings/products/{page,product-forms}.tsx` | New | FR-1 |
| `src/app/org/[orgId]/settings/{page,settings-forms}.tsx` | Changed | FR-1, 13 |
| `src/app/org/[orgId]/sales/{page,sales-forms}.tsx`, `sales/[number]/{page,sale-forms}.tsx` | Changed | FR-3, 5, 7, 8 |
| `src/app/org/[orgId]/integrations/page.tsx` | Changed | FR-12 |
| Tests of §5, among them `tests/db/tv-parity.sql`, `supabase/tests/{tv,settings}.test.sql` and `tests/server/organizations/service.test.ts` | New/changed | — |
| `README.md`, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md` | Changed | FR-12, story tasks |

README: features, "Planned", the section of the webhook, the demo data and the list of writes that are functions. Brief: data model, roles, S3a, S3b and a new story after V5, "Notice of every blocked attempt" (D21a).

## 4. Acceptance criteria (story numbering)

| AC | Covered by | Verified by |
| --- | --- | --- |
| AC1 | FR-1 | 5.1, 5.6, 5.9 |
| AC2 | FR-2 | 5.1, 5.2, 5.6 |
| AC3 | FR-2 | 5.1, 5.2 |
| AC4 | FR-3 | 5.9 |
| AC5 | FR-3, 4 | 5.3, 5.7, 5.9 |
| AC6 | FR-4 | 5.3, 5.9 |
| AC7 | FR-5 | 5.9 |
| AC8 | FR-4, NFR-1 | 5.2, 5.3, 5.7 |
| AC9 | FR-6, 7 | 5.3, 5.7, 5.9 |
| AC10, AC10a | FR-8 | 5.3, 5.5, 5.7, 5.9 |
| AC11 | FR-7, 8 | 5.3, 5.9 |
| AC11a | FR-2 | 5.2 |
| AC12 | FR-9 | 5.4, 5.8 |
| AC13 | FR-10 | 5.4 |
| AC14 | FR-11 | 5.1, 5.3, 5.8, 5.9 |
| AC15 | FR-14 | 5.5 |
| AC15a | FR-13 | 5.1, 5.9 |
| AC16 | FR-12 | 5.8, 5.9 |
| AC17 | NFR-3 | 5.9 |
| AC18 | — | every command |

## 5. Test plan

### 5.1 `supabase/tests/products.test.sql` (new)
- Owner and manager create, update, archive and restore; each writes its entry with the payload of §3.1, and nothing when nothing changed.
- A null code creates `prd_…`. Names and codes that differ only in capital letters are refused with `SG035` and `SG036`, also against an archived product, and changing the case of its own name works.
- Limits of name (`SG039`), code (`SG040`) and price (`SG005`). Product 1,001: `SG037`. A product of another organization: `SG038`.
- A seller and a non-member get `42501` on the three functions, and cannot insert, update or delete in the table.
- A seller without `record_sales` reads no products, and with it reads them.
- With a product and no goals or sales, `set_currency` works and the price stays.

### 5.2 `supabase/tests/tenant_isolation.test.sql`
- Members of A read no products and no lines of sales or returns of B, and cannot sell a product of B (`SG029`). A seller reads only the lines of their own sales and returns.
- `anon` cannot read the new tables or call the new functions. The list of functions open to `anon` stays the same two, without a repeated name.
- The calls of `record_sale` with an amount (`:120,125,260`) use the new arguments.
- `to_regprocedure` of the three old signatures is null.
- Signed-in users cannot execute `private.read_lines`, `private.add_sale` and `private.items_payload`, in the list of `:298-315`. `add_sale` trusts its caller.

### 5.3 `supabase/tests/sales.test.sql`
- The amount is the sum of the lines, with cents. Lines keep name, code and list price after the product changes.
- `SG027` to `SG031` and `SG041`, each with its `detail` and `hint`: null, an object, 0 and 51 lines, a line that is not an object, a text as price, a price of 0, with three decimals and above the limit, an unknown and an archived product, and a total above the limit. A refused sale does not use a number.
- The example of AC10a through `return_sale`, and then `dashboard()`: net minus 500.00, `full_return_count` 1, `fee` 50.00. With one product: minus 250.00, and 0.
- Two partial returns that complete the sale. A refund of zero. `SG034` above the value, `SG033` for a line already returned, a line of another sale, and a repeated line. Canceling gives the products back.
- A sale without lines: returned by amount as today, `SG032` with lines. With lines and only an amount: `SG032`.
- A product archived after the sale does not stop the return.

### 5.4 `supabase/tests/webhook.test.sql`
- A sale with several items, `plan-6m` for `PLAN-6M`, and each new error.
- Repeated: the same, in another order, after renaming, changing the code and archiving. Conflict: other price, code or seller, and one product more or less.
- The same product twice, also as `PLAN-6M` and `plan-6m`: `SG041`. A sale without lines: the same total is repeated, another is a conflict.

### 5.5 Seed and parity
- `dashboard_seed.test.sql` with the new numbers and the two checks of §3.9. `test:parity` with a sale returned in full with a fee, and one in part.
- `tests/db/tv-parity.sql` (`:72,75,158,161`) and `tv.test.sql` (`:333-334`) delete sales and returns of the seed: they delete the lines of returns and of sales first. The new foreign keys stay without cascade, because they protect past sales.
- `tv.test.sql` (`:472-475,510`) and `settings.test.sql` (`:83`) call the functions with the new arguments.
- Deleting an organization that has products, sales with lines and returns with lines works (`tv.test.sql:515-519` has the case without sales).

### 5.6 `tests/server/products/{schema,service}.test.ts` (new)
- Limits, empty code when creating and when editing, translated errors by field, and `requireManager` before any call.

### 5.7 `tests/server/sales/*.test.ts`, `tests/server/form.test.ts` (new), `tests/server/actions.test.ts`
- `items`: invalid JSON, empty, 51 lines, and errors named `items[1].price`. `parseForm` keeps the names of today for simple fields.
- Error codes to fields and texts. View: lines returned without canceled returns, refunded and fee, a sale without lines.

### 5.8 `tests/server/webhooks/*.test.ts`, `tests/server/audit/*.test.ts`, `tests/server/integrations/service.test.ts`
- The old payload answers 422 with `items` and `amount`, and an item with `quantity` is refused. Names of errors, two problems in one item, an unknown field in an item, and the code in the message.
- The sentences of §3.8, and entries without `items`.
- The first active product in the example, and none.
- `tests/server/organizations/service.test.ts`: `getSettings` with and without products.
- Two unknown codes in one call give two errors.

### 5.9 Manual

With the demo data, in both themes, at 360, 1024 and 1440 px.

1. As `owner@aurora.example`, open Settings and then the products. Create one without a code, and one with a repeated name. Edit a price, archive and restore.
2. As `seller2@aurora.example`, open the address of that page: 404. Sales shows your name and no choice of seller.
3. Record a sale with two products, changing one price. The total follows. Open the sale: lines, list price and total are right. Send one with a price like `1,5`: the error is on that line, and nothing is lost, the chosen products included. Do the same right after a recorded sale, and remove another line: the error stays on its own.
4. As owner, open a sale of an earlier day with several products. Return one, and then the rest with a lower refund. After each one, the form starts again without marks. Look at the fee, the net of the month, and the ranking by number of sales. Cancel the return: the products come back.
5. Open sale #1: it says that it has no products, and it is returned by amount.
6. In Integrations, create a token and run the example call. Repeat it, change the price, and use a wrong code. Send the old format.
7. In Audit, filter by Products and by Sales.
8. In a new organization: no products, so Sales shows the message. Create a product and change the currency: the note is there and the price keeps its number.
9. Use the form of a new sale only with the keyboard.

## 6. Risks and points of attention

- **Two versions of a function.** Forgetting a `drop` leaves the old one callable. 5.2 checks it.
- **Order of the checks in the webhook.** Looking for products before looking for the repeated delivery would break AC13.
- **`detail` and `hint`.** They reach the app as `details` and `hint`. Only positions and names of fields go there.
- **Locks.** Changing a product and recording a sale lock the same organization, so a sale never uses half of a change.
- **Deploy.** The migration first, then the code. Between the two, recording and returning fail with an unexpected error, and nothing is lost.
- **Hidden field with JSON.** The form of a new sale needs JavaScript, unlike the one of today.

## 7. Out of scope

Everything in §6 of the story.

## 8. Critique resolution

**Round 1 (BLOCKED, 3.6)**
- C1, C2, C4 → fixed in §3.6 (new sale), §3.10 and §5.9 step 3.
- C3 → fixed in §3.10 and §5.5, §5.8.
- C5 → fixed in §3.6 (return) and §5.9 step 4.
- C6 → fixed in §3.1 (every position in `detail`), §3.5 and §3.7.
- C7 → fixed in §3.1 (`SG039`, `SG040`), §3.4 and §5.1.
- C8 → fixed in the rollback of §3.2.
- C9 → fixed in §3.4, §3.9, §4, §5.2 and §5.5.
- C10 → the button left the spec.

**Round 2 (APPROVED, 4.8)**
- C11 → fixed in §3.5.
- C12 → fixed in §3.1.
- C13 → fixed in §3.9.
- C14 → fixed in §5.9.

**Rev. 4 (after the test of the user, 2026-12-31)**
- Quantities left the sale, the return, the webhook, the log and the demo (story D2, D2a). `unit_price` became `price`, and `SG041` is new.
