# Sales Goals BI

A multi-tenant web app where retail teams track monthly sales goals, follow a live seller leaderboard and share incoming leads fairly.

This is a portfolio project under active development. All companies, people and numbers are fictional.

## Features

**Available**

- Sign-up with email confirmation
- Organizations with three roles: owner, manager and seller
- Invitation links that work once, expire after 7 days and only work for the invited email
- Monthly goals for the company and for each seller, with a record of every change
- Sales recorded by hand, with same-day cancellation, returns from the next day on, and a net total per month
- A sales webhook for other systems, with tokens that the owner creates and revokes
- A dashboard for each month: progress against the goals, a seller ranking in three orders, sales per day, and the accumulated total against an even pace
- Working days chosen by the owner and the managers: the days of the week, days off (once or every year) and extra working days
- A daily goal for each working day: what is left of the month, divided by the working days left, so a bad day makes the next goals higher. The dashboard also forecasts where the month ends at the current rate
- Permissions that decide what each seller can do and see, including each part of the dashboard, with a warning when one page shows what another permission hides
- Currency (USD, BRL or EUR) and time zone per organization
- Tenant isolation enforced by the database and covered by automated tests

**Planned:** TV mode, lead distribution.

## Tech stack

Next.js (App Router), TypeScript, Supabase (Postgres, Auth, Row Level Security), Tailwind CSS, shadcn/ui, Recharts, Zod, Vitest, pgTAP and GitHub Actions.

## Run locally

You need Node.js 24 and Docker.

```bash
npm install
npx supabase start     # local Postgres and Auth, with migrations and demo data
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

In both organizations, `seller1` can also cancel and return their own sales. The other sellers have the default permissions: record sales, and view goals, members and every part of the dashboard.

### Demo calendars

Aurora works from Monday to Saturday, except on Christmas and New Year's Day. Harbor works from Monday to Friday. Some demo sales are on days off: those days have no goal, but their sales count in the month.

### Demo dates

The demo has 54 days of sales. Loading it moves them by whole days, so that the last ones are from that day and the dashboard always opens with data. Amounts, sellers and goals do not change. After some days without a reload, run `npx supabase db reset` to bring the sales up to today again. This deletes everything else in the local database. The goals cover 2026 and 2027.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests |
| `npm run test:db` | RLS and SQL function tests (local Supabase must be running) |
| `npm run db:seed` | Regenerates `supabase/seed.sql` |
| `npm run db:types` | Regenerates `src/types/database.ts` from the local database |
| `npx supabase db reset` | Reapplies migrations and seed |

`npm run test:db` needs a database that was just reset. After you use the app, some of its tests fail until you run `npx supabase db reset`: the one that compares the dashboard with the demo data says so, but others do not say why.

## Sales webhook

Another system can record a sale as it happens. The owner of the organization creates a token on the Integrations page, which also has the address, an example call and the code of each seller.

```http
POST /api/webhooks/sales
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{ "external_id": "ORDER-1042", "seller_code": "sel_4f9a1c07be32", "amount": 1499.90, "currency": "BRL" }
```

All four fields are required, and any other field is refused.

| Field | Value |
| --- | --- |
| `external_id` | The id of the sale in the other system: a text from 1 to 100 characters, unique in the organization |
| `seller_code` | The code of the seller, from the Integrations page |
| `amount` | A number greater than zero, with up to two decimals, up to 9999999999.99 |
| `currency` | The currency of the organization: `USD`, `BRL` or `EUR`. Amounts are never converted |

The sale gets the date of the day it arrives, in the time zone of the organization. Every answer is JSON:

| Status | When | Body |
| --- | --- | --- |
| 201 | The sale was recorded | `{ "number": 1042, "day": "2026-12-28", "duplicate": false }` |
| 200 | The same delivery again: nothing is recorded | The original sale, with `"duplicate": true` |
| 401 | The token is missing, unknown or revoked | `{ "error": "Invalid or revoked token." }` |
| 409 | The `external_id` was already used with another seller or amount | `{ "error": "This external_id was already used for a different sale." }` |
| 413 | The body is larger than 10 KB | `{ "error": "The body is larger than 10 KB." }` |
| 422 | The payload is invalid, or the seller does not have permission to record sales | `{ "error": "Invalid payload.", "fields": { "amount": ["…"] } }`, without `fields` if the body is not a JSON object |
| 500 | Something else failed | `{ "error": "Something went wrong. Please try again." }` |

Repeating a delivery is always safe, so the other system can send it again when it gets no answer or a 500.

## Architecture decisions

### Row Level Security instead of filtering in the app

With app-level filtering, one forgotten `where organization_id = ...` exposes another company's data. Here Postgres applies the rule to every query, and the app always connects as the signed-in user, never with an admin key.

The sales webhook is the one case without a signed-in user, so RLS has nobody to check. The token takes that place: the app still has no admin key, and calls the only SQL function open to signed-out callers. That function compares the hash of the token before anything else, and then only touches the organization of that token. It enforces every rule by itself, because anyone can call it without the app.

The cost is that access rules live in SQL and need tests of their own. [`supabase/tests/`](supabase/tests/) signs in as users of different organizations and roles and tries to cross each boundary. One test also fails if any new table is created without RLS, and another if signed-out callers can run any other function.

### Business rules on the server

Pages only present data. Validation and rules live in [`src/server/`](src/server/), so they hold no matter which client makes the request. Some writes are SQL functions instead, because they change two tables that must change together: creating an organization, accepting an invitation, recording a sale from the webhook, and every change to goals, sales, returns, seller permissions, webhook tokens, working days and settings, which also adds an entry to `audit_log`. These functions are the only way to write that data, so no client can skip their rules or the record.

The database also decides what day it is in the time zone of the organization. Each sale and return keeps that day, so the result of a closed month never changes.

### Versions instead of stored daily goals

Changing the monthly goal or the calendar must not change the daily goals of past days. Storing one goal per day would need a job at midnight in the time zone of each organization. Instead, the database keeps each version of the calendar and of the monthly goals, with the day from which it applies, and [`src/server/`](src/server/) works out the goal of any day from what was known on it. The result is always the same, because the sales of a past day cannot change.

## License

[MIT](LICENSE)
