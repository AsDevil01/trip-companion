-- Friends answer from the invite link: say they can't make it, share their tastes, and vote on a stay or a ride.

-- ---------- what each person likes, per trip ----------
create table if not exists public.trip_prefs (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  food text check (food in ('veg', 'egg', 'jain', 'any')),
  pace text check (pace in ('relaxed', 'balanced', 'packed')),
  budget text check (budget in ('low', 'mid', 'high', 'any')),
  rhythm text check (rhythm in ('early', 'late', 'either')),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index if not exists trip_prefs_user_idx on public.trip_prefs(user_id);
alter table public.trip_prefs enable row level security;
create policy "prefs: members read" on public.trip_prefs for select to authenticated using (private.is_member(trip_id));

-- Saves your answers and tells the group (and Trip AI, which reads the chat) in one line.
create or replace function public.set_trip_prefs(p_trip uuid, p_food text, p_pace text, p_budget text, p_rhythm text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_name text;
  v_line text;
  v_recent uuid;
begin
  if v_me is null or not private.is_member(p_trip) then raise exception 'Join the trip first'; end if;
  insert into public.trip_prefs (trip_id, user_id, food, pace, budget, rhythm, updated_at)
  values (p_trip, v_me, p_food, p_pace, p_budget, p_rhythm, now())
  on conflict (trip_id, user_id) do update
    set food = excluded.food, pace = excluded.pace, budget = excluded.budget, rhythm = excluded.rhythm, updated_at = now();
  v_name := coalesce((select name from public.profiles where id = v_me), 'A friend');
  v_line := concat_ws(', ',
    case p_food when 'veg' then 'veg food' when 'egg' then 'veg food, eggs are fine' when 'jain' then 'Jain food' when 'any' then 'eats anything' end,
    case p_pace when 'relaxed' then 'a relaxed pace' when 'balanced' then 'a balanced pace' when 'packed' then 'a packed plan' end,
    case p_budget when 'low' then 'under ₹5,000 each' when 'mid' then '₹5,000 to ₹10,000 each' when 'high' then '₹10,000 to ₹20,000 each' when 'any' then 'any budget' end,
    case p_rhythm when 'early' then 'early starts' when 'late' then 'late starts' end);
  if v_line is null or v_line = '' then return; end if;
  v_line := v_name || ' likes ' || v_line;
  -- Changing answers within a few minutes edits the same line instead of adding another.
  select id into v_recent from public.messages
   where trip_id = p_trip and user_id = v_me and kind = 'system' and payload->>'type' = 'prefs' and created_at > now() - interval '10 minutes'
   order by created_at desc limit 1;
  if v_recent is not null then
    update public.messages set body = v_line where id = v_recent;
  else
    insert into public.messages (trip_id, user_id, kind, body, payload) values (p_trip, v_me, 'system', v_line, '{"type": "prefs"}'::jsonb);
  end if;
end $$;

-- ---------- who's going, for the invite page ----------
create or replace function public.trip_preview_people(p_token text)
returns table (names text[], waiting int)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select array_agg(split_part(coalesce(nullif(btrim(p.name), ''), 'Guest'), ' ', 1) order by m.joined_at)
                from public.trip_members m left join public.profiles p on p.id = m.user_id
               where m.trip_id = t.id), '{}'),
    greatest(0, t.travellers - (select count(*)::int from public.trip_members m where m.trip_id = t.id))
  from public.trips t where t.invite_token = p_token;
$$;

-- "Can't make it" from the invite page: tells the group once, without joining.
create or replace function public.decline_invite(p_token text, p_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_trip uuid;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if v_me is null then raise exception 'Please sign in first'; end if;
  select id into v_trip from public.trips where invite_token = p_token;
  if v_trip is null then raise exception 'This invite link is not valid any more'; end if;
  if exists (select 1 from public.trip_members where trip_id = v_trip and user_id = v_me) then raise exception 'You are already in this trip'; end if;
  if v_name is not null then update public.profiles set name = left(v_name, 60) where id = v_me and name is null; end if;
  if exists (select 1 from public.messages where trip_id = v_trip and user_id = v_me and payload->>'type' = 'declined') then return; end if;
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (v_trip, v_me, 'system', coalesce(left(v_name, 40), (select name from public.profiles where id = v_me), 'A friend') || ' can''t make it this time', '{"type": "declined"}'::jsonb);
end $$;

-- ---------- a vote on a stay or a ride, tied to its booking ----------
create or replace function public.create_booking_poll(p_booking uuid, p_question text, p_options text[], p_picks jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  q text := left(btrim(coalesce(p_question, '')), 140);
  opts text[];
  id uuid;
begin
  select * into b from public.bookings where bookings.id = p_booking;
  if b.id is null or not private.can_post(b.trip_id) then raise exception 'not allowed'; end if;
  if b.status <> 'to_book' then raise exception 'This is already booked'; end if;
  select array_agg(left(btrim(x), 80)) into opts from unnest(p_options) x where btrim(x) <> '';
  if length(q) < 3 or coalesce(array_length(opts, 1), 0) not between 2 and 4 then raise exception 'A vote needs 2 to 4 choices'; end if;
  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) <> array_length(opts, 1) then raise exception 'Choices don''t match'; end if;
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (b.trip_id, auth.uid(), 'poll', q, jsonb_build_object(
    'type', 'booking', 'booking_id', b.id, 'kind', b.kind, 'question', q, 'options', to_jsonb(opts),
    'picks', p_picks, 'votes', '{}'::jsonb, 'closed', false))
  returning messages.id into id;
  return id;
end $$;

-- Marks the vote as decided once the planner has put the winner on the booking.
create or replace function public.decide_booking_poll(p_message uuid, p_option int)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message and kind = 'poll' and payload->>'type' = 'booking';
  if m.id is null or not private.can_edit(m.trip_id) then raise exception 'Only planners can pick the winner'; end if;
  if p_option < 0 or p_option >= jsonb_array_length(m.payload->'options') then raise exception 'No such choice'; end if;
  update public.messages set payload = payload || jsonb_build_object('closed', true, 'decided', p_option) where id = p_message;
  insert into public.messages (trip_id, user_id, kind, body)
  values (m.trip_id, auth.uid(), 'system',
    coalesce((select name from public.profiles where id = auth.uid()), 'A planner') || ' went with ' || split_part(m.payload->'options'->>p_option, ' · ', 1) || ' from the vote');
end $$;

revoke all on function public.set_trip_prefs(uuid, text, text, text, text), public.trip_preview_people(text), public.decline_invite(text, text),
  public.create_booking_poll(uuid, text, text[], jsonb), public.decide_booking_poll(uuid, int) from public, anon;
grant execute on function public.set_trip_prefs(uuid, text, text, text, text), public.trip_preview_people(text), public.decline_invite(text, text),
  public.create_booking_poll(uuid, text, text[], jsonb), public.decide_booking_poll(uuid, int) to authenticated;
grant execute on function public.trip_preview_people(text) to anon;
