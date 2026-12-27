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
- Permissions that decide what each seller can do and see
- Currency (USD, BRL or EUR) and time zone per organization
- Tenant isolation enforced by the database and covered by automated tests

**Planned:** sales webhook, dashboard, TV mode, lead distribution.

## Tech stack

Next.js (App Router), TypeScript, Supabase (Postgres, Auth, Row Level Security), Tailwind CSS, shadcn/ui, Zod, Vitest, pgTAP and GitHub Actions.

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

In both organizations, `seller1` can also cancel and return their own sales. The other sellers have the default permissions: record sales, and view goals and members.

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

## Architecture decisions

### Row Level Security instead of filtering in the app

With app-level filtering, one forgotten `where organization_id = ...` exposes another company's data. Here Postgres applies the rule to every query, and the app always connects as the signed-in user, never with an admin key.

The cost is that access rules live in SQL and need tests of their own. [`supabase/tests/`](supabase/tests/) signs in as users of different organizations and roles and tries to cross each boundary. One test also fails if any new table is created without RLS.

### Business rules on the server

Pages only present data. Validation and rules live in [`src/server/`](src/server/), so they hold no matter which client makes the request. Some writes are SQL functions instead, because they change two tables that must change together: creating an organization, accepting an invitation, and every change to goals, sales, returns, seller permissions and settings, which also adds an entry to `audit_log`. These functions are the only way to write that data, so no client can skip their rules or the record.

The database also decides what day it is in the time zone of the organization. Each sale and return keeps that day, so the result of a closed month never changes.

## License

[MIT](LICENSE)
