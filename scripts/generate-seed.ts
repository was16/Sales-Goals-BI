/**
 * Writes supabase/seed.sql with fictional demo data.
 * The faker seed and all timestamps are fixed, so the output never changes between runs.
 * Loading it moves the sales and returns, so that the last ones are from the day of the load.
 */
import { writeFileSync } from "node:fs";
import { faker } from "@faker-js/faker";

const DEMO_PASSWORD = "demo-password";
const CREATED_AT = "2026-01-05T12:00:00Z";

/** An archived one was only sold until ARCHIVED_ON. */
type Product = { name: string; code: string; price: number; weight: number; archived?: true };

const ORGANIZATIONS = [
  {
    name: "Aurora Home Stores",
    domain: "aurora.example",
    sellers: 5,
    currency: "BRL",
    timeZone: "America/Sao_Paulo",
    // A higher weight sells more often. Cheap products do, so that the average sale fits the goals.
    products: [
      { name: "Delivery and assembly", code: "DELIVERY", price: 45, weight: 4 },
      { name: "Home consultation", code: "CONSULT", price: 250, weight: 5 },
      { name: "Installation", code: "INSTALL", price: 420, weight: 4 },
      { name: "Decor plan, 1 month", code: "PLAN-1M", price: 220, weight: 4 },
      { name: "Decor plan, 6 months", code: "PLAN-6M", price: 1190, weight: 2.5 },
      { name: "Decor plan, 12 months", code: "PLAN-12M", price: 1990, weight: 0.9 },
      { name: "Holiday decoration", code: "HOLIDAY", price: 320, weight: 3, archived: true },
    ],
  },
  {
    name: "Harbor Sports",
    domain: "harbor.example",
    sellers: 3,
    currency: "USD",
    timeZone: "America/New_York",
    products: [
      { name: "Racket stringing", code: "STRINGING", price: 40, weight: 4 },
      { name: "Bike service", code: "BIKE-SERVICE", price: 95, weight: 4 },
      { name: "Running shoes", code: "SHOES-RUN", price: 139.9, weight: 5 },
      { name: "Tennis racket", code: "RACKET", price: 229.5, weight: 4 },
      { name: "Training plan, 3 months", code: "TRAINING-3M", price: 480, weight: 5 },
      { name: "Yoga mat", code: "YOGA-MAT", price: 59.9, weight: 3 },
      { name: "Road bike", code: "BIKE-ROAD", price: 1850, weight: 4 },
    ],
  },
] satisfies {
  name: string;
  domain: string;
  sellers: number;
  currency: string;
  timeZone: string;
  products: Product[];
}[];
// Two full years, so that the demo has goals in the current month until the end of 2027.
const GOAL_MONTHS = [2026, 2027].flatMap((year) =>
  Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`),
);

// Fixed dates, like everything else here.
const SALES_FROM = "2026-11-01";
const SALES_UNTIL = "2026-12-24";
// The sales until this day have no products, like the ones from before the app had them.
const WITHOUT_PRODUCTS_UNTIL = "2026-11-03";
const ARCHIVED_ON = "2026-12-01";

faker.seed(2026);

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const row = (...values: string[]) => `  (${values.join(", ")})`;

const users: string[] = [];
const identities: string[] = [];
const organizations: string[] = [];
const memberships: string[] = [];
const goals: string[] = [];
const sales: string[] = [];
const saleItems: string[] = [];
const returns: string[] = [];
const returnItems: string[] = [];
const products: string[] = [];
const extraPermissions: string[] = [];
const calendarDates: string[] = [];
const sellersByOrganization = new Map<string, string[]>();
const productsByOrganization = new Map<string, (Product & { id: string })[]>();

for (const organization of ORGANIZATIONS) {
  const { name, domain, sellers, currency, timeZone } = organization;
  const organizationId = faker.string.uuid();
  const sellerIds: string[] = [];
  sellersByOrganization.set(organizationId, sellerIds);
  organizations.push(
    row(quote(organizationId), quote(name), quote(currency), quote(timeZone), quote(CREATED_AT)),
  );

  const members = [
    { login: "owner", role: "owner" },
    { login: "manager", role: "manager" },
    ...Array.from({ length: sellers }, (_, i) => ({ login: `seller${i + 1}`, role: "seller" })),
  ];

  for (const { login, role } of members) {
    const userId = faker.string.uuid();
    const email = `${login}@${domain}`;
    const displayName = `${faker.person.firstName()} ${faker.person.lastName()}`;
    const identity = JSON.stringify({ sub: userId, email, email_verified: true });

    users.push(
      row(
        quote("00000000-0000-0000-0000-000000000000"),
        quote(userId),
        "'authenticated'",
        "'authenticated'",
        quote(email),
        `extensions.crypt(${quote(DEMO_PASSWORD)}, extensions.gen_salt('bf'))`,
        quote(CREATED_AT),
        quote('{"provider":"email","providers":["email"]}'),
        "'{}'",
        quote(CREATED_AT),
        quote(CREATED_AT),
        "''",
        "''",
        "''",
        "''",
      ),
    );
    identities.push(
      row(quote(userId), quote(userId), quote(identity), "'email'", quote(CREATED_AT), quote(CREATED_AT)),
    );
    const membershipId = faker.string.uuid();
    if (role === "seller") sellerIds.push(membershipId);
    memberships.push(
      row(
        quote(membershipId),
        quote(organizationId),
        quote(userId),
        quote(role),
        quote(displayName),
        quote(CREATED_AT),
      ),
    );
  }
}

// Generated after the members, so that the ids and names above do not change.
for (const [organizationId, sellerIds] of sellersByOrganization) {
  const addGoal = (period: string, sellerId: string | null, amount: number) =>
    goals.push(
      row(
        quote(faker.string.uuid()),
        quote(organizationId),
        quote(period),
        sellerId ? quote(sellerId) : "null",
        String(amount),
        quote(CREATED_AT),
        quote(CREATED_AT),
      ),
    );

  for (const period of GOAL_MONTHS) {
    let sellerTotal = 0;
    for (const sellerId of sellerIds) {
      const amount = faker.number.int({ min: 40, max: 120 }) * 500;
      sellerTotal += amount;
      addGoal(period, sellerId, amount);
    }
    // Rounded down, so that the sellers always reach the company, as the app requires.
    addGoal(period, null, Math.floor(sellerTotal / 5000) * 5000);
  }
}

// Generated after the goals, so that nothing above changes.
[...sellersByOrganization.keys()].forEach((organizationId, index) => {
  const list = ORGANIZATIONS[index].products.map((product: Product) => ({
    ...product,
    id: faker.string.uuid(),
  }));
  productsByOrganization.set(organizationId, list);
  for (const { id, name, code, price, archived } of list) {
    products.push(
      row(
        quote(id),
        quote(organizationId),
        quote(name),
        quote(code),
        price.toFixed(2),
        quote(CREATED_AT),
        archived ? quote(`${ARCHIVED_ON}T12:00:00Z`) : "null",
      ),
    );
  }
});

/** The day `by` days later, both as "YYYY-MM-DD". */
function addDays(day: string, by: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

/** Between 15:00 and 21:00 UTC, which is the same day in the time zones of both organizations. */
function timeOn(day: string) {
  const start = Date.parse(`${day}T15:00:00Z`);
  const seconds = faker.number.int({ min: 0, max: 6 * 60 * 60 - 1 });
  return new Date(start + seconds * 1000).toISOString();
}

type Line = { id: string; product: Product & { id: string }; priceCents: number };

/** What a sale of the day had: 1 to 3 different products. */
function createLines(organizationId: string, day: string): Line[] {
  let choices = (productsByOrganization.get(organizationId) ?? []).filter(
    ({ archived }) => !archived || day < ARCHIVED_ON,
  );
  return Array.from({ length: faker.number.int({ min: 1, max: 3 }) }, () => {
    const product = faker.helpers.weightedArrayElement(
      choices.map((value) => ({ value, weight: value.weight })),
    );
    choices = choices.filter((other) => other !== product);
    // About one line in eight is sold below the price of the list.
    const discount = faker.datatype.boolean(1 / 8) ? faker.number.int({ min: 5, max: 20 }) : 0;
    return {
      id: faker.string.uuid(),
      product,
      priceCents: Math.round(product.price * (100 - discount)),
    };
  });
}

const valueOf = (lines: Line[]) => lines.reduce((sum, { priceCents }) => sum + priceCents, 0);

// The only return whose refund was lower than its value.
const FEE_CENTS = 5_000;
let hasFee = false;

// Generated last, so that nothing above changes.
for (const [organizationId, sellerIds] of sellersByOrganization) {
  const organizationSales: { sellerId: string; day: string; occurredAt: string }[] = [];
  for (let day = SALES_FROM; day <= SALES_UNTIL; day = addDays(day, 1)) {
    for (const sellerId of sellerIds) {
      const count = faker.number.int({ min: 0, max: 3 });
      for (let i = 0; i < count; i++) {
        organizationSales.push({ sellerId, day, occurredAt: timeOn(day) });
      }
    }
  }
  organizationSales.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1));

  organizationSales.forEach(({ sellerId, day, occurredAt }, index) => {
    const saleId = faker.string.uuid();
    const lines = day > WITHOUT_PRODUCTS_UNTIL ? createLines(organizationId, day) : [];
    const cents =
      lines.length > 0 ? valueOf(lines) : faker.number.int({ min: 5_000, max: 180_000 });
    const canceled = faker.datatype.boolean(0.04);
    // At most one hour later, so still on the same day.
    const canceledAt = new Date(
      Date.parse(occurredAt) + faker.number.int({ min: 1, max: 60 }) * 60_000,
    ).toISOString();
    sales.push(
      row(
        quote(saleId),
        quote(organizationId),
        String(index + 1),
        quote(sellerId),
        (cents / 100).toFixed(2),
        quote(occurredAt),
        quote(day),
        canceled ? quote(canceledAt) : "null",
      ),
    );
    lines.forEach(({ id, product, priceCents }, position) =>
      saleItems.push(
        row(
          quote(id),
          quote(organizationId),
          quote(saleId),
          String(position + 1),
          quote(product.id),
          quote(product.name),
          quote(product.code),
          product.price.toFixed(2),
          (priceCents / 100).toFixed(2),
        ),
      ),
    );

    const daysLeft = (Date.parse(SALES_UNTIL) - Date.parse(day)) / (24 * 60 * 60 * 1000);
    if (canceled || daysLeft === 0 || !faker.datatype.boolean(0.05)) return;
    const returnDay = addDays(day, faker.number.int({ min: 1, max: Math.min(10, daysLeft) }));
    const inFull = faker.datatype.boolean();
    // In part: one of the products.
    const returned = inFull ? lines : faker.helpers.arrayElements(lines, 1);
    const returnedCents =
      lines.length > 0
        ? valueOf(returned)
        : inFull
          ? cents
          : faker.number.int({ min: 1_000, max: cents });
    // The first one that is worth it, of the first organization and of its last month.
    const withFee =
      !hasFee && returned.length > 0 && returnDay >= ARCHIVED_ON && returnedCents > 4 * FEE_CENTS;
    if (withFee) hasFee = true;

    const returnId = faker.string.uuid();
    returns.push(
      row(
        quote(returnId),
        quote(organizationId),
        quote(saleId),
        (returnedCents / 100).toFixed(2),
        ((withFee ? FEE_CENTS : 0) / 100).toFixed(2),
        quote(timeOn(returnDay)),
        quote(returnDay),
      ),
    );
    for (const { id } of returned) {
      returnItems.push(row(quote(organizationId), quote(returnId), quote(id)));
    }
  });

  // The first seller can also cancel and return. A trigger grants the default permissions.
  for (const permission of ["cancel_sales", "return_sales"]) {
    extraPermissions.push(row(quote(organizationId), quote(sellerIds[0]), quote(permission)));
  }
}

// Generated after the sales, so that nothing above changes. Aurora is the first organization.
const [auroraId] = sellersByOrganization.keys();
for (const { day, name } of [
  { day: "2000-01-01", name: "New Year's Day" },
  { day: "2000-12-25", name: "Christmas" },
]) {
  calendarDates.push(
    row(
      quote(faker.string.uuid()),
      quote(auroraId),
      quote(day),
      quote(name),
      "'day_off'",
      "true",
      quote("2000-01-01"),
    ),
  );
}

const insert = (table: string, columns: string, rows: string[]) =>
  `insert into ${table}\n  (${columns})\nvalues\n${rows.join(",\n")};\n`;

// How far the demo data moves, so that SALES_UNTIL becomes today.
const DAYS_TO_TODAY = `from (
  select o.id, private.day_at(o.time_zone, now()) - date '${SALES_UNTIL}' as days
  from public.organizations o
) d`;

const sql = [
  "-- Generated by scripts/generate-seed.ts. Do not edit; run `npm run db:seed`.\n" +
    "-- Fictional data for local development and demos only.\n",
  // Supabase Auth expects empty strings, not nulls, in the token columns.
  insert(
    "auth.users",
    "instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new",
    users,
  ),
  insert(
    "auth.identities",
    "user_id, provider_id, identity_data, provider, created_at, updated_at",
    identities,
  ),
  insert("public.organizations", "id, name, currency, time_zone, created_at", organizations),
  insert(
    "public.memberships",
    "id, organization_id, user_id, role, display_name, created_at",
    memberships,
  ),
  insert(
    "public.goals",
    "id, organization_id, period, seller_id, target_amount, created_at, updated_at",
    goals,
  ),
  insert(
    "public.products",
    "id, organization_id, name, code, price, created_at, archived_at",
    products,
  ),
  insert(
    "public.sales",
    "id, organization_id, number, seller_id, amount, occurred_at, sold_on, canceled_at",
    sales,
  ),
  insert(
    "public.sale_items",
    "id, organization_id, sale_id, position, product_id, name, code, list_price, price",
    saleItems,
  ),
  insert(
    "public.sale_returns",
    "id, organization_id, sale_id, amount, fee, returned_at, returned_on",
    returns,
  ),
  insert("public.sale_return_items", "organization_id, return_id, sale_item_id", returnItems),
  insert(
    "public.seller_permissions",
    "organization_id, seller_id, permission",
    extraPermissions,
  ),
  // The next sale continues from the last number.
  "update public.organizations o\n" +
    "set sale_count = (select count(*) from public.sales s where s.organization_id = o.id);\n",
  `-- Moves sales and returns by whole days, so that the last ones are from today.
-- No time goes past now. The case keeps sales that were not canceled: least() ignores nulls.
update public.sales s
set sold_on = s.sold_on + d.days,
  occurred_at = least(s.occurred_at + make_interval(days => d.days), now()),
  canceled_at = case
    when s.canceled_at is not null
    then least(s.canceled_at + make_interval(days => d.days), now())
  end
${DAYS_TO_TODAY}
where d.id = s.organization_id;
`,
  `update public.sale_returns r
set returned_on = r.returned_on + d.days,
  returned_at = least(r.returned_at + make_interval(days => d.days), now())
${DAYS_TO_TODAY}
where d.id = r.organization_id;
`,
  `-- The archived products move too, so that they are never sold after that.
update public.products p
set archived_at = least(p.archived_at + make_interval(days => d.days), now())
${DAYS_TO_TODAY}
where d.id = p.organization_id and p.archived_at is not null;
`,
  // A trigger gives Monday to Friday to every organization.
  "-- Aurora also works on Saturdays, but not on two holidays.\n" +
    `update public.work_weeks set weekdays = '{1,2,3,4,5,6}' where organization_id = ${quote(auroraId)};\n`,
  insert(
    "public.calendar_dates",
    "id, organization_id, day, name, kind, repeats, effective_from",
    calendarDates,
  ),
  "-- Each goal counts from the first day of its month, not from the day of the load.\n" +
    "update public.goal_versions set effective_from = period;\n",
].join("\n");

writeFileSync("supabase/seed.sql", sql);
