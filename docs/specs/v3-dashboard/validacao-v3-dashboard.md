# Validation — Dashboard, list of sales and TV mode (V3)

## Round 1 — 2026-12-31

**Verdict:** APPROVED

lint ok · typecheck ok · tests 1066/1066 in 50 files · test:db 1262/1262 in 14 files · test:parity 7/7 · build ok (`npm run lint`, `npm run typecheck`, `npm test`, `npx supabase db reset`, `npm run test:db`, `npm run test:parity`, `npm run build`). The generated types match the local database.

Base `f3fe613`, uncommitted working tree with the untracked files. "Live" means the production build on port 3123 with the local database, in headless Chrome, light theme. "API" means calls to the local API as signed-in users. The seed was applied again at the end.

### Conformance (spec → code)

`M` is `supabase/migrations/20270103120100_top_products.sql`, `D` is `src/app/org/[orgId]/dashboard/`, `S` is `src/app/org/[orgId]/sales/`.

| Item (FR/AC/test) | Status | Evidence (file:line) |
| --- | --- | --- |
| FR-1 / AC4, AC5, AC6 | OK | `M`, `public.dashboard`. The only differences from the function of S4b are the ones of §3.2. API against a separate SQL query, in both organizations: products and `full_return_count` are equal in November and December 2026; three earlier months are empty in both |
| FR-2 / AC7, AC8 | OK | `M`, `private.grant_default_permissions` and the insert; `src/lib/permissions.ts:46-51,75`. API and Live, detailed below |
| FR-3 / AC4 | OK | `src/server/dashboard/view.ts` (`summarize`); `M`, `private.tv_numbers`. Live: 210 sales for 223 sales with 13 returned in full |
| FR-4 / AC2, AC3 | OK | `D/month-strip.tsx`. Live: "reached before", "open" on the last working day, mark at 100%, past month. The other situations were read in the code and in the unit tests |
| FR-5 / AC5, AC6 | OK | `D/top-products.tsx`, `view.ts` (`topProducts`). Live: the switch works with the arrows and makes no request |
| FR-6 / AC9, AC9a | OK | `D/team-goals.tsx`, `D/seller-details.tsx`, `src/lib/podium.ts`. Live: Enter opens the numbers, the focus stays inside, and Escape returns it to the seller |
| FR-7 / AC10 | OK | `D/chart-card.tsx`. Live: the three views by keyboard, without a request |
| FR-8 / AC1, AC11 | OK | `D/page.tsx`, `src/app/org/[orgId]/layout.tsx`. Live, owner at 1440 × 900: 900 px in the current month, the month before, the three orders and the lowest first. No sideways scroll at 320, 360, 1024, 1280, 1440 and 1920 px. The 31 combinations of the five permissions show exactly their parts and take the whole width at 1440 px |
| FR-9 / AC12, AC13, AC17 | OK | `src/server/sales/service.ts` (`getSales`), `S/page.tsx`. Live: the counts by product, alone and with each status, and of returns by product equal SQL; ids of the other organization give no rows and no error in both tabs; `page=99` shows the first page; a seller filter in the address of a seller is ignored |
| FR-10 / AC14, AC16 | OK | `S/new-sale-dialog.tsx`, `S/sales-forms.tsx`. Live: archived products only in the filter; a click outside keeps the dialog; "Cancel" closes it; a sale is recorded and announced. Kept values after an error, and blocked closing while sending: read in the code |
| FR-11 / AC15, AC16 | OK | `S/sale-dialog.tsx`, `S/@modal/`, `S/[number]/`. Live: back keeps the filters, forward opens it again, a reload shows the page, a double click on the close button stays on the list, the focus returns to the row |
| FR-12 / AC18, AC19 | OK | `src/app/tv/{company,ranking,tv-screen}.tsx`. Live: 1, 3, 8 and 20 sellers with long names, in the three orders, with amounts hidden and shown, at 1280 × 720, 1920 × 1080 and 360 px: nothing is cut. The link is detailed below |
| FR-13 / AC21 | OK | `README.md`, `docs/PROJECT_BRIEF.md` |
| NFR-1 | OK | One call for the dashboard. Sales reads only the open tab (`service.ts`, unit test "reads only the list of the open tab") |
| NFR-3 / AC20 | OK | `tests/colors.test.ts`. Status, position and "Goal reached" have text |
| Tests of §5.0 to §5.6 | OK | All exist and cover what the spec describes. `dashboard_seed.test.sql` really runs its 23 checks; nothing is skipped |

**Access to the best-selling products** (API, as a seller of the demo)
- Without `view_top_products`: `products` is null in four different months, and no product name is anywhere in the answer.
- With only that permission: every other part and the calendar are null. `products`, `goals` and the other members return nothing, and sales, lines and returned lines are only their own.
- Without any part, for another organization, for the owner of another organization, and without signing in: refused with `42501`. A seller cannot give the permission to themselves, by the function or by the table.
- Live: after an owner turns it off, the part and its names are not in the page of the seller. With only that permission, the landing page is the dashboard, with only that part.

**Existing sellers.** The two migrations were applied over a seeded database at the migration before them. Sellers with "Company progress" got the new permission, also one who had only that. The one without it did not.

**Rollback.** The steps of §3.10 bring the three functions back to the text, owner and grants of before (apart from line endings), and no row of the permission stays. The order "migrations first" holds: the schemas of the app of before do not refuse unknown fields.

**TV link with hidden parts.** Four settings (only ranking, only company, both, both with amounts). Hidden parts are neither on the page nor in the data. With amounts off there is no money in either, also when the address asks for them. No product appears.

**Items that the implementer had not tested**
- Notice of the permission: turning off "Company progress" opens the warning, which names "Best-selling products" and offers to turn it off too. The text that stays on the page is right.
- Audit: the entry names "Best-selling products".
- Full page of a sale: error without a product, refund above the value, partial return with a fee, a stale tab ("This was already returned."), full return, canceling both returns, and canceling a sale of today. All work and stay on the page.
- 320 px: no page scrolls sideways, and neither do the page of a sale and the two dialogs. The table of sales still scrolls inside its card (see the notes).

### Findings

None open.

**Declared divergences.** All were checked and are what the report says. None changes the scope or a rule, so none needs a decision of the user:
- 1 to 6, 9 and 11 are technical.
- 7 (no repeated percentage), 8 (legend always there), 10 (labels of the status filter) and 12 (smaller secondary text on the TV) can be seen, but only in how things look. 12 is what makes AC18 hold at 1280 × 720. The manual test is a good moment to look at them.

There is no change outside the spec or the declared divergences, and the File List is complete.

### Notes (non-blocking)

- **906 px for a seller with all permissions.** AC1 and §5.7 ask for no scroll for an owner, and §3.5 lets the page scroll after the other parts shrink. Here the left column sets the height, with the chart already at its minimum of 10 rem, so shrinking the podium would not help. It is within the spec.
- **320 px.** With the final spacing, the table scrolls inside its card by 33 px (owner, sales), 13 px (owner, returns) and 11 px (seller, sales), and the amount is cut until it is scrolled. The spec asks for 360 px, where it fits.
- On the TV, wide initials such as "OW" reach the edge of their circle.
- One 404 appeared once in the browser console while the data of the test was being replaced. It did not appear again with the seed.
- Not verified live in this round: the dark theme, a celebration, "Reconnecting", the end of a link, full screen, touch, and browsers other than Chrome.
- The manual test (§5.8) and the remote migrations are left to the user.
