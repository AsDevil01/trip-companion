-- Small app settings kept out of the public code (for example the WhatsApp number for "Book for me").
create table if not exists public.app_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.app_config enable row level security;

drop policy if exists "Signed-in people can read app settings" on public.app_config;
create policy "Signed-in people can read app settings" on public.app_config
  for select to authenticated using (true);
-- No insert, update or delete policies: only the project owner changes these, from the dashboard.
