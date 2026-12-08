-- Packing list, group polls and a cache of place locations for the trip map.

-- ---------- packing list ----------
create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (length(title) between 1 and 80),
  category text not null default 'other' check (category in ('clothes', 'toiletries', 'documents', 'gadgets', 'health', 'other')),
  shared boolean not null default false, -- one for the group (a speaker, a first-aid kit) rather than one each
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index packing_items_trip on public.packing_items(trip_id);
alter table public.packing_items enable row level security;
create policy "packing: members read" on public.packing_items for select using (private.is_member(trip_id));
create policy "packing: posters add" on public.packing_items for insert with check (private.can_post(trip_id) and created_by = (select auth.uid()));
create policy "packing: adder or planner removes" on public.packing_items for delete using (created_by = (select auth.uid()) or private.can_edit(trip_id));

-- Who has packed what: one row per person per item.
create table public.packing_checks (
  item_id uuid not null references public.packing_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);
create index packing_checks_trip on public.packing_checks(trip_id);
alter table public.packing_checks enable row level security;
create policy "packing checks: members read" on public.packing_checks for select using (private.is_member(trip_id));
create policy "packing checks: tick own" on public.packing_checks for insert with check (user_id = (select auth.uid()) and private.is_member(trip_id));
create policy "packing checks: untick own" on public.packing_checks for delete using (user_id = (select auth.uid()));

alter publication supabase_realtime add table public.packing_items, public.packing_checks;

-- ---------- polls (kept in chat messages, so they update live like any message) ----------
alter table public.messages drop constraint messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('user', 'ai', 'system', 'proposal', 'action', 'poll'));

create or replace function public.create_poll(p_trip uuid, p_question text, p_options text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_question, ''));
  opts text[];
  id uuid;
begin
  if not private.can_post(p_trip) then raise exception 'not allowed'; end if;
  select array_agg(o) into opts from (select left(btrim(x), 60) o from unnest(p_options) x where btrim(x) <> '' limit 6) s;
  if length(q) < 3 or length(q) > 140 or coalesce(array_length(opts, 1), 0) < 2 then raise exception 'A poll needs a question and at least 2 choices'; end if;
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (p_trip, auth.uid(), 'poll', q, jsonb_build_object('question', q, 'options', to_jsonb(opts), 'votes', '{}'::jsonb, 'closed', false))
  returning messages.id into id;
  return id;
end $$;

-- p_option: index of the choice, or null to take the vote back.
create or replace function public.vote_poll(p_message uuid, p_option int)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message and kind = 'poll';
  if m.id is null or not private.can_post(m.trip_id) then raise exception 'not allowed'; end if;
  if coalesce((m.payload->>'closed')::boolean, false) then raise exception 'This poll is closed'; end if;
  if p_option is not null and (p_option < 0 or p_option >= jsonb_array_length(m.payload->'options')) then raise exception 'No such choice'; end if;
  update public.messages
     set payload = jsonb_set(payload, '{votes}',
       case when p_option is null then coalesce(payload->'votes', '{}'::jsonb) - auth.uid()::text
            else coalesce(payload->'votes', '{}'::jsonb) || jsonb_build_object(auth.uid()::text, p_option) end)
   where id = p_message;
end $$;

create or replace function public.close_poll(p_message uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message and kind = 'poll';
  if m.id is null or not (m.user_id = auth.uid() or private.can_edit(m.trip_id)) then raise exception 'not allowed'; end if;
  update public.messages set payload = payload || '{"closed": true}'::jsonb where id = p_message;
end $$;

revoke all on function public.create_poll(uuid, text, text[]), public.vote_poll(uuid, int), public.close_poll(uuid) from public, anon;
grant execute on function public.create_poll(uuid, text, text[]), public.vote_poll(uuid, int), public.close_poll(uuid) to authenticated;

-- ---------- place locations for the map ----------
-- Filled only by the geocode function (one Nominatim lookup per place, ever).
create table public.places_geo (
  key text primary key,          -- lower-cased "place, area"
  name text not null,
  lat double precision,
  lon double precision,          -- null lat/lon: looked up, not found
  created_at timestamptz not null default now()
);
alter table public.places_geo enable row level security;
create policy "places: signed-in read" on public.places_geo for select to authenticated using (true);
