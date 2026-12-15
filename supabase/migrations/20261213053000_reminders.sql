-- Phone reminders (web push). Each phone that turns reminders on saves one subscription; the reminders function
-- sends at most one of each kind per trip and day, recorded in reminder_log.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) < 1000),
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  created_at timestamptz not null default now(),
  last_sent timestamptz
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "own subscriptions read" on public.push_subscriptions for select using (user_id = auth.uid());
create policy "own subscriptions delete" on public.push_subscriptions for delete using (user_id = auth.uid());

-- Saves this phone for the caller. The same phone may have been saved under an earlier guest account.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from push_subscriptions where endpoint = p_endpoint and user_id <> auth.uid();
  insert into push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

create table if not exists public.reminder_prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  day boolean not null default true,
  travel boolean not null default true,
  packing boolean not null default true,
  settle boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.reminder_prefs enable row level security;
create policy "own prefs read" on public.reminder_prefs for select using (user_id = auth.uid());
create policy "own prefs insert" on public.reminder_prefs for insert with check (user_id = auth.uid());
create policy "own prefs update" on public.reminder_prefs for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- What was sent, so nothing goes twice. Only the server reads it.
create table if not exists public.reminder_log (
  user_id uuid not null references auth.users on delete cascade,
  trip_id uuid not null references public.trips on delete cascade,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, trip_id, kind, ref)
);
alter table public.reminder_log enable row level security;
revoke all on public.reminder_log from anon, authenticated;

-- Keys the server makes for itself (the push signing key, the key the timer uses). Only the server reads them.
create table if not exists public.server_secrets (
  name text primary key,
  value jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.server_secrets enable row level security;
revoke all on public.server_secrets from anon, authenticated;
insert into public.server_secrets (name, value) values ('reminders_run_key', to_jsonb(encode(extensions.gen_random_bytes(24), 'hex')))
on conflict (name) do nothing;

create extension if not exists pg_cron;

-- The timer (set up after the reminders function was deployed):
-- select cron.schedule('trip-reminders', '*/15 * * * *', $job$ select net.http_post(
--   url := 'https://imoawrlstbhajrtdelsi.supabase.co/functions/v1/reminders',
--   headers := jsonb_build_object('Content-Type','application/json','x-run-key', (select value #>> '{}' from public.server_secrets where name='reminders_run_key')),
--   body := '{"action":"run"}'::jsonb, timeout_milliseconds := 30000) $job$);
