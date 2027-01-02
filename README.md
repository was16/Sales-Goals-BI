# Sales Goals BI

A multi-tenant web app where retail teams track monthly sales goals, follow a live seller leaderboard and share incoming leads fairly.

This is a portfolio project under active development. All companies, people and numbers are fictional.

## Features

**Available**

- Sign-up with email confirmation
- Organizations with three roles: owner, manager and seller
- Invitation links that work once, expire after 7 days and only work for the invited email
- Monthly goals for the company and for each seller, as an amount or as a share of the company goal, with a record of every change. They are saved only when the goals of the sellers reach the one of the company; more is allowed
- A list of products and services, with a price and a code for each one. The owner and the managers change it, and archive what is no longer sold
- Sales recorded by hand, with one or more products, whose prices fill in but can change. There are no quantities: a product counts once for each sale that has it. A past sale keeps the names and prices of its day
- Same-day cancellation, and returns of some or all of the products from the next day on, with a fee when the customer gets less back. A net total per month
- A list of sales and one of returns for each month, with filters by seller, product and status. A sale opens in a dialog over the list, and its address also works as a page
- A sales webhook for other systems, with tokens that the owner creates and revokes
- A dashboard for each month that fits one screen: progress against the goals, the goals of the team with a podium in three orders, the best-selling products, sales per day, and the accumulated total against an even pace
- Working days chosen by the owner and the managers: the days of the week, days off (once or every year) and extra working days
- A daily goal for each working day: what is left of the month, divided by the working days left, so a bad day makes the next goals higher. The dashboard also forecasts where the month ends at the current rate
- TV mode for the sales room: a full-screen podium, ranking and company progress that updates by itself and celebrates each goal as it is reached. It opens with a secret link, without an account
- An audit page for owners and managers: who did what and when, with the values before and after, and filters by subject, person and any period
- A notice for owners and managers, on any page, when someone goes around the app to do what it does not let them do, such as a seller who calls the database to change a product, or someone who asks for the amounts that the TV link hides. It says who tried and what
- Permissions that decide what each seller can do and see, including each part of the dashboard, with a warning when one page shows what another permission hides. Goals, members and the other settings are only for owners and managers
- Settings in tabs: the company, with its details, region and working calendar; goals; products; members; and integrations
- Currency (USD, BRL or EUR) and time zone per organization
- Portuguese and English: texts, dates, numbers and emails. Each person chooses a language in their profile, and until then the app follows the browser. The currency is always the one of the organization
- A profile page, where each person changes their own name in all their organizations. The audit keeps both names
- Light and dark themes: each person chooses one in the menu, or follows the system
- A side menu with only the pages that the person can open, and a list to change between organizations. On narrow screens it opens with a button
- Tenant isolation enforced by the database and covered by automated tests

**Planned:** lead distribution.

## Tech stack

Next.js (App Router), TypeScript, Supabase (Postgres, Auth, Row Level Security), Tailwind CSS, shadcn/ui, Recharts, Zod, Vitest, pgTAP and GitHub Actions.

## Run locally

You need Node.js 24 and Docker.

```bash
npm install
npx supabase start     # local Postgres, Auth and Realtime, with migrations and demo data
cp .env.example .env.local
npm run dev
```

Before `npm run dev`, fill in `.env.local`: `npx supabase status` prints the API URL and the publishable key, and `SITE_URL` is `http://localhost:3000`.

Open http://localhost:3000. Use `localhost`, not `127.0.0.1`, because sign-in cookies and confirmation links depend on the host name. Local confirmation emails arrive at http://localhost:54324.

### Demo users

The password is `demo-password` for every user. These accounts exist only in the local seed.

| Organization | Owner | Manager | Sellers |
| --- | --- | --- | --- |
| Aurora Home Stores | `owner@aurora.example` | `manager@aurora.example` | `seller1@aurora.example` to `seller5@aurora.example` |
| Harbor Sports | `owner@harbor.example` | `manager@harbor.example` | `seller1@harbor.example` to `seller3@harbor.example` |

In both organizations, `seller1` can also cancel and return their own sales. The other sellers have the default permissions: record sales, and view every part of the dashboard.

### Demo products

Each organization has 7 products and services. One of Aurora is archived: it was sold until November, and past sales still show it. The sales of the first three days have no products, like the ones recorded before the app had them, and one return in Aurora has a fee.

### Demo calendars

Aurora works from Monday to Saturday, except on Christmas and New Year's Day. Harbor works from Monday to Friday. Some demo sales are on days off: those days have no goal, but their sales count in the month.

### Demo dates

The demo has 54 days of sales. Loading it moves them by whole days, so that the last ones are from that day and the dashboard always opens with data. Amounts, products, sellers and goals do not change. After some days without a reload, run `npx supabase db reset` to bring the sales up to today again. This deletes everything else in the local database. The goals cover 2026 and 2027.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests |
| `npm run test:db` | RLS and SQL function tests (local Supabase must be running) |
| `npm run test:parity` | Compares the numbers of TV mode, in SQL, with the ones of the dashboard, in TypeScript (local Supabase must be running) |
| `npm run db:seed` | Regenerates `supabase/seed.sql` |
| `npm run db:types` | Regenerates `src/types/database.ts` from the local database |
| `npx supabase db reset` | Reapplies migrations and seed |

`npm run test:db` needs a database that was just reset. After you use the app, some of its tests fail until you run `npx supabase db reset`: the one that compares the dashboard with the demo data says so, but others do not say why.

## TV mode

There are two ways to open it:

- **With the secret link.** An owner or a manager creates it in Settings, under Integrations, and opens it once on the TV. The link has no account behind it and only shows numbers. What appears is decided in the same place: the ranking, the company progress, the order, and whether amounts of money are shown. There is one link per organization, for any number of TVs. Creating a new one, or turning it off, ends the previous one on every TV.
- **Signed in, from the dashboard.** Each member sees the parts that their permissions allow, and chooses the order and the amounts for themselves.

Amounts start off. While they are off, the database does not send them to the link, only percentages, so they are not in the page or in its data either. If someone with the link asks for them anyway, the request is refused and recorded in `audit_log`, and the owner and the managers get a [notice](#blocked-attempts). It leads to the audit page, where they can turn the link off.

When a sale, a goal, the calendar or the settings change, the database announces it on a Supabase Realtime channel. The announcement has no data: it only tells the open screens to ask the server for the numbers again. They also ask once a minute, so a lost announcement only causes a delay. The notices of attempts work in the same way, on another channel that only owners and managers receive.

In a hosted Supabase project, Realtime must allow public channels ("Allow public access" in the Realtime settings). Without them TV mode and the notices still work, but only update once a minute.

## Languages

The app is in Portuguese and English. The choice of each person is in their account, so it follows them to any browser where they sign in from then on; a browser where they were already signed in gets it when it renews the session. Without a choice, and before signing in, the language is the one that the browser prefers. The TV of the secret link always follows its own browser, whoever is signed in there.

Every text is in [`src/texts/`](src/texts/), with both languages side by side, and TypeScript refuses one that is missing. A test looks for texts written anywhere else. The answers of the webhook are always in English. Amounts are typed in the same way in both languages: with a dot for the cents, and without commas.

The confirmation email is in the language that the person had when signing up. In a hosted Supabase project, copy its subject and its template from `supabase/config.jsonc` (without the `\` before the quotes) and `supabase/templates/confirmation.html` to the email templates of the project.

## Audit

Owners and managers have an Audit page with everything that `audit_log` records: sales and returns with their products, the list of products, goals, permissions, changed names of members, settings, webhook tokens, the TV link and the blocked attempts. Invitations, new members and signing in are not recorded. They search by subject, person and period: a ready one, such as the last 7 days, or any two days, in the time zone of the organization.

Nobody can change or delete an entry, on the page or through the API. The database gives the name of the author and not the id, and someone who is not a member of the organization stays anonymous. Someone who joins later stays anonymous in the entries from before.

## Blocked attempts

The app only shows what each person can do. Who calls the database without the app, to do something else, is refused, and the attempt is recorded in the organization that it was against. This is true for the functions, for any change straight in a table, and for the sales of another seller, which get the same answer as one that does not exist. Reading is not recorded: the database only leaves out what the person cannot see.

The notice appears on any page of the app, without reloading, and stays until each person dismisses it. It has who tried and what they tried, and leads to the subject "Blocked attempts" of the audit.

| Who tried | Who gets the notice, and finds it in the audit |
| --- | --- |
| A seller, someone outside the organization, or the TV link | The owner and the managers |
| A manager | The owner. The other managers only find it in the audit, and the manager who tried does not find it |
| The owner | Nobody gets a notice. The owner and the managers find it in the audit |

- At most one entry a minute is recorded for each person and action, and 10 a minute for each person. The others are refused in the same way.
- A failure to record never changes the answer: the attempt is refused anyway.
- A person who loses a permission with a page open only gets a message, and is not recorded.
- The names of people and of companies need a character that can be seen, so that nobody appears in a notice without a name.

Some calls are refused in the same way, but leave no record:

- a call without a session
- a function called with `GET`
- a direct write with `PUT`, or that asks for exactly one row back (`.single()`)
- a change or deletion without any filter
- a new row that names no organization, or one that does not exist
- a change or deletion by someone outside the organization, because the database cannot tell which rows they were after
- a call with an unknown column, a wrong type, or a filter by a column that nobody can read. Nobody can read `goal_versions` and `attempt_dismissals`, so there only a new row is recorded

## Sales webhook

Another system can record a sale as it happens. The owner of the organization creates a token in Settings, under Integrations, which also has the address, an example call and the code of each seller.

```http
POST /api/webhooks/sales
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{
  "external_id": "ORDER-1042",
  "seller_code": "sel_4f9a1c07be32",
  "currency": "BRL",
  "items": [
    { "product_code": "PLAN-6M", "price": 1190.00 },
    { "product_code": "INSTALL", "price": 399.90 }
  ]
}
```

All the fields are required, and any other field is refused. The amount of the sale is the sum of the prices.

| Field | Value |
| --- | --- |
| `external_id` | The id of the sale in the other system: a text from 1 to 100 characters, unique in the organization |
| `seller_code` | The code of the seller, from Integrations in Settings |
| `currency` | The currency of the organization: `USD`, `BRL` or `EUR`. Amounts are never converted |
| `items` | A list from 1 to 50 items, each one with a different product, with a total of up to 9999999999.99 |
| `product_code` | The code of a product, from the page of products in Settings. Capital letters do not matter |
| `price` | A number greater than zero, with up to two decimals, up to 9999999999.99. It can be different from the price of the list |

The sale gets the date of the day it arrives, in the time zone of the organization. Every answer is JSON:

| Status | When | Body |
| --- | --- | --- |
| 201 | The sale was recorded | `{ "number": 1042, "day": "2026-12-28", "duplicate": false }` |
| 200 | The same delivery again: nothing is recorded | The original sale, with `"duplicate": true` |
| 401 | The token is missing, unknown or revoked | `{ "error": "Invalid or revoked token." }` |
| 409 | The `external_id` was already used with another seller or other items | `{ "error": "This external_id was already used for a different sale." }` |
| 413 | The body is larger than 10 KB | `{ "error": "The body is larger than 10 KB." }` |
| 422 | The payload is invalid, or the seller does not have permission to record sales | `{ "error": "Invalid payload.", "fields": { "items[1].product_code": ["No product has the code \"PLAN-7M\"."] } }`, with positions from 0, and without `fields` if the body is not a JSON object |
| 500 | Something else failed | `{ "error": "Something went wrong. Please try again." }` |

A product that does not exist or is archived is refused, and so is the whole sale. Repeating a delivery is always safe, so the other system can send it again when it gets no answer or a 500. The order of the items does not matter, and it stays the same delivery after a product is renamed or archived.

## Architecture decisions

### Row Level Security instead of filtering in the app

With app-level filtering, one forgotten `where organization_id = ...` exposes another company's data. Here Postgres applies the rule to every query, and the app always connects as the signed-in user, never with an admin key.

The sales webhook and the TV link are the two cases without a signed-in user, so RLS has nobody to check. The token takes that place: the app still has no admin key, and calls one of the only two SQL functions open to signed-out callers. Each one looks for the hash of the token before anything else, and then only touches the organization of that token. They enforce every rule by themselves, because anyone can call them without the app.

The cost is that access rules live in SQL and need tests of their own. [`supabase/tests/`](supabase/tests/) signs in as users of different organizations and roles and tries to cross each boundary. One test also fails if any new table is created without RLS, and another if signed-out callers can run any other function.

### A refusal is an answer, and not an error

An error undoes everything that the call wrote, and the record of the attempt with it. So the functions open to signed-in people catch their own refusal, record it, and answer 403 with the header `x-refusal`, which [`src/server/supabase/refusal.ts`](src/server/supabase/refusal.ts) turns into an error again. The function that does the work has the same name, in the schema `private`, where nobody can call it. A direct change reaches triggers that refuse and record it. Policies that let nobody change a row are a second barrier, which holds without the triggers.

A new table or function has to follow this, and [`attempts.test.sql`](supabase/tests/attempts.test.sql) fails until it does:

- **A function** that refuses by role or permission has both parts, and goes in the list of that test and in the sentences of [`src/texts/audit.ts`](src/texts/audit.ts). One that does not refuse goes in the other list, with the reason.
- **A table** has the same grants, three triggers and three policies as the others, and its name in the same texts.

GraphQL (`pg_graphql`) must stay off, as it is in the local setup. It is another way to the tables, which these tests do not cover.

### Business rules on the server

Pages only present data. Validation and rules live in [`src/server/`](src/server/), so they hold no matter which client makes the request. Some writes are SQL functions instead, because they change two tables that must change together: creating an organization, creating, revoking and accepting an invitation, recording a sale from the webhook, and every change to goals, products, sales, returns, seller permissions, webhook tokens, working days, settings and the name of a member, which also adds an entry to `audit_log`. These functions are the only way to write that data, so no client can skip their rules or the record.

The numbers of TV mode are the exception among the reads: they are worked out in SQL. The TV link can be used without the app, so the database itself has to turn amounts into percentages. This repeats part of the calculation of the dashboard, and `npm run test:parity` runs both on the same cases and fails if they differ.

The database also decides what day it is in the time zone of the organization. Each sale and return keeps that day, so the result of a closed month never changes.

### Versions instead of stored daily goals

Changing the monthly goal or the calendar must not change the daily goals of past days. Storing one goal per day would need a job at midnight in the time zone of each organization. Instead, the database keeps each version of the calendar and of the monthly goals, with the day from which it applies, and [`src/server/`](src/server/) works out the goal of any day from what was known on it. The result is always the same, because the sales of a past day cannot change.

## License

[MIT](LICENSE)
