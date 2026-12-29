-- Roads between a trip's stops, so each stretch is looked up once. Only the server reads and writes it.
create table if not exists public.road_cache (
  key text primary key,
  line jsonb,
  km real,
  mins integer,
  created_at timestamptz not null default now()
);
alter table public.road_cache enable row level security;
revoke all on public.road_cache from anon, authenticated;
