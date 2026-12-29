-- Lift log: DRAFT Postgres schema for a future Supabase backend.
-- Nothing in the app connects to this yet. See docs/supabase-migration.md for the field mapping and sync plan.
--
-- Conventions
--  * Every user-owned table has id, user_id, created_at and updated_at (updated_at drives incremental sync).
--  * Rows that sync deletions carry deleted_at (tombstones) so a delete on one device reaches the others.
--  * Row-level security limits every row to its owner: user_id = auth.uid().

create extension if not exists pgcrypto;

-- updated_at maintenance --------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- users: one row per account; device-independent preferences ------------------------------------
create table public.users (
  id              uuid primary key references auth.users (id) on delete cascade,
  units           text not null default 'lb' check (units in ('lb', 'kg')),
  prev_mode       text check (prev_mode in ('same', 'any')),
  plate_bar       numeric,                       -- AppState.pbar
  rank_machines   boolean,                       -- AppState.rkM (null = default on)
  rank_height     boolean,                       -- AppState.rkH (null = default on)
  schema_version  integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- days: one row per training date ----------------------------------------------------------------
create table public.days (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  date          date not null,                   -- DayLog key "YYYY-MM-DD"
  routine_tag   text not null default '',        -- DayLog.rt
  note          text,                            -- DayLog.note
  duration_min  integer check (duration_min > 0),-- DayLog.dur
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (user_id, date)
);

-- sets: one row per logged set -------------------------------------------------------------------
create table public.sets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  client_id   text not null,                     -- LoggedSet.id (generated on the device; conflict key)
  day_id      uuid not null references public.days (id) on delete cascade,
  date        date not null,                     -- denormalized from days for range queries
  position    integer not null,                  -- order within the day
  exercise    text not null,                     -- LoggedSet.ex (library name or custom)
  weight      numeric not null,                  -- LoggedSet.w (in the user's units at logging time)
  reps        integer not null check (reps >= 0),-- LoggedSet.r
  rir         smallint check (rir >= 0),         -- LoggedSet.rir (null = unrated)
  warmup      boolean not null default false,    -- LoggedSet.wu
  set_type    text check (set_type in ('d', 'f')),-- LoggedSet.st
  logged_at   timestamptz not null,              -- LoggedSet.t (ms epoch)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (user_id, client_id)
);
create index sets_user_date on public.sets (user_id, date);

-- routines ---------------------------------------------------------------------------------------
create table public.routines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  position    integer not null,
  name        text not null,
  items       jsonb not null default '[]',       -- RoutineItem[]: {ex, sets, w, r, note, rest?, ss?}
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

-- profile: current body data (one row per user) --------------------------------------------------
create table public.profile (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references auth.users (id) on delete cascade,
  sex         text check (sex in ('m', 'f')),
  bodyweight  numeric check (bodyweight > 0),    -- Profile.bw (user's units)
  height_cm   numeric,                           -- Profile.h
  body_fat    numeric check (body_fat between 2 and 60), -- Profile.bf
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- profile_log: dated bodyweight / body-fat history -----------------------------------------------
create table public.profile_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  date        date not null,                     -- Profile.log[].d
  bodyweight  numeric not null,                  -- Profile.log[].bw
  body_fat    numeric,                           -- Profile.log[].bf
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, date)
);

-- features: feature flags (only hide UI) ---------------------------------------------------------
create table public.features (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  key         text not null,                     -- AppState.feat key
  enabled     boolean not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, key)
);

-- status: dated context for insights -------------------------------------------------------------
create table public.status (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  effective_date  date not null,                 -- StatusEntry.d
  goal            text not null check (goal in ('bulk', 'cut', 'maint', 'none')),
  vacation        boolean not null default false,-- StatusEntry.vac
  fasting         boolean not null default false,-- StatusEntry.fast
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (user_id, effective_date)
);

-- triggers, incremental-sync indexes and row-level security --------------------------------------
do $$
declare t text;
begin
  foreach t in array array['users', 'days', 'sets', 'routines', 'profile', 'profile_log', 'features', 'status'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['days', 'sets', 'routines', 'profile', 'profile_log', 'features', 'status'] loop
    execute format('create index %I_user_updated on public.%I (user_id, updated_at)', t, t);
    execute format('create policy %I_select on public.%I for select using (user_id = auth.uid())', t, t);
    execute format('create policy %I_insert on public.%I for insert with check (user_id = auth.uid())', t, t);
    execute format('create policy %I_update on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
    execute format('create policy %I_delete on public.%I for delete using (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- users rows are keyed by the auth id itself
create policy users_select on public.users for select using (id = auth.uid());
create policy users_insert on public.users for insert with check (id = auth.uid());
create policy users_update on public.users for update using (id = auth.uid()) with check (id = auth.uid());
create policy users_delete on public.users for delete using (id = auth.uid());
