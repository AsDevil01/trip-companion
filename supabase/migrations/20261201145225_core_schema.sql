-- ---------- tables ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text check (name is null or length(name) <= 60),
  home_city text,
  taste jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) <= 120),
  destination text,
  start_city text,
  start_date date,
  end_date date,
  travellers int not null default 1 check (travellers between 1 and 30),
  budget_per_person int,
  theme text not null default 'plain' check (theme in ('hills','beach','backwaters','desert','snow','heritage','city','plain')),
  status text not null default 'planning' check (status in ('planning','upcoming','ongoing','done')),
  request jsonb not null default '{}'::jsonb,
  plan jsonb,
  invite_token text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trips_owner_idx on public.trips(owner_id);

create table public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','planner','member','viewer')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_members_user_idx on public.trip_members(user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'user' check (kind in ('user','ai','system','proposal')),
  body text check (body is null or length(body) <= 4000),
  payload jsonb,
  visible_to uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index messages_trip_idx on public.messages(trip_id, created_at);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null default 'other' check (kind in ('bus','train','flight','cab','drive','stay','activity','insurance','other')),
  title text not null check (length(title) <= 160),
  status text not null default 'to_book' check (status in ('to_book','booked','not_needed')),
  status_source text,
  assignee uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  amount numeric(12,2),
  paid_by uuid references auth.users(id) on delete set null,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_trip_idx on public.bookings(trip_id, sort);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (length(title) <= 120),
  category text not null default 'other' check (category in ('food','travel','stay','activity','other')),
  amount numeric(12,2) not null check (amount > 0 and amount < 10000000),
  paid_by uuid not null references auth.users(id) on delete cascade,
  split jsonb not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index expenses_trip_idx on public.expenses(trip_id, created_at);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  marked_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index settlements_trip_idx on public.settlements(trip_id);

create table public.ai_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  fn text not null,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index ai_calls_user_idx on public.ai_calls(user_id, created_at);

-- ---------- helpers ----------
create or replace function public.is_member(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trip_members m where m.trip_id = p_trip and m.user_id = auth.uid());
$$;

create or replace function public.member_role(p_trip uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.trip_members m where m.trip_id = p_trip and m.user_id = auth.uid();
$$;

create or replace function public.can_edit(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.role in ('owner','planner') from public.trip_members m where m.trip_id = p_trip and m.user_id = auth.uid()), false);
$$;

create or replace function public.can_post(p_trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.role <> 'viewer' from public.trip_members m where m.trip_id = p_trip and m.user_id = auth.uid()), false);
$$;

create or replace function public.shares_trip(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members a join public.trip_members b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger trips_touch before update on public.trips for each row execute function public.touch_updated_at();
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();

-- new users get a profile; names fill in when Google is linked later
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, nullif(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_user_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set name = coalesce(name, nullif(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), ''))
   where id = new.id;
  return new;
end $$;
create trigger on_auth_user_updated after update of raw_user_meta_data on auth.users for each row execute function public.handle_user_updated();

-- the trip owner is always a member
create or replace function public.handle_new_trip() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_members (trip_id, user_id, role) values (new.id, new.owner_id, 'owner')
  on conflict (trip_id, user_id) do nothing;
  return new;
end $$;
create trigger on_trip_created after insert on public.trips for each row execute function public.handle_new_trip();

-- ---------- invite links ----------
create or replace function public.trip_preview(p_token text)
returns table (trip_id uuid, title text, destination text, start_date date, end_date date, theme text, owner_name text, member_count int)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.destination, t.start_date, t.end_date, t.theme,
         (select p.name from public.profiles p where p.id = t.owner_id),
         (select count(*)::int from public.trip_members m where m.trip_id = t.id)
  from public.trips t where t.invite_token = p_token;
$$;

create or replace function public.join_trip(p_token text, p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_trip uuid; v_name text := nullif(trim(coalesce(p_name, '')), '');
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  select id into v_trip from public.trips where invite_token = p_token;
  if v_trip is null then raise exception 'This invite link is not valid any more'; end if;
  if v_name is not null then
    update public.profiles set name = left(v_name, 60) where id = auth.uid() and name is null;
  end if;
  if not exists (select 1 from public.trip_members where trip_id = v_trip and user_id = auth.uid()) then
    insert into public.trip_members (trip_id, user_id, role) values (v_trip, auth.uid(), 'member');
    insert into public.messages (trip_id, user_id, kind, body)
    values (v_trip, auth.uid(), 'system', coalesce((select name from public.profiles where id = auth.uid()), 'A friend') || ' joined the trip');
  end if;
  return v_trip;
end $$;

-- ---------- row-level security ----------
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.messages enable row level security;
alter table public.bookings enable row level security;
alter table public.expenses enable row level security;
alter table public.settlements enable row level security;
alter table public.ai_calls enable row level security;

create policy "profiles: read self and trip mates" on public.profiles for select to authenticated using (id = (select auth.uid()) or public.shares_trip(id));
create policy "profiles: insert self" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles: update self" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "trips: members read" on public.trips for select to authenticated using (owner_id = (select auth.uid()) or public.is_member(id));
create policy "trips: create own" on public.trips for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "trips: planners edit" on public.trips for update to authenticated using (public.can_edit(id)) with check (public.can_edit(id));
create policy "trips: owner deletes" on public.trips for delete to authenticated using (owner_id = (select auth.uid()));

create policy "members: read" on public.trip_members for select to authenticated using (public.is_member(trip_id));
create policy "members: owner manages" on public.trip_members for update to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));
create policy "members: leave or remove" on public.trip_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "messages: read" on public.messages for select to authenticated
  using (public.is_member(trip_id) and (visible_to is null or visible_to = (select auth.uid())));
create policy "messages: post" on public.messages for insert to authenticated
  with check (public.can_post(trip_id) and user_id = (select auth.uid()) and kind in ('user','system') and (visible_to is null or visible_to = (select auth.uid())));
create policy "messages: planners update proposals" on public.messages for update to authenticated
  using (public.can_edit(trip_id) and kind = 'proposal') with check (public.can_edit(trip_id) and kind = 'proposal');

create policy "bookings: read" on public.bookings for select to authenticated using (public.is_member(trip_id));
create policy "bookings: add" on public.bookings for insert to authenticated with check (public.can_post(trip_id));
create policy "bookings: update" on public.bookings for update to authenticated using (public.can_post(trip_id)) with check (public.can_post(trip_id));
create policy "bookings: planners delete" on public.bookings for delete to authenticated using (public.can_edit(trip_id));

create policy "expenses: read" on public.expenses for select to authenticated using (public.is_member(trip_id));
create policy "expenses: add" on public.expenses for insert to authenticated with check (public.can_post(trip_id) and created_by = (select auth.uid()));
create policy "expenses: edit own" on public.expenses for update to authenticated using (created_by = (select auth.uid()) or public.can_edit(trip_id)) with check (public.can_post(trip_id));
create policy "expenses: delete own" on public.expenses for delete to authenticated using (created_by = (select auth.uid()) or public.can_edit(trip_id));

create policy "settlements: read" on public.settlements for select to authenticated using (public.is_member(trip_id));
create policy "settlements: add" on public.settlements for insert to authenticated with check (public.can_post(trip_id) and marked_by = (select auth.uid()));
create policy "settlements: undo own" on public.settlements for delete to authenticated using (marked_by = (select auth.uid()));

-- ---------- grants ----------
revoke all on function public.join_trip(text, text) from public, anon;
grant execute on function public.join_trip(text, text) to authenticated;
grant execute on function public.trip_preview(text) to anon, authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.messages, public.bookings, public.expenses, public.trip_members, public.trips, public.settlements;
