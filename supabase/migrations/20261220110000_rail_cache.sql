-- Answers from RailCore (real trains and fares), kept 6 hours so the free plan's daily requests go further.
-- Server only: row-level security on and no policies, so only edge functions (service role) read or write it.
create table if not exists public.rail_cache (
  key text primary key,
  body jsonb,
  fetched_at timestamptz not null default now()
);
alter table public.rail_cache enable row level security;
