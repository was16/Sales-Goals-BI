# Sales Goals BI

Multi-tenant sales goals dashboard (Next.js + Supabase). Public portfolio project, MIT license.

**Read `docs/PROJECT_BRIEF.md` before any planning or code.** It holds the product, stack, data model, stories and definition of done.

## Commands

- `npx supabase start` — local Postgres, Auth and Realtime (Docker)
- `npm run dev` — app on localhost
- `npm run lint` · `npm run typecheck` · `npm test`
- `npx supabase db reset` — reapply migrations and seed
- `npm run test:db` — pgTAP tests in `supabase/tests/` (local Supabase must be running)
- `npm run test:parity` — compares the numbers of TV mode in SQL with the ones of the dashboard (local Supabase must be running)

## Rules

- Write everything from scratch; never copy code, schemas or business rules from other projects.
- Fictional data only; no secrets in the repo (`.env.example` keeps empty values).
- Business rules in `src/server/`; the UI only presents.
- Every tenant table has `organization_id` + RLS; schema changes only via `supabase/migrations/`.
- Validate every server input with Zod.
- No new runtime dependency without asking.
- Code, comments, commits and docs in English.
- Workflow per story: spec in `docs/specs/` → wait for approval → implement → tests → CI green.
- No commit, push or PR without an explicit request.