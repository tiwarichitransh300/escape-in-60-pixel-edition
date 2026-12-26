-- ESCAPE IN 60 leaderboard schema
-- This table is suitable for a public read / Edge Function write architecture.
create extension if not exists pgcrypto;
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 3 and 16 and nickname ~ '^[A-Za-z0-9_-]+$'),
  character text not null check (character in ('orb','basket','football','smiley','robot','ufo','custom')),
  -- Tough allows 60 + 8 + 5 + 3 seconds. Verify earned bonuses server-side.
  elapsed_ms integer not null check (elapsed_ms between 1 and 76000),
  moves integer not null check (moves between 1 and 500),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
-- NULL is reserved for historical runs whose difficulty was never recorded.
alter table public.runs add column if not exists difficulty text
  check (difficulty in ('easy','medium','tough'));
create index if not exists runs_personal_best_idx on public.runs
  (difficulty, lower(nickname), elapsed_ms, moves) where completed = true;
alter table public.runs enable row level security;
-- Public visitors can only read completed runs. No client insert/update/delete policies.
drop policy if exists "Public can read completed runs" on public.runs;
create policy "Public can read completed runs" on public.runs for select using (completed = true);
revoke insert, update, delete on public.runs from anon, authenticated;
grant select on public.runs to anon, authenticated;

-- PostgreSQL 15+. Respect the caller's RLS policies. Deduplicate before
-- limiting results so repeated attempts cannot fill a mode's top ten.
create or replace view public.leaderboard_best with (security_invoker = true) as
with personal as (
  select distinct on (difficulty, lower(nickname))
    nickname, character, difficulty, elapsed_ms, moves, completed
  from public.runs
  where completed and difficulty is not null
  order by difficulty, lower(nickname), elapsed_ms, moves, created_at desc, id
), ranked as (
  select *, row_number() over (
    partition by difficulty order by elapsed_ms, moves, lower(nickname) collate "C"
  ) as place
  from personal
)
select nickname, character, difficulty, elapsed_ms, moves, completed
from ranked where place <= 10;
grant select on public.leaderboard_best to anon, authenticated;
-- IMPORTANT: score submission must be done by a Supabase Edge Function using the
-- service role key stored server-side. Never put service_role in browser code.
-- Validate a server-issued run token / maze seed and replay or verify the route.
-- Verify and store the server-issued difficulty with each completed run.
