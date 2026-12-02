-- Notes people send from the You tab. Kept here (not in analytics) so they arrive even when
-- someone has said no to analytics. People can send and delete their own notes; only the
-- project owner reads them, from the Supabase dashboard.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 3 and 2000),
  screen text check (screen is null or char_length(screen) <= 100),
  created_at timestamptz not null default now()
);

create index feedback_user_id_idx on public.feedback (user_id);

alter table public.feedback enable row level security;

create policy "feedback: send" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "feedback: delete own" on public.feedback for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.feedback from anon;
