# Spec — Themes, side menu and sign-in (V1)

> **Story:** [story-v1-look-and-menu.md](story-v1-look-and-menu.md) (approved by analysis, rev. 3)
> **Status:** IMPLEMENTED (2026-12-31). APPROVED (rev. 3, score 4.8, 2026-12-31). Approved in round 2; rev. 3 only settles its one LOW finding.
> **Branch:** `feat/v1-look-and-menu`
> **Complexity:** STANDARD. No migration, no route, no new dependency. 2 new shadcn/ui components, 1 new layout, the shared components and the colors.

---

## 1. Overview

The colors, fonts and corners of the whole app come from the variables of `globals.css`, so the new look starts there. The shared components follow with their sizes and states. The attribute `data-theme` on `<html>` selects the theme. A small script sets it before the first paint, and a client component keeps it right afterwards.

The layout of an organization gets a menu on the left, or behind a button on narrow screens. The server decides the links with the rules of today, and the browser only marks the current one. Sign-in and sign-up get a layout of their own. The other pages outside an organization keep `CenteredCard`, with the brand.

**Why an attribute and not the class `dark`.** React owns `className` on `<html>` (the font variables). It does not know `data-theme`, so it never writes over it.

**Why a script and not a cookie.** A cookie read in the root layout would make every page dynamic, and the server cannot know the preference of the system. This is what the guide of the installed Next.js recommends (`node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md`).

## 2. Requirements

### 2.1 Functional
- **FR-1** Colors, fonts and corners of both themes, as in §3.1 and §3.2. *(D1, D5, D6, D6a, D6b, AC1, AC13)*
- **FR-2** The person chooses light, dark or system. The choice stays in `localStorage` and applies at once, in every open tab. Without a choice, or with an unknown value, it is system. *(D2, D2a, D3, AC2)*
- **FR-3** On system, a change of the preference of the system applies at once, on every page. *(D2a, D3, AC3)*
- **FR-4** The theme is set before the first paint, on every page. If the browser refuses `localStorage`, the choice lasts until the page is reloaded, and nothing fails. *(D4, AC4)*
- **FR-5** From 1024 px, the menu of D7 is on the left, as high as the window, and stays there while the page scrolls. *(D7, D7a, AC5)*
- **FR-6** Below 1024 px, a bar on top has the button of the menu and the brand. The menu opens over the page as a dialog. It closes with a link, Escape, a click outside, its close button, or when the window gets wide. *(D7, D7a, AC6)*
- **FR-7** The links and their rules are the ones of today, in the order of D8. *(D8, AC7)*
- **FR-8** The link of the current section is marked, also on a page inside it. *(D10, AC7)*
- **FR-9** The menu shows the name and the role of the person in the organization, and signs out. *(D7, AC8)*
- **FR-10** The organization in the menu opens a list of the organizations of the person, with the current one marked, and "New organization" at the end. It is there with one organization too. *(D9, AC9)*
- **FR-11** Sign-in and sign-up use the layout of D11 and D11a. Their forms, messages and redirects do not change. *(D11, D11a, AC10)*
- **FR-12** `CenteredCard` shows the brand above the card, except on TV mode. *(D12, AC11)*
- **FR-13** The notice of blocked attempts keeps its place: bottom right, above the page, below an open menu. *(AC12)*
- **FR-14** The icon of the tab is the brand, and is served without a session. *(D15, AC15)*
- **FR-15** TV mode gets the colors, the fonts and the theme, with its layout unchanged. *(D14, AC1)*

### 2.2 Non-functional
- **NFR-1** Contrast: text 4.5:1; borders of fields, focus, bars and lines of charts 3:1, on every background where they appear. *(D6, D6a, D6b, AC13)*
- **NFR-2** Everything new works with the keyboard and has a name for screen readers. *(AC6, AC7, AC9)*
- **NFR-3** No sideways scrolling at 360, 1024 and 1440 px. *(AC14)*
- **NFR-4** Nobody gains or loses access. The menu only presents; each page keeps its own check. *(D8, AC7)*

### 2.3 Constraints
- **CON-1** No new runtime dependency: `radix-ui` and `lucide-react` are installed. *(D16)*
- **CON-2** The content of the pages keeps its organization and its width of `max-w-4xl`. *(D13)*
- **CON-3** Colors only in `globals.css`. The exceptions are `icon.svg`, a file apart, and `Canvas` and `CanvasText` of `native-select.tsx`, which are colors of the system for a list that the system draws. *(AC1)*
- **CON-4** No repository file refers to the prototype or the design guides by path, because they are not in the repository.

### 2.4 Extensions to the story
None.

## 3. Technical approach

### 3.1 Colors (`src/app/globals.css`)

`@custom-variant dark` becomes `(&:is([data-theme="dark"] *))`. `:root` has the light theme and `color-scheme: light`; `[data-theme="dark"]` has the dark one and `color-scheme: dark`, so that native lists, scroll bars and date fields follow. The values are hexadecimal, which lets a test read them (§5.3).

| Variable | Light | Dark | Use |
| --- | --- | --- | --- |
| `--background` | `#ffffff` | `#0a0a0a` | page, fields |
| `--foreground` | `#171717` | `#e5e5e5` | text |
| `--heading` (new) | `#171717` | `#ffffff` | titles |
| `--card`, `--popover` | `#ffffff` | `#111111` | cards, lists, dialogs |
| `--muted`, `--secondary`, `--accent` | `#f3f3f3` | `#1b1b1b` | hover, neutral badges, code |
| `--muted-foreground` | `#666666` | `#a1a1a1` | supporting text |
| `--primary` / `--primary-foreground` | `#3ecf8e` / `#171717` | `#00dc82` / `#171717` | main button |
| `--primary-hover` (new) | `#24b47e` | `#00b96d` | its hover |
| `--link` (new) | `#2b7755` | `#00dc82` | green as text, selected link |
| `--tint` / `--tint-border` (new) | `#e6f8ef` / `#b5e8cf` | `#091f16` / `#083e28` | background of the selected link, initials |
| `--border` | `#dfdfdf` | `#262626` | lines that separate |
| `--border-strong` (new) | `#c7c7c7` | `#404040` | outline buttons |
| `--input` | `#8a8a8a` | `#737373` | borders of fields |
| `--ring`, `--chart-1` | `#1c9a68` | `#00c274` | focus, charts, progress |
| `--track` (new) | `#ececec` | `#262626` | background of a progress bar |
| `--destructive` / `--destructive-muted` (new) | `#c42b1c` / `#fdecea` | `#ff6467` / `#2a1213` | errors, dangerous actions |
| `--overlay` (new) | `rgb(0 0 0 / 50%)` | the same | behind dialogs and the open menu |
| `--sidebar` | `#fafafa` | `#0f0f0f` | menu |
| `--panel` / `--panel-foreground` / `--panel-bar` (new) | `#1c1c1c` / `#ffffff` / `#00dc82` | `#071a12` / `#ffffff` / `#00dc82` | sign-in panel |
| `--card-radius` (new) | `12px` | `8px` | cards |

`--card-foreground`, `--popover-foreground`, `--secondary-foreground` and `--accent-foreground` have the value of `--foreground`. `--chart-2` to `--chart-5` and the other `--sidebar-*` variables have no use and are deleted.

Corners: `--radius-sm` is 4 px; `--radius-md` and `--radius-lg` are 6 px (buttons and fields); `--radius-xl` is `var(--card-radius)`; `--radius-2xl` is 16 px (dialogs, celebration). `--radius-3xl` and `--radius-4xl` lose their use with the badge of §3.4 and are deleted.

The base layer changes `outline-ring/50` to `outline-ring`.

### 3.2 Fonts (`src/app/layout.tsx`, `globals.css`)

`next/font/google` loads Inter (`--font-inter`), Outfit with the weight 500 (`--font-outfit`) and Geist Mono, as today. `--font-sans` is Inter and `--font-heading` is Outfit. The base layer gives `h1`, `h2` and `h3` the heading font, weight 500, `--heading` as color and `letter-spacing: -0.015em`, so titles outside cards need no class. `CardTitle` and `AlertDialogTitle` already have the font, and get the color. `font-semibold` leaves the `h1` of `src/app/tv/tv-screen.tsx:105`, since it would win over the base layer.

### 3.3 Theme

**`src/lib/theme.ts`**, without React:

```ts
export const THEME_KEY = "theme";
export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
/** Anything unknown is "system". */
export function themeChoice(saved: string | null): ThemeChoice;
export function themeOf(choice: ThemeChoice, prefersDark: boolean): "light" | "dark";
/** Runs in <head>, before the first paint. The same rules as above, which a test compares. */
export const THEME_SCRIPT: string;
```

The script reads `localStorage` inside `try`, asks `matchMedia("(prefers-color-scheme: dark)")`, and sets `data-theme` on `<html>`. The attribute is always set, so the CSS has one rule for each theme.

**`src/app/layout.tsx`** puts the script in `<head>` with `dangerouslySetInnerHTML` (a constant, without data) and `suppressHydrationWarning` on `<html>`. It renders `<ThemeSync />` in the body. Without JavaScript, the theme is light.

**`src/components/theme.tsx`**, client:
- A store for `useSyncExternalStore`: the current choice, read from `localStorage` once, and kept in memory if the browser refuses to save. The value on the server is `null`, and no option is pressed until the browser answers.
- `ThemeSync` renders nothing. It applies the theme in a `useLayoutEffect` when it mounts, because in development React removes the attribute (same guide, "Re-applying attributes in development"). There it asks the store for the choice directly, and never uses the value of the render: during hydration that is still `null`, which would count as system and could show the wrong theme for a moment. It applies the theme again when the choice changes, on the event `storage` with the key of the theme or without a key (another tab, or cleared data), and on the event `change` of `matchMedia`.
- `ThemeControl` is a `role="group"` named "Theme", with three buttons with the icons `Sun`, `Moon` and `Monitor`, `aria-label` "Light theme", "Dark theme" and "System theme", and `aria-pressed`.

### 3.4 Shared components (`src/components/ui/`)

| Component | Change |
| --- | --- |
| `button` | Heights: default 36 px, `sm` 32, `xs` 28, `lg` 40, and the same for the icon sizes. Hover of the default with `--primary-hover`. `outline` with `--border-strong`. `destructive` with text `--destructive` on `--destructive-muted`; hover adds a border of `--destructive`, because a stronger background would lose the contrast. All variants with `dark:` leave, since the variables already change with the theme; among them, `dark:border-input` would win over `--border-strong`. `link` with `--link`. Focus: an outline of 2 px in `--ring`, 2 px away, so that it is seen on green too. `outline-none` and the `focus-visible` rings leave the base classes, or they would hide it |
| `input`, `native-select` | 36 px high (`sm` 32), background `--background`, border `--input`. Focus: border and a ring of 1 px in `--ring`, without transparency. Error: border of `--destructive`. Error with the focus: the same border and the ring of 1 px in `--ring`; Tailwind writes the `aria-invalid` rules after the `focus-visible` ones, so this state needs its own class, `aria-invalid:focus-visible:…`. The variants with `dark:` leave |
| `card` | `ring-border` instead of `ring-foreground/10`, padding of 20 px (`sm` 12) |
| `badge` | 6 px corners. `destructive`: `--destructive` on `--destructive-muted`, in both themes |
| `alert` | `destructive`: `--destructive` on `--destructive-muted`, without the 90% of the description |
| `alert-dialog` | Background `--overlay`, without blur; 16 px corners, also at the bottom of the footer (`rounded-b-2xl`), which has its own background |
| `table` | Header with `text-muted-foreground` |
| `dropdown-menu`, `sheet` (new) | Generated by the shadcn CLI, reduced to the parts that are used, with the same background and focus |

Classes outside `ui/` that change: the checkboxes use `accent-chart-1` instead of `accent-primary`, which has only 2.0:1 on a white card (`permissions-form.tsx:113,130`, `calendar-forms.tsx:61,197`, `tv-forms.tsx:56`); `ring-ring/50` in `dashboard/charts.tsx:45` becomes `ring-ring`; and the track of `progress-bar.tsx:4` becomes `bg-track` (with `bg-chart-1/20` the bar would have 2.9:1 on it).

### 3.5 Menu

**`src/server/organizations/service.ts`**: `listMyOrganizations` also selects `display_name` and returns it as `displayName`. RLS already lets people read their own membership.

**`src/server/organizations/menu.ts`** (new): `menuLinks(organization)` returns `{ section, label, href }[]`, in the order of D8, with the rules that `layout.tsx` and `organization-nav.tsx` have today:

| Link | Rule |
| --- | --- |
| Dashboard | any of `DASHBOARD_PERMISSIONS` |
| Sales | everyone |
| Goals | `view_goals` |
| Members | `view_members` |
| Integrations | owner |
| Audit, Settings | `canManage` |

**`src/lib/paths.ts`**: `isInSection(pathname, href)` is true for the address itself and for what follows it after a `/`, so `/sales-old` is not inside `/sales`.

**`src/app/org/[orgId]/layout.tsx`**:

```tsx
<div className="flex flex-1 flex-col lg:flex-row">
  <aside className="sticky top-0 hidden h-dvh w-58 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
    <Menu {...menu} />
  </aside>
  <MenuBar {...menu} />           {/* lg:hidden */}
  <div className="flex min-w-0 flex-1 flex-col">
    <main className="mx-auto grid w-full max-w-4xl gap-6 p-4 lg:p-8">{children}</main>
    <Suspense><AttemptNotices /></Suspense>
  </div>
</div>
```

The notice keeps a column that is as high as the page, so its `sticky bottom-0` and `mt-auto` work as today. `min-w-0` lets wide tables scroll inside their own box.

**`menu.tsx`** (client, new; replaces `organization-nav.tsx`): brand, `OrganizationSwitcher`, `<nav aria-label="Organization">` with an icon for each link, `ThemeControl`, and at the end the initials (decorative), name and role, and "Sign out". The current link has `aria-current="page"` on its own page and `aria-current="true"` on a page inside it. Its text uses `--link`, its background `--tint`. Long names are cut with an ellipsis, with the whole name in `title`. `onNavigate` is an optional callback for the links.

**`menu-bar.tsx`** (client, new): `sticky top-0`, 56 px, with the button "Open the menu" and the brand. The button opens a `Sheet` from the left, titled "Menu" for screen readers, with the same `Menu`. Radix keeps the focus inside, closes with Escape and with a click outside, and returns the focus to the button. The state is controlled: a link closes it, and so does the event of `matchMedia("(min-width: 64rem)")`, since a hidden dialog would keep the page locked. In `globals.css`, `html:has([data-menu-bar])` gets a `scroll-padding-top` of 56 px below 1024 px, so the bar does not cover a field with the focus.

**`organization-switcher.tsx`**: a `DropdownMenu`. Each organization is a link to `organizationHome(id)`; the current one has a check and `aria-current="true"`. After a separator, "New organization" leads to `/onboarding`. In the sheet, choosing one closes it too.

**`src/components/sign-out-button.tsx`**: a prop `iconOnly` shows only the icon, with `aria-label="Sign out"`. The other pages keep the text.

Layers: notices `z-10` and bar `z-10`; sheet, lists and dialogs `z-50`.

### 3.6 Sign-in and sign-up

**`src/app/(auth)/layout.tsx`** (new): a grid with two columns from `lg` (1.1 to 1). The first is hidden below `lg` and has `--panel` as background, an inline `<svg aria-hidden>` with nine bars of `--panel-bar` with growing opacity and a dashed line, and the sentence "Every sale, closer to the goal." in the heading font. The second has the brand on top and `<main>` with the page, at most 360 px wide, in the middle of the height.

The pages replace `CenteredCard` with a small `AuthPage` (title in `<h1>`, description, content) in the same folder. Titles: "Welcome back" with "Sign in to follow the goals of your team.", and "Create an account" with today's description. The `metadata` titles stay "Sign in" and "Create an account".

### 3.7 Brand, centered card and icon

- **`src/components/brand.tsx`** (new): the icon `TrendingUp` on a green square, and "Sales Goals BI".
- **`centered-card.tsx`**: a prop `showBrand`, true by default. `tv-screen.tsx` passes false in its three uses.
- **`src/app/icon.svg`** (new): the same drawing. `favicon.ico` is deleted.
- **`src/proxy.ts`**: `icon.svg` joins the exceptions of the matcher, as `icon\\.svg$`, so that only that address is free.

### 3.8 Data access

No change in the database. `display_name` is already granted to `authenticated` and limited by RLS.

### 3.9 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `src/app/globals.css`, `src/app/layout.tsx` | changed | FR-1 to FR-4 |
| `src/lib/theme.ts`, `src/components/theme.tsx` | new | FR-2 to FR-4 |
| `src/components/ui/{button,input,native-select,card,badge,alert,alert-dialog,table}.tsx` | changed | FR-1 |
| `src/components/ui/{dropdown-menu,sheet}.tsx` | new | FR-6, FR-10 |
| `src/app/org/[orgId]/{layout,organization-switcher}.tsx` | changed | FR-5 to FR-10, FR-13 |
| `src/app/org/[orgId]/{menu,menu-bar}.tsx` | new | FR-5 to FR-9 |
| `src/app/org/[orgId]/organization-nav.tsx` | deleted | FR-7 |
| `src/server/organizations/service.ts` | changed | FR-9 |
| `src/server/organizations/menu.ts` | new | FR-7 |
| `src/lib/paths.ts` | changed | FR-8 |
| `src/app/(auth)/{layout,auth-page}.tsx` | new | FR-11 |
| `src/app/(auth)/{sign-in,sign-up}/page.tsx` | changed | FR-11 |
| `src/components/brand.tsx`, `src/app/icon.svg` | new | FR-11, FR-12, FR-14 |
| `src/components/{centered-card,sign-out-button}.tsx`, `src/app/tv/tv-screen.tsx` | changed | FR-9, FR-12, FR-15 |
| `src/app/favicon.ico` | deleted | FR-14 |
| `src/proxy.ts` | changed | FR-14 |
| `src/app/org/[orgId]/dashboard/{charts,progress-bar}.tsx` | changed | FR-1, NFR-1 |
| `src/app/org/[orgId]/members/[sellerId]/permissions/permissions-form.tsx`, `src/app/org/[orgId]/settings/{calendar-forms,tv-forms}.tsx` | changed | FR-1, NFR-1 |
| `tests/…` (§5.1 to §5.6) | new and changed | AC16 |
| `README.md`, `docs/PROJECT_BRIEF.md`, `docs/specs/README.md` | changed | features, stories V1 to V5 |

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1, FR-15 | §5.3, §5.7 step 2 |
| AC2 | FR-2 | §5.1, §5.7 step 3 |
| AC3 | FR-3 | §5.1, §5.7 step 3 |
| AC4 | FR-4 | §5.1, §5.7 step 4 |
| AC5 | FR-5 | §5.7 step 5 |
| AC6 | FR-6 | §5.7 step 6 |
| AC7 | FR-7, FR-8 | §5.2, §5.4, §5.7 step 7 |
| AC8 | FR-9 | §5.5, §5.7 step 7 |
| AC9 | FR-10 | §5.7 step 8 |
| AC10 | FR-11 | §5.7 step 1 |
| AC11 | FR-12 | §5.7 step 9 |
| AC12 | FR-13 | §5.7 step 10 |
| AC13 | NFR-1 | §5.3, §5.7 step 2 |
| AC14 | NFR-3 | §5.7 step 2 |
| AC15 | FR-14 | §5.6, §5.7 step 1 |
| AC16 | all | §5.1 to §5.6 and CI |

## 5. Test plan

### 5.1 `tests/lib/theme.test.ts`
- `themeChoice`: the three values; `null`, empty and unknown → system. *(FR-2)*
- `themeOf`: each choice with both preferences. *(FR-3)*
- `THEME_SCRIPT` runs in `node:vm` with a false `document`, `localStorage` and `matchMedia`: for each saved value and preference it sets the same as the two functions; with a `localStorage` that throws, it follows the system. *(FR-4)*

### 5.2 `tests/server/organizations/menu.test.ts`
- Owner: seven links, in the order of D8. Manager: without Integrations. *(FR-7)*
- Seller without permissions: only Sales. With `view_goals`, `view_members`, and each permission of the dashboard: the matching link, and never Integrations, Audit or Settings. *(FR-7, NFR-4)*

### 5.3 `tests/colors.test.ts`
- Reads `globals.css`. Both themes define the same variables. *(FR-1)*
- 4.5:1: `foreground` and `muted-foreground` on `background`, `card`, `sidebar` and `muted`; `heading` on `background` and `card`; `primary-foreground` on `primary` and `primary-hover`; `link` on `background`, `card` and `tint`; `destructive` on `background`, `card` and `destructive-muted`; `panel-foreground` on `panel`. *(NFR-1)*
- 3:1: `input` on `background`, `card` and `muted`; `ring` on `background`, `card`, `sidebar`, `muted` and `tint`; `chart-1` on `card` and `track`. *(NFR-1)*
- No file of `src/**/*.tsx` has a hexadecimal color, `rgb(`, `oklch(`, or a class of the color scale of Tailwind, including black and white. *(AC1)*

### 5.4 `tests/lib/paths.test.ts`
- `isInSection`: the page, a page inside it, another section, and a name that only starts the same. *(FR-8)*

### 5.5 `tests/server/organizations/service.test.ts`
- `listMyOrganizations` gives the name of the person in each organization. *(FR-9)*

### 5.6 `tests/proxy.test.ts`
- Does not run for `/icon.svg`; runs for `/icon.svg/x` and `/iconXsvg`. *(FR-14)*

### 5.7 Manual

With the demo data, in both themes, at 360, 1024 and 1440 px of width.

1. Signed out, open the app. Expect the panel on the left and the form on the right (only the form at 360), the icon in the tab, and no error in the console. Try a wrong password, and an email without `@` with the validation of the browser turned off: the field with the error still shows the focus. Go to sign-up and back. Sign in as `owner@aurora.example`.
2. Go through every page of the menu, one sale, and the permissions of one seller. Expect the colors, readable text, visible focus with Tab, and no sideways scrolling.
3. Change the theme with a second tab open: both change. Choose system and change the preference of the system: the app follows. Reload and sign out: the choice remains.
4. In the dark theme, reload with a slow network (DevTools): no white flash. Block the data of the site and reload: the app works.
5. At 1440, scroll a long page: the menu stays. Make the window 500 px high: the menu scrolls.
6. At 360, open the menu with the keyboard. Tab stays inside. Escape closes it and returns to the button. A link and a click outside close it. Open it and widen the window: it closes and the page scrolls.
7. As owner, remove every permission of `seller2` in Members. Compare the links as owner, manager, `seller1` and `seller2`. Open a sale: "Sales" stays marked. Check the name and the role.
8. Open the list of organizations with the keyboard, and create an organization from it. Change between the two.
9. Open an address that does not exist, onboarding and an invitation: the brand is above the card. For the error page, run `docker stop supabase_rest_sales-goals-bi`, open a page, and start it again with `docker start`: the same. Open an ended TV link: no brand.
10. Cause a blocked attempt with the TV link (README, "TV mode"). The notice appears at the bottom right, does not hide the end of the page, and stays below the open menu at 360.
11. Open TV mode with the link and as a member, in both themes.

## 6. Risks and points of attention

- **The script in development.** React can warn about the script in `<head>` after a client navigation. The guide of Next.js explains it. If a warning appears in the console, use the variant with `useServerInsertedHTML` of the same guide. AC4 asks for a clean console.
- **`has-` rules in the shared components.** `card.tsx` depends on the order of its children. Change only what §3.4 lists.
- **Unused parts.** shadcn generates more parts than the menu needs. Keep only the used ones.
- **TV mode on old TVs.** Nothing here needs more than Tailwind 4 already does.

## 7. Out of scope

Everything in §6 of the story: the content of the pages, products, tabs, the profile and the languages. Also the three known details of the notice of S5b.

## 8. Critique resolution

**Round 1 (NEEDS_REVISION, 4.2)**
- C1 → fixed in §3.3: the first run reads the store.
- C2 → fixed in §3.4 (`input`, `native-select`) and §5.7 step 1.
- C3 → fixed in §3.4 and §3.9.
- C4 → fixed in §3.4. The variant `success` left the spec.
- C5 → fixed in §3.4 (`badge`) and §5.3.
- C6 → fixed in §5.7, steps 7 and 9.

**Round 2 (APPROVED, 4.8)**
- C7 → fixed in §3.4 (`alert-dialog`).
