-- Life Hub, drop 2 (Money, Family & Friends, Fitness).
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again: it only creates what is missing and resets the access rules.
--
-- New tables for the Life Hub only. The Brain never reads them, and they are not
-- in its Check or Copy Supabase -> Sheet, so the Google Sheet never sees them.
-- Same rules as every other table: user_id is filled in from whoever is signed in,
-- Row Level Security shows each signed-in user only their own rows ("own rows"),
-- and signed-out visitors (anon) get nothing.
-- Family & Friends needs no new columns: rhythm uses people.see_every_days
-- (7 = weekly, 90 = a few times a year, 0 = ad hoc, empty = not set yet).

-- Money: the buy list. One row per thing to buy (or already bought).
create table if not exists brain.buys (
  row_id      bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  id          text not null,
  item        text not null,
  category    text,                            -- Clothing, Home, Office & Tech, Hobbies, Media, Pet, Health, Other
  stage       text not null default 'Idea',    -- Idea, Researched, Slotted, Bought
  project     text,                            -- a group of buys (e.g. Feb trip)
  sort_order  numeric,                         -- order within the project
  priority    numeric,                         -- 1 first
  rrp         numeric,                         -- price each
  sale_low    numeric,                         -- lowest sale price seen
  qty         numeric not null default 1,
  room        text,
  needed_by   text,                            -- words (Move day, Before Feb trip)
  needed_date date,                            -- a date it must be bought by, when there is one
  waiting_for text,                            -- Sale, Release, Research, or words
  link        text,
  note        text,
  plan_it     boolean not null default false,  -- marked to plan: the Plan spaces it across pays
  starred     boolean not null default false,  -- ★ on the calendar
  star_date   date,
  plan_id     text,                            -- the calendar item for the ★
  pay_in_4    boolean not null default false,
  bought_on   date,
  paid        numeric,
  source      text,                            -- where it came from (sheet id)
  updated_at  timestamptz not null default now(),
  unique (user_id, id)
);

-- Money: known payments the Plan works around (rego, insurance, a holiday deposit).
create table if not exists brain.payments (
  row_id       bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  id           text not null,
  name         text not null,
  amount       numeric,
  date         date,
  from_savings boolean not null default false, -- paid from savings: shown, but takes no room from the pay
  starred      boolean not null default false,
  plan_id      text,
  note         text,
  updated_at   timestamptz not null default now(),
  unique (user_id, id)
);

-- Fitness: walking routes (a record of steps for a usual walk).
create table if not exists brain.routes (
  row_id      bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  id          text not null,
  name        text not null,
  steps       numeric,
  km          numeric,
  note        text,
  last_walked date,
  updated_at  timestamptz not null default now(),
  unique (user_id, id)
);

-- Fitness: other activities (done = a dated record; try = on the To try list).
create table if not exists brain.activities (
  row_id     bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  status     text not null default 'done',     -- done, try
  date       date,
  activity   text not null,
  minutes    numeric,
  note       text,
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

-- Fitness: daily history from before the Log (the 💪 sheet, 2020 to 2025).
-- Read-only in the app. Where the Log has a day, the Log wins.
create table if not exists brain.fitness_history (
  row_id      bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  date        date not null,
  steps       numeric,
  km          numeric,
  active_mins numeric,
  pages       numeric,
  updated_at  timestamptz not null default now(),
  unique (user_id, date)
);

do $$
declare t text;
begin
  foreach t in array array['buys','payments','routes','activities','fitness_history'] loop
    execute format('alter table brain.%I enable row level security', t);
    execute format('create index if not exists %I on brain.%I (user_id)', t || '_user_idx', t);
    execute format('drop trigger if exists touch on brain.%I', t);
    execute format('create trigger touch before update on brain.%I for each row execute function brain.touch()', t);
    execute format('drop policy if exists "own rows" on brain.%I', t);
    execute format('create policy "own rows" on brain.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Access: signed-in users only (RLS above narrows that to their own rows).
revoke all on all tables in schema brain from anon, public;
grant select, insert, update, delete on all tables in schema brain to authenticated;
grant usage, select on all sequences in schema brain to authenticated;

-- Tell the Data API to pick up the new tables.
notify pgrst, 'reload schema';

-- Check: should list the five new tables, each with RLS on.
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'brain' and c.relname in ('buys','payments','routes','activities','fitness_history')
order by 1;
