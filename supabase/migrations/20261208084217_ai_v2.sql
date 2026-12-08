-- AI v2: model health shared by all functions, richer AI call logs, a log of changes Trip AI made (for Undo),
-- action cards in chat, and richer feedback.

-- Models resting after a rate limit, overload or retirement. Only the edge functions (service role) use it.
create table if not exists public.ai_model_health (
  model text primary key,
  cold_until timestamptz not null,
  last_status int,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.ai_model_health enable row level security;

alter table public.ai_calls add column if not exists model text;
alter table public.ai_calls add column if not exists ms int;
alter table public.ai_calls add column if not exists error text;

-- Chat can now carry "action" cards: changes Trip AI made, with Undo.
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('user','ai','system','proposal','action'));

-- Every change Trip AI applies, with what it looked like before and after, so it can be undone.
create table if not exists public.trip_ops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  summary text not null,
  changes jsonb not null default '[]'::jsonb,
  ops jsonb not null default '[]'::jsonb,
  before jsonb not null,
  after jsonb not null,
  status text not null default 'applied' check (status in ('applied','undone')),
  undone_by uuid references auth.users(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists trip_ops_trip_idx on public.trip_ops(trip_id, created_at);
create index if not exists trip_ops_actor_idx on public.trip_ops(actor_id);
create index if not exists trip_ops_undone_by_idx on public.trip_ops(undone_by);
create index if not exists trip_ops_message_idx on public.trip_ops(message_id);
alter table public.trip_ops enable row level security;
drop policy if exists "Members read their trip's changes" on public.trip_ops;
create policy "Members read their trip's changes" on public.trip_ops for select to authenticated using (private.is_member(trip_id));
-- Writes only from the trip-ai function.

-- Feedback: what kind, how it went, and where it happened, so it can be acted on.
alter table public.feedback add column if not exists category text check (category is null or category in ('bug','idea','ai','confusing','praise'));
alter table public.feedback add column if not exists rating int check (rating is null or rating between 1 and 5);
alter table public.feedback add column if not exists trip_id uuid references public.trips(id) on delete set null;
alter table public.feedback add column if not exists context jsonb not null default '{}'::jsonb;
alter table public.feedback add column if not exists status text not null default 'new' check (status in ('new','planned','done','later','wontfix'));
alter table public.feedback add column if not exists reply text;
create index if not exists feedback_trip_idx on public.feedback(trip_id);
