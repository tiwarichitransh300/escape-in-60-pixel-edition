-- ESCAPE IN 60 leaderboard schema
-- This table is suitable for a public read / Edge Function write architecture.
create extension if not exists pgcrypto;
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 3 and 16 and nickname ~ '^[A-Za-z0-9_-]+$'),
  character text not null check (character in ('orb','basket','football','smiley','robot','ufo','custom')),
  -- Tough allows 60 + 15 + 8 + 5 seconds. Verify earned bonuses server-side.
  elapsed_ms integer not null check (elapsed_ms between 1 and 88000),
  moves integer not null check (moves between 1 and 500),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists runs_leaderboard_idx on public.runs (elapsed_ms asc, moves asc) where completed = true;
alter table public.runs enable row level security;
-- Public visitors can only read completed runs. No client insert/update/delete policies.
drop policy if exists "Public can read completed runs" on public.runs;
create policy "Public can read completed runs" on public.runs for select using (completed = true);
revoke insert, update, delete on public.runs from anon, authenticated;
grant select on public.runs to anon, authenticated;
-- IMPORTANT: score submission must be done by a Supabase Edge Function using the
-- service role key stored server-side. Never put service_role in browser code.
-- Validate a server-issued run token / maze seed and replay or verify the route.
