# Spec — Working days and daily goal (S4b)

> **Story:** [story-s4b-working-days.md](story-s4b-working-days.md) (approved by analysis, rev. 4)
> **Status:** IMPLEMENTED (approved in round 2, score 4.65, CONFORMANT, 2026-12-27). Rev. 3 applies the three LOW findings of that round
> **Branch:** `feat/s4b-sales`
> **Complexity:** COMPLEX. 1 migration (3 tables, 1 enum, 2 triggers, 3 new API functions, 2 changed ones), 1 new server module, 2 new forms in Settings, changes in the cards and in both charts of the dashboard. No new dependency.

---

## 1. Overview

Owners and managers edit the calendar in Settings. The database keeps every version of the calendar and of the monthly goals, with the day from which it applies. `public.dashboard` returns the versions that matter for the month, and `src/server/` works out working days, daily goals, forecast and even pace. The dashboard shows them in the two progress cards and in both charts.

### 1.1 Why versions, and not stored daily goals

Past days must keep the goal that they had (D5, D6). Storing the goal of each day would need a job that runs every midnight in the time zone of each organization, or rows written whenever someone opens a page. With versions, the goal of any past day is calculated again from what was known on that day, and always gives the same result: the net of a past day cannot change (story §2).

### 1.2 Why the rules are in TypeScript

The function returns facts (versions and nets) and `src/server/` applies the rules, as in S4a. They are pure functions, tested without a database. A prototype of §3.3 and §3.4 was run with the examples of the story: past days did not change after a change of goal and calendar, the daily goals added up to the cent, and the pace ended at the goal in every case of AC12. A month takes about 1 ms.

### 1.3 What is not affected

- **Goals page, Sales page, webhook, ranking:** same data and same numbers.
- **`set_goal` and `remove_goal`:** no change. A trigger on `goals` writes the versions, so direct inserts (seed, pgTAP) have a history too.
- **Permissions:** no new value. Only one note changes.

## 2. Requirements

### 2.1 Functional

- **FR-1** Owners and managers save the working days of the week. Every organization starts with Monday to Friday. *(D1; AC1)*
- **FR-2** They add dates (day, name, type, yearly or not) and remove them. *(D2, D3, D4; AC1, AC2)*
- **FR-3** Changes apply from today on, and the last change of a day wins. *(D5, D6, D19; AC8)*
- **FR-4** The list shows single dates from today on, and yearly dates with their next occurrence, sorted by the next day on which each one happens. *(D5; AC1)*
- **FR-5** A single date wins over a yearly one, which wins over the weekday. *(D3, D4; AC4)*
- **FR-6** Every goal has versions, however it is written. Changing the currency deletes them. *(D6, D19; AC8)*
- **FR-7** Each working day has a daily goal; days off have none. *(D7, D8, D9, D10; AC5, AC6, AC7)*
- **FR-8** The cards of the current month show the situation of today. *(D11, D14; AC9, AC11)*
- **FR-9** The cards of the current month show the forecast. *(D12, D13, D14; AC10, AC11)*
- **FR-10** The daily chart and its table show the daily goals. *(D15; AC5, AC11)*
- **FR-11** The even pace changes only on working days. *(D16; AC11, AC12)*
- **FR-12** The note of Company progress mentions the sales of today. *(D18; AC13)*
- **FR-13** The demo has the calendars of D21. *(D21; AC15)*
- **FR-14** Every change to the calendar is logged. *(D20; AC14)*

### 2.2 Non-functional

- **NFR-1 (access)** Only owners and managers read and write the calendar. The write functions refuse everyone else with one error, 42501. Clients cannot read `goal_versions`. *(D18, D19; AC3)*
- **NFR-2 (privacy)** `dashboard` returns the calendar without names, and only with a part that uses it. *(D18; AC13)*
- **NFR-3 (exact sums)** Amounts are added in whole cents. *(D8; AC6)*
- **NFR-4 (accessibility)** The daily goals are also in the table. The marks differ from the bars by shape, not only by color. Forms and lists work with the keyboard. *(AC16)*
- **NFR-5 (layout)** No sideways scrolling at 375 px. *(AC16)*

### 2.3 Constraints

- **CON-1** The database gives "today", because members cannot read the time zone.
- **CON-2** Schema changes only through a migration, applied by the agent only to the local database.
- **CON-3** `supabase/seed.sql` must be the same on every run of the generator, and the ids and numbers of S4a must not change.
- **CON-4** No new runtime dependency.

### 2.4 Extensions to the story

None. Technical details settled during the implementation, without changing a decision of the story:

- The forms of the working days and of new dates submit in a transition instead of with the form's action, as the permissions form does, so that an error does not undo the checkboxes. They need JavaScript.
- With a goal in the month, the tooltip of the daily chart names each value. A coming working day without a goal has no tooltip.
- The README explains why versions are stored instead of daily goals.

## 3. Technical approach

### 3.1 Migration: `supabase/migrations/20261230120000_working_days.sql`

**Tables**

```sql
create type public.calendar_date_kind as enum ('day_off', 'work_day');

-- The working days of the week, from `effective_from` until the next version.
create table public.work_weeks (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  effective_from date not null,
  -- From 1 (Monday) to 7 (Sunday).
  weekdays smallint[] not null
    check (cardinality(weekdays) > 0 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  primary key (organization_id, effective_from)
);

-- Days off and extra working days.
create table public.calendar_dates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- For a yearly date, the first one.
  day date not null check (day between '2000-01-01' and '2099-12-31'),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  kind public.calendar_date_kind not null,
  repeats boolean not null,
  effective_from date not null,
  -- The first day without it. Null while it is in the list. Kept, because past days still use it.
  effective_until date check (effective_until > effective_from),
  constraint calendar_dates_only_days_off_repeat check (not repeats or kind = 'day_off')
);

create index calendar_dates_organization_id_idx on public.calendar_dates (organization_id);
create unique index calendar_dates_one_single_date_per_day
  on public.calendar_dates (organization_id, day)
  where not repeats and effective_until is null;
create unique index calendar_dates_one_yearly_date_per_day
  on public.calendar_dates (organization_id, extract(month from day), extract(day from day))
  where repeats and effective_until is null;

-- The amounts that each monthly goal had. Written only by the trigger on goals.
create table public.goal_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period date not null,
  -- Null for the company goal.
  seller_id uuid,
  effective_from date not null,
  -- Null when the goal was removed.
  target_amount numeric(12, 2),
  unique nulls not distinct (organization_id, period, seller_id, effective_from),
  foreign key (organization_id, seller_id)
    references public.memberships (organization_id, id)
);
```

**Defaults and history**

```sql
-- A trigger, so that an organization created in any way has a calendar.
create function private.create_work_week()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Before any month that the app shows.
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (new.id, '2000-01-01', '{1,2,3,4,5}');
  return null;
end;
$$;

create trigger create_work_week
  after insert on public.organizations
  for each row execute function private.create_work_week();

insert into public.work_weeks (organization_id, effective_from, weekdays)
select o.id, '2000-01-01', '{1,2,3,4,5}' from public.organizations o;

-- A goal counts from the day it is written, or from the first day of its month if that is later.
create function private.record_goal_version()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  goal public.goals;
  first_day date;
begin
  if tg_op = 'DELETE' then
    goal := old;
    goal.target_amount := null;
  else
    goal := new;
  end if;

  select private.day_at(o.time_zone, now()) into first_day
  from public.organizations o
  where o.id = goal.organization_id;
  -- The organization itself is being deleted.
  if not found then
    return null;
  end if;

  -- set_goal refuses closed months, so a goal of one comes from the seed or a test.
  if goal.period > first_day or goal.period < date_trunc('month', first_day)::date then
    first_day := goal.period;
  end if;

  -- The last change of a day wins. A version can be dated after today if the time zone changed.
  delete from public.goal_versions v
  where v.organization_id = goal.organization_id
    and v.period = goal.period
    and v.seller_id is not distinct from goal.seller_id
    and v.effective_from >= first_day;
  insert into public.goal_versions
    (organization_id, period, seller_id, effective_from, target_amount)
  values
    (goal.organization_id, goal.period, goal.seller_id, first_day, goal.target_amount);
  return null;
end;
$$;

create trigger record_goal_version
  after insert or update of target_amount or delete on public.goals
  for each row execute function private.record_goal_version();

-- No daily goal was shown before, so existing goals count for their whole month.
insert into public.goal_versions
  (organization_id, period, seller_id, effective_from, target_amount)
select g.organization_id, g.period, g.seller_id, g.period, g.target_amount
from public.goals g;
```

**API functions.** Each starts with `private.lock_organization`, which refuses sellers, non-members and unknown ids with 42501.

```sql
-- SG020: invalid weekdays. SG021: date out of range. SG022: a single date before today.
-- SG023: invalid name. SG024: only days off repeat. SG025: the date is already in the list.

create function public.set_work_week(organization_id uuid, weekdays int[])
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  new_days smallint[];
  old_days smallint[];
begin
  if cardinality(set_work_week.weekdays) > 0
    and set_work_week.weekdays <@ array[1, 2, 3, 4, 5, 6, 7] then
    new_days := array(select distinct d from unnest(set_work_week.weekdays) d order by d);
  else
    raise exception 'Invalid weekdays' using errcode = 'SG020';
  end if;

  select w.weekdays into old_days
  from public.work_weeks w
  where w.organization_id = org.id
  order by w.effective_from desc
  limit 1;
  if old_days = new_days then
    return;
  end if;

  -- The last change of a day wins. A version can be dated after today if the time zone changed.
  delete from public.work_weeks w
  where w.organization_id = org.id and w.effective_from >= today;
  insert into public.work_weeks (organization_id, effective_from, weekdays)
  values (org.id, today, new_days);

  perform private.write_audit(
    org.id, 'organization.work_week_changed', 'organization', org.id,
    jsonb_build_object('old', old_days, 'new', new_days)
  );
end;
$$;

create function public.add_calendar_date(
  organization_id uuid,
  day date,
  name text,
  kind public.calendar_date_kind,
  repeats boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  clean_name text := btrim(add_calendar_date.name);
  date_id uuid;
begin
  if add_calendar_date.day is null
    or add_calendar_date.day not between '2000-01-01' and '2099-12-31' then
    raise exception 'Date out of range' using errcode = 'SG021';
  end if;
  if clean_name is null or char_length(clean_name) not between 1 and 80 then
    raise exception 'Invalid name' using errcode = 'SG023';
  end if;
  if add_calendar_date.kind is null or add_calendar_date.repeats is null
    or (add_calendar_date.repeats and add_calendar_date.kind = 'work_day') then
    raise exception 'Only days off can repeat' using errcode = 'SG024';
  end if;
  -- A yearly date can start in the past: past days do not change, because it is new today.
  if not add_calendar_date.repeats and add_calendar_date.day < today then
    raise exception 'The date is over' using errcode = 'SG022';
  end if;

  begin
    insert into public.calendar_dates
      (organization_id, day, name, kind, repeats, effective_from)
    values (
      org.id, add_calendar_date.day, clean_name, add_calendar_date.kind,
      add_calendar_date.repeats, today
    )
    returning id into date_id;
  exception when unique_violation then
    raise exception 'The date is already in the list' using errcode = 'SG025';
  end;

  perform private.write_audit(org.id, 'calendar_date.added', 'calendar_date', date_id,
    jsonb_build_object(
      'day', add_calendar_date.day, 'name', clean_name,
      'kind', add_calendar_date.kind, 'repeats', add_calendar_date.repeats
    ));
end;
$$;

-- Removing a date that is not in the list does nothing.
create function public.remove_calendar_date(organization_id uuid, date_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  org public.organizations := private.lock_organization(organization_id);
  today date := private.day_at(org.time_zone, now());
  removed public.calendar_dates;
begin
  select c.* into removed
  from public.calendar_dates c
  where c.organization_id = org.id
    and c.id = remove_calendar_date.date_id
    and c.effective_until is null;
  if not found then
    return;
  end if;

  if removed.effective_from >= today then
    -- No past day used it.
    delete from public.calendar_dates c where c.id = removed.id;
  else
    update public.calendar_dates c set effective_until = today where c.id = removed.id;
  end if;

  perform private.write_audit(org.id, 'calendar_date.removed', 'calendar_date', removed.id,
    jsonb_build_object(
      'day', removed.day, 'name', removed.name,
      'kind', removed.kind, 'repeats', removed.repeats
    ));
end;
$$;
```

`set_currency` is replaced by the same function as in S3a (`20261227120000_sales_and_permissions.sql:471-499`), plus this before the `update`:

```sql
  -- Versions of goals that were removed are in the old currency.
  delete from public.goal_versions v where v.organization_id = org.id;
```

**`public.dashboard`** is replaced (`create or replace`, same signature, so the grants stay). Changes:

- A new key `calendar`. It is null if the person sees neither own progress, company progress nor the charts.
- `own` and `company` get `net_before_today`: sold minus returned of the days of the month before today. In a past month it equals the net.
- In `charts`, `goals` replaces `goal`: the versions of the company goal of the month, oldest first.

```sql
    -- A new CTE, also used by charts.days.
    month_net as (
      select v.seller_id, v.day, v.amount from month_sales v
      union all
      select v.seller_id, v.day, -v.amount from month_returns v
    ),

      'calendar', case when sees_own or sees_company or sees_charts then jsonb_build_object(
        -- From the version in force on the first day of the month on.
        'weeks', (
          select jsonb_agg(
            jsonb_build_object('from', w.effective_from, 'weekdays', w.weekdays)
            order by w.effective_from
          )
          from public.work_weeks w
          where w.organization_id = dashboard.organization_id
            and w.effective_from >= (
              select max(f.effective_from) from public.work_weeks f
              where f.organization_id = dashboard.organization_id
                and f.effective_from <= first_day
            )
        ),
        -- Without the names, which only owners and managers can read. Oldest version first.
        'dates', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'day', c.day, 'kind', c.kind, 'repeats', c.repeats,
            'from', c.effective_from, 'until', c.effective_until
          ) order by c.effective_from, c.effective_until, c.day, c.id), '[]')
          from public.calendar_dates c
          where c.organization_id = dashboard.organization_id
            and c.day < next_month
            and (c.day >= first_day or (
              c.repeats and extract(month from c.day) = extract(month from first_day)
            ))
            and (c.effective_until is null or c.effective_until > first_day)
        )
      ) end,

        -- In charts.
        'goals', (
          select coalesce(jsonb_agg(
            jsonb_build_object('from', v.effective_from, 'amount', v.target_amount)
            order by v.effective_from
          ), '[]')
          from public.goal_versions v
          where v.organization_id = dashboard.organization_id
            and v.period = first_day and v.seller_id is null
        ),
```

**Privileges and policies**

```sql
revoke all on public.work_weeks, public.calendar_dates, public.goal_versions
  from public, anon, authenticated;
grant select on public.work_weeks, public.calendar_dates to authenticated;

-- Execute is revoked from public, anon and authenticated on the two private functions and the
-- three new public ones, and granted to authenticated on the public ones.

alter table public.work_weeks enable row level security;
alter table public.calendar_dates enable row level security;
-- No policy and no grant: only functions read it. The goals of the month follow view_goals.
alter table public.goal_versions enable row level security;

create policy "Owners and managers read the working days"
  on public.work_weeks for select to authenticated
  using (private.has_role(organization_id, 'manager'));
create policy "Owners and managers read the calendar dates"
  on public.calendar_dates for select to authenticated
  using (private.has_role(organization_id, 'manager'));
```

### 3.2 Data access

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `work_weeks` | owner, manager | `set_work_week`; trigger on `organizations` | — | `set_work_week` (versions from today on) |
| `calendar_dates` | owner, manager | `add_calendar_date` | `remove_calendar_date` | `remove_calendar_date` (added today) |
| `goal_versions` | nobody; `dashboard` returns the ones of the company to whoever sees the charts | trigger on `goals` | — | trigger on `goals`; `set_currency` |

**Rollback SQL** (deletes the calendars and the history):

```sql
begin;
drop function public.set_work_week(uuid, int[]);
drop function public.add_calendar_date(uuid, date, text, public.calendar_date_kind, boolean);
drop function public.remove_calendar_date(uuid, uuid);
drop trigger record_goal_version on public.goals;
drop trigger create_work_week on public.organizations;
drop function private.record_goal_version();
drop function private.create_work_week();
drop table public.goal_versions, public.calendar_dates, public.work_weeks;
drop type public.calendar_date_kind;
-- Then run again, with "create or replace":
--   public.dashboard from 20261229120100_dashboard.sql:44-173
--   public.set_currency from 20261227120000_sales_and_permissions.sql:471-499
commit;
```

### 3.3 Server: `src/server/calendar/`

**`schema.ts`**

- `calendarSchema`: what `dashboard` returns: `weeks` (`from`, `weekdays`) and `dates` (`day`, `kind`, `repeats`, `from`, `until`).
- `workWeekFormSchema`: `organizationId` and one checkbox per day, `day1` to `day7`, turned into `weekdays: number[]`, as in `src/server/permissions/schema.ts`. Without any, the error of the field `weekdays` is "Choose at least one day."
- `addDateFormSchema`: `organizationId`; `day` (ISO date from 2000-01-01 to 2099-12-31, "Choose a date from 2000 to 2099."); `name` (trimmed, 1 to 80, "Enter a name." and "Use at most 80 characters."); `kind` ("Choose a type."); `repeats` (checkbox, turned into a boolean). A work day that repeats has an error on `repeats`: "Only days off can repeat."
- `removeDateFormSchema`: `organizationId` and `dateId`.

**`rules.ts`** (pure, no import from the database)

```ts
/** The version in force at the end of `day` or, from today on, the newest one. Oldest first. */
export function versionOn<Version extends { from: string }>(
  versions: Version[],
  day: string,
  today: string,
) {
  return versions.findLast(({ from }) => day >= today || from <= day);
}

/** Tells the working days, as known at the end of `knownOn` or, from today on, as known now. */
export function workingDays(calendar: Calendar, knownOn: string, today: string) {
  const weekdays = versionOn(calendar.weeks, knownOn, today)?.weekdays ?? [];
  const dates = calendar.dates.filter(({ from, until }) =>
    knownOn >= today ? until === null : from <= knownOn && (until === null || knownOn < until),
  );

  return (day: string) => {
    // The last one, because two can cover the same past day if the time zone moved today back.
    const date =
      dates.findLast((date) => !date.repeats && date.day === day) ??
      dates.findLast((date) => date.repeats && date.day <= day && date.day.slice(5) === day.slice(5));
    return date ? date.kind === "work_day" : weekdays.includes(weekdayOf(day));
  };
}

/** The next time a yearly date happens, today included. */
export function nextOccurrence(day: string, today: string): string;
```

`weekdayOf` uses UTC and gives 1 for Monday to 7 for Sunday. `nextOccurrence` returns the first date itself if it has not come yet, and for February 29 the next leap year.

**`service.ts`**

- `getCalendar(organizationId)`: `requireManager`; in parallel, `current_day`, the newest row of `work_weeks`, and the rows of `calendar_dates` with `effective_until` null. Returns `weekdays` and `dates` with `{ id, name, kind, repeats, next }`, where `next` is the day itself or `nextOccurrence`. Single dates before today are left out. Sorted by `next`, then by name.
- `setWorkWeek`, `addDate`, `removeDate`: `requireManager`, then the function. SG020 to SG025 become `{ field, message }`, so that the action shows the message on the field; other errors are thrown.

| Code | Field | Message |
| --- | --- | --- |
| SG020 | `weekdays` | Choose at least one day. |
| SG021 | `day` | Choose a date from 2000 to 2099. |
| SG022 | `day` | This date is over. Choose today or a later one. |
| SG023 | `name` | Use 1 to 80 characters. |
| SG024 | `repeats` | Only days off can repeat. |
| SG025 | `day` | This date is already in the list. Remove it first. |

**`actions.ts`**: `setWorkWeekAction`, `addDateAction`, `removeDateAction`, with `parseForm`. They return `success` ("Working days saved.", "Date added.") and call `revalidatePath` for the settings page. The dashboard is rendered on every request.

### 3.4 Server: `src/server/dashboard/`

**`schema.ts`**: `own` and `company` get `net_before_today`; `calendar: calendarSchema.nullable()`; `charts.goals: { from, amount: number | null }[]` instead of `charts.goal`.

**`view.ts`**

`shareOf` divides what is left, with one more cent for the first days:

```ts
/** The part of the working day number `index` (from 0) when `count` days share `cents`. */
function shareOf(cents: number, count: number, index: number) {
  if (cents <= 0) return 0;
  return Math.floor(cents / count) + (index < cents % count ? 1 : 0);
}
```

`listDays(charts, calendar, month, today)` returns, for each day, `{ day, isWorkingDay, net, accumulated, dailyGoal, pace }`. `net` and `accumulated` do not change. For each day, in order:

1. The goal is the version of `charts.goals` in force on that day (`versionOn`). The calendar is the one known on that day, or now from today on.
2. Without a goal, `dailyGoal` and `pace` are null.
3. `dailyGoal` is null on a day off. On a working day:
   - before today: `shareOf(goal − net of the days before, working days from that day on, 0)`;
   - from today on: `shareOf(goal − net of the days before today, working days left from today on, position of the day among them)`;
   - after today, with two exceptions. If the net of the month already reaches the goal: zero. If the goal was reached before today and returns of today reopened it: the working days after today share the goal minus the net of now, with `shareOf` from position 0, and today stays at zero.
4. `pace` starts from the net of the days before when the day before had none. On a working day it goes up by `(goal − pace) / working days from that day on`. It is kept without rounding and shown in cents.

Example: goal 1,000.00, Monday to Friday, December 2026 (23 working days), 33.33 sold on the 1st, today is the 15th (13 working days left).

| Day | Daily goal | Why |
| --- | --- | --- |
| Dec 1 | 43.48 | 1,000.00 / 23, rounded up |
| Dec 2 | 43.94 | 966.67 / 22 |
| Dec 5 (Saturday) | none | day off |
| Dec 15 to 31 | 74.36 each, the last one 74.35 | 966.67 = 12 × 74.36 + 74.35 |

`describeToday(totals, calendar, month, today)` returns null for a past month, and otherwise:

```ts
{
  isWorkingDay: boolean;
  workingDaysLeft: number;       // today included
  net: number;                   // of today: net of the month − net before today
  status: "open" | "no_goal" | "reached_before" | "reopened" | "reached_today" | "no_days_left";
  dailyGoal: number | null;      // of today or, on a day off, of the next working days; only when open
  forecast: { amount: number; percent: number | null } | null;
}
```

`status`, in this order (before = net before today, now = net of the month):

| Condition | Status |
| --- | --- |
| no goal | `no_goal` |
| before ≥ goal and now ≥ goal | `reached_before` |
| now ≥ goal | `reached_today` |
| no working days left, or before ≥ goal and none after today | `no_days_left` |
| before ≥ goal | `reopened` |
| otherwise | `open` |

`dailyGoal` is `shareOf(goal − before, workingDaysLeft, 0)`, so the card and the chart show the same amount.

`forecast` is null without a working day before today (as known on each of those days) or without one left. Otherwise, in cents: `max(now, round(before × (passed + left) / passed))`, with `percentOf` for the percentage. Example: before = 126,000.00, 17 days passed, 5 left → 163,058.82; with a goal of 175,000.00, 93.17%.

`buildDashboard` adds `today` to `own` and `company`.

### 3.5 Settings page

A second card, "Working days", under "Settings", in `calendar-forms.tsx` (client component):

- Description: "Working days share the monthly goal. Changes apply from today on; past days keep their goals."
- **Days of the week:** a `fieldset` with legend "Days of the week", seven checkboxes (Monday to Sunday), its error, and "Save" (`aria-label` "Save the working days"). The marks are in state, because React resets the form after an action.
- **Days off and extra working days:** the list, or "No dates yet." Each item has the name, the badge "Day off" or "Work day", and the date (`formatDay`), with "every year" for yearly ones. "Remove" has the `aria-label` "Remove <name>, <date>".
- **Add a date:** `Date` (`type="date"`), `Name`, `Type` (Day off, Work day) and the checkbox "Repeat every year". Choosing "Work day" unmarks and disables the checkbox. After an error the values stay; after success the form is empty and "Date added." appears with `role="status"`.

No confirmation on "Remove": the date can be added again, and past days do not change.

### 3.6 Dashboard page

**`progress-card.tsx`**: in the current month, a block "Today" between the totals and the progress bar, separated by a border. Its lines:

| Status | Text |
| --- | --- |
| `open`, working day | "Today's goal: R$5,000.00" · "R$1,200.00 today" · "5 working days left, including today" |
| `open`, day off | "Today is a day off." · "R$0.00 today" · "Goal for each of the next working days: R$5,000.00" · "5 working days left" |
| `reached_before` | "The goal of the month was reached before today." · "R$… today" · the working days left |
| `reached_today` | "The goal of the month was reached today." · "R$… today" · the working days left |
| `reopened` | "Returns of today brought the month below its goal. Daily goals start again on the next working day." · "R$… today" · the working days left |
| `no_days_left`, day off | "No more working days this month." · "R$… today" |
| `no_days_left`, working day | "Returns of today brought the month below its goal, and today is the last working day." · "R$… today" |
| `no_goal` | "R$… today" · the working days left |

- On a day off, "Today is a day off." appears in every status except `no_days_left`.
- The working days left are "5 working days left, including today" on a working day and "5 working days left" on a day off. With zero, in a month that reached its goal or has none, the line is "No more working days this month".
- "1 working day left" in the singular. If the only one is today: "Today is the last working day".
- The forecast follows its own rule (§3.4) in every status, so it also appears on the last working day of a reopened month.
- When two daily goals differ by a cent (§3.4), the card shows the first one.
- Below the progress bar: "At the current rate: R$163,058.82, 93.17% of the goal". Without a goal, only the amount.

**`charts.tsx`**

- `DailyChart` becomes a `ComposedChart`, with the same bars and a `Line` on `dailyGoal` with `stroke="none"`. Its `dot` draws a short horizontal line at the height of the goal, 2 px, `var(--foreground)`, with 80% of the width of a day (`usePlotArea().width / days.length`). It draws nothing for null or zero, and the line has `activeDot={false}`. The tooltip needs `cursor={{ stroke: "var(--border)" }}`, because a `ComposedChart` shows a line there instead of a band. The `Line` makes the axis include the goals.
- With at least one daily goal, a legend like the one of `AccumulatedChart`: "Net amount" and "Daily goal".
- The tooltip shows the net, if the day has come, and the daily goal, "Day off" or "Goal reached". It also opens on days that have not come, if there is a goal. It needs `filterNull={false}`, because Recharts does not open it when all values are null, as on a coming day off.
- `AccumulatedChart` keeps its code. Its data changes.

**`page.tsx`**: with at least one non-null daily goal, the table of "Sales per day" has every day of the month and the column "Daily goal", with the amount, "Reached" (zero), "Day off", or "–" (no goal on that day). Days that have not come have "–" as the amount. Without any, the table stays as it is.

**`src/lib/permissions.ts`**: the note of Company progress becomes "The company total and goal, and the sales of today."

### 3.7 Seed

In `scripts/generate-seed.ts`, after everything that exists, so that no id changes:

- `work_weeks`: the trigger gives Monday to Friday to both. An `update` gives `{1,2,3,4,5,6}` to Aurora.
- `calendar_dates` for Aurora, yearly days off: "New Year's Day" (first date 2000-01-01) and "Christmas" (2000-12-25), both with `effective_from` 2000-01-01.
- `update public.goal_versions set effective_from = period;`, because the trigger dates the goals of the current month from the day of the load.

### 3.8 Files

| File | New/changed | Why (FR) |
| --- | --- | --- |
| `supabase/migrations/20261230120000_working_days.sql` | new | FR-1 to FR-3, FR-6, FR-14, NFR-1, NFR-2 |
| `src/server/calendar/{schema,rules,service,actions}.ts` | new | FR-1, FR-2, FR-4, FR-5 |
| `src/server/dashboard/{schema,view}.ts` | changed | FR-7 to FR-11 |
| `src/app/org/[orgId]/settings/calendar-forms.tsx` | new | FR-1, FR-2, FR-4 |
| `src/app/org/[orgId]/settings/page.tsx` | changed | FR-1, FR-2 |
| `src/app/org/[orgId]/dashboard/{page,charts,progress-card}.tsx` | changed | FR-8 to FR-11 |
| `src/lib/permissions.ts` | changed | FR-12 |
| `scripts/generate-seed.ts`, `supabase/seed.sql` | changed, generated | FR-13 |
| `src/types/database.ts` | generated | |
| `supabase/tests/calendar.test.sql` | new | §5.1 |
| `supabase/tests/{dashboard,dashboard_seed,settings,tenant_isolation}.test.sql` | changed | §5.2 to §5.4 |
| `tests/server/calendar/{schema,rules,service}.test.ts` | new | §5.5 |
| `tests/server/dashboard/{view,service}.test.ts`, `tests/server/actions.test.ts` | changed | §5.5 |
| `README.md`, `docs/PROJECT_BRIEF.md` | changed | features, demo, data model, roles table |

## 4. Acceptance criteria (story numbering)

| AC | Covered by (FR) | Verified by (test in §5) |
| --- | --- | --- |
| AC1 | FR-1, FR-2, FR-4 | 5.1, 5.5 (service), 5.7 |
| AC2 | FR-2 | 5.1, 5.5 (schema, service, actions) |
| AC3 | NFR-1 | 5.1, 5.4, 5.5 (service), 5.7 |
| AC4 | FR-5 | 5.5 (rules) |
| AC5 | FR-7, FR-10 | 5.5 (view), 5.7 |
| AC6 | FR-7, NFR-3 | 5.5 (view) |
| AC7 | FR-7 | 5.5 (view) |
| AC8 | FR-3, FR-6 | 5.1, 5.2, 5.4, 5.5 (view) |
| AC9 | FR-8 | 5.5 (view), 5.7 |
| AC10 | FR-9 | 5.5 (view) |
| AC11 | FR-8 to FR-11 | 5.5 (view), 5.7 |
| AC12 | FR-11 | 5.5 (view) |
| AC13 | NFR-2, FR-12 | 5.2, 5.7 |
| AC14 | FR-14 | 5.1 |
| AC15 | FR-13, CON-3 | 5.3, 5.6 |
| AC16 | NFR-4, NFR-5 | 5.7 |
| AC17 | all | 5.6 |

## 5. Test plan

### 5.1 `supabase/tests/calendar.test.sql` (new)

- A new organization, inserted directly and through `create_organization`, has one version, Monday to Friday, from 2000-01-01. *(AC1)*
- `set_work_week` as owner and as manager: stores the days sorted and without repetition, from today; a second change on the same day leaves one version of today; the default version stays. Saving the same days adds no version and no entry in the log. *(AC1, AC8, AC14)*
- Refused with SG020: null, empty, 0, 8, and a list with a null. *(AC2)*
- `add_calendar_date`: a single day off, a single work day, and a yearly day off with a first date in the past. The name is trimmed. *(AC1)*
- Refused: null, 1999-12-31, 2100-01-01 and `infinity` (SG021); a single date yesterday (SG022), while today is accepted; null, blank and 81 characters (SG023), while 1 and 80 are accepted; a yearly work day, a null type and a null `repeats` (SG024); a second single date for a day, and a second yearly date for a day and month with another year (SG025). A single and a yearly date for the same day are accepted. *(AC2)*
- `remove_calendar_date`: a date added today disappears; one added before (moved back in the test) stays with `effective_until` today, and the same date can be added again; an unknown id, and one of another organization, change and log nothing. *(AC1, AC8)*
- A seller, a member of another organization and an unknown organization get the same 42501 from the three functions. *(AC3)*
- The log has the author and the values of each change. *(AC14)*
- Goal versions, read as `postgres`: a goal of a future month counts from its first day; of the current month, from today; inserted directly in a closed month, from its first day. Changing it twice on one day leaves the last amount. With a version moved back to an earlier day, a change keeps it and adds today, and removing the goal adds a null. *(AC8)*
- With the organization in `Pacific/Kiritimati` (UTC+14), a change of goal and of weekdays; then the time zone becomes `Pacific/Pago_Pago` (UTC-11), where it is always an earlier day, and both change again: the newest version is the last change. For the weekdays it is dated today; for the goal, today or the first day of its month, whichever is later, because the month in Kiritimati can already be the next one. *(AC8)*
- `set_currency` deletes the versions of an organization whose goals were removed. *(AC8)*
- Deleting an organization that has goals, versions and dates works.

### 5.2 `supabase/tests/dashboard.test.sql` (changed)

- The checks of `charts.goal` (`:104`, `:123`, `:196`) now use `goals`; the ones of the whole `own` and `company` objects include `net_before_today`.
- `visible_parts()` (`:27-30`) also leaves out `calendar`, which has its own checks. The whole result of organization B (`:195-198`) gets the calendar, and the count of what a new seller receives (`:210-212`) goes from 6 to 7.
- `net_before_today`: equal to the net in a past month; without the sales and returns of today in the current one, for the company and for the seller. *(AC9)*
- `calendar`: null with only `view_ranking`; present with each of the other three, for an owner and for a manager. No name anywhere in the result. *(AC13)*
- `weeks` starts with the version in force on the first day of the month. `dates` has the single dates of the month, the yearly ones of that month of the year whose first date is not after it, and removed ones that were in force during the month, but not those of other months. *(AC8)*
- `goals` has the versions of the company in order, never the ones of a seller. *(AC8, AC13)*

### 5.3 `supabase/tests/dashboard_seed.test.sql` (changed)

- Aurora has Monday to Saturday and the two yearly dates; Harbor has Monday to Friday and no dates. Every seeded goal has one version, from the first day of its month, with its amount. *(AC15)*
- The numbers of S4a do not change. *(AC15)*

### 5.4 Other pgTAP files

- `tenant_isolation.test.sql`: an owner of A sees only the calendar of A; a seller of A sees none; nobody inserts, updates or deletes directly in the three tables; `goal_versions` cannot be read; the three functions refuse organization B; `anon` cannot run them. *(AC3)*
- `settings.test.sql`: `set_currency` still works and still refuses with goals or sales.

### 5.5 Vitest

- `tests/server/calendar/rules.test.ts` *(AC4)*: each weekday; single over yearly over weekday; a single "Work day" over a yearly day off, and over a Sunday; a yearly date in its first year, before it and later; February 29 in 2028 and in 2027; versions of weeks and dates before, on and after their first day; a removed date on the days before and from its removal on; `versionOn` with a version dated tomorrow; a date removed and added again as the other type after "today" went back, which gives the last one. `nextOccurrence`: today, later this year, next year, a first date in the future, February 29.
- `tests/server/calendar/schema.test.ts` *(AC2)*: the three forms, with every message.
- `tests/server/calendar/service.test.ts` *(AC1, AC2, AC3)*: a seller gets a 404 from the four functions; the order of the list, without single dates that passed; each code becomes its message; another error is thrown.
- `tests/server/dashboard/view.test.ts`:
  - `listDays`, daily goals: the table of §3.4; the sum from today on equals the goal minus the net before today, for every day of December 2026 as today, with 1 to 7 working days per week and amounts that do not divide; days off have none; today does not move with sales of today; higher after a bad day, lower after a good one; "Reached" as zero, and a goal again after returns of an earlier day; reopened by returns of today: goal 1,000.00, 1,010.00 on December 1 and 200.00 returned today, December 15 → zero today and 190.00 shared by the 12 working days after it, 15.84 for the first ones; reached today → the coming days are zero; no working days left; a sale dated tomorrow. *(AC5, AC6, AC7)*
  - `listDays`, history: a change of goal, of weekdays and of a date today leaves every field of the days before today equal; a goal set, removed, and removed and set again during the month; a closed month gives the same result with any later version. *(AC8, AC11)*
  - `listDays`, pace: 83,695.65 on December 15 for 175,000; flat on days off; ends at the goal after it is set, raised, lowered, and removed and set again; null while there is no goal. *(AC12)*
  - `describeToday`: each status, on a working day and on a day off; a goal reopened on the last working day, and on a day off with none left, is `no_days_left`; the daily goal equals the one of `listDays`; null in a past month. *(AC9, AC11)*
  - Forecast: the example of §3.4; first working day; no days left; no goal; sales of today above the projection; negative net; sales on days off. *(AC10)*
- `tests/server/dashboard/service.test.ts`: the new shape of the data.
- `tests/server/actions.test.ts` *(AC2)*: the three actions with success, an invalid form, and a database error on the right field.

### 5.6 Commands and checks

- `npx supabase migration up` on the database as S4a left it: both organizations get Monday to Friday, and each goal one version from the first day of its month. *(AC1)*
- `npm run db:seed` twice → the same file; the diff with `main` only has the new lines at the end. *(AC15)*
- `npx supabase db reset`, `npm run db:types`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`. *(AC17)*
- The rollback SQL inside a transaction that ends with `rollback`.

### 5.7 Manual

After `npx supabase db reset`, with the password of the README:

1. As `owner@aurora.example`, open the dashboard. The Company card shows the "Today" block and the forecast. On a Sunday, it says that it is a day off. "Sales per day" has a mark on each working day and none on Sundays. Open both tables: the daily goals from today on add up to the goal minus the net before today, and the even pace stops on Sundays. *(AC5, AC9, AC16)*
2. Open the previous month: no "Today" block and no forecast, but the marks are there. *(AC11)*
3. Settings, "Working days": unmark a day of the week that still comes this month (not today) and save. On the dashboard, the days before today are the same, and the ones from today on changed. *(AC1, AC8)*
4. Add a day off for a working day that still comes this month. Then add a work day for a day off that still comes this month, such as the day unmarked in step 3. Check the marks, and that the tooltip of a coming day off says "Day off". On the last day of a month, do steps 3 and 4 with today. Try to add yesterday, the same date again, and a work day that repeats. Remove both dates. *(AC1, AC2, AC5)*
5. Unmark every day and save: "Choose at least one day." *(AC2)*
6. Goals: raise the company goal of the current month. The past days of the chart do not change. Remove it: the marks end yesterday, and the card has no daily goal. *(AC8, AC9)*
7. As `seller1@aurora.example`: "Your month" has its own goal of today and forecast. `/org/<id>/settings` is a 404. *(AC3)*
8. As the owner, on the permissions page of a seller, read the note of Company progress. *(AC13)*
9. Repeat 1, 3 and 4 at 375 px and only with the keyboard. *(AC16)*
10. `npx supabase db reset` to end.

## 6. Risks and points of attention

- **The function changes shape.** The app of S4a does not work with the new `dashboard`, nor the new app with the old one. Nothing is published yet; later, the migration and the app go out together.
- **R3 of the story:** after a time zone change, the net of today can include a sale dated tomorrow, as the totals of the month already do.
- **Ties with the clock:** the pgTAP tests use the transaction's `now()`, so "today" does not change during a file. Tests with "tomorrow" or "yesterday" must also pass on the first and last day of a month.
- **`goals` inserted by tests:** the trigger now writes a version for each. Tests that count rows are not affected, because no test counts `goal_versions` today.

## 7. Out of scope

As in the story, §6.

## 8. Critique resolution

**Round 1 (rev. 1 → rev. 2)**

- C1 → §3.4 step 3, §5.5 and story D15.
- C2 → order of the statuses in §3.4, §3.6, §5.5 and story D11.
- C3 → §3.6.
- C4 → §5.2.
- C5 → `findLast` in §3.3, order of `dates` in §3.1, §5.5.
- C6 → §3.6 and §5.7.
- C7 → FR-4.
- C8 → §5.1 and §5.7.

**Round 2 (rev. 2 → rev. 3)** — APPROVED

- C9 → §3.6: its own text on a working day; the forecast keeps the rule of D13.
- C10 → order of `dates` in §3.1.
- C11 → §3.6.
