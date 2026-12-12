-- Date poll: the group marks every date range that works for them (more than one each), and a planner moves the trip to the winner.
-- Kept in a chat message like other polls, with payload.type = 'dates', payload.ranges and votes as { user_id: [indexes] }.

create or replace function public.create_date_poll(p_trip uuid, p_ranges jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  ranges jsonb := '[]'::jsonb;
  labels jsonb := '[]'::jsonb;
  s date;
  e date;
  id uuid;
begin
  if not private.can_post(p_trip) then raise exception 'not allowed'; end if;
  if jsonb_typeof(p_ranges) <> 'array' then raise exception 'Pick at least 2 date options'; end if;
  for r in select x from jsonb_array_elements(p_ranges) x limit 6 loop
    begin
      s := (r->>'start')::date;
      e := (r->>'end')::date;
    exception when others then
      raise exception 'Those dates don''t look right';
    end;
    if s is null or e is null or e < s or e - s > 20 or s < current_date - 1 or s > current_date + 400 then
      raise exception 'Those dates don''t look right';
    end if;
    if not ranges @> jsonb_build_array(jsonb_build_object('start', s::text, 'end', e::text)) then
      ranges := ranges || jsonb_build_array(jsonb_build_object('start', s::text, 'end', e::text));
      labels := labels || to_jsonb(left(coalesce(nullif(btrim(r->>'label'), ''), s::text || ' to ' || e::text), 60));
    end if;
  end loop;
  if jsonb_array_length(ranges) < 2 then raise exception 'Pick at least 2 date options'; end if;
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (p_trip, auth.uid(), 'poll', 'Which dates work for you?',
          jsonb_build_object('type', 'dates', 'question', 'Which dates work for you?', 'options', labels, 'ranges', ranges, 'votes', '{}'::jsonb, 'closed', false))
  returning messages.id into id;
  return id;
end $$;

-- p_options: every choice that works for you; an empty list takes your answer back.
create or replace function public.vote_dates(p_message uuid, p_options int[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
  n int;
  picked int[];
begin
  select * into m from public.messages where id = p_message and kind = 'poll';
  if m.id is null or not private.can_post(m.trip_id) then raise exception 'not allowed'; end if;
  if coalesce(m.payload->>'type', '') <> 'dates' then raise exception 'not allowed'; end if;
  if coalesce((m.payload->>'closed')::boolean, false) then raise exception 'This poll is closed'; end if;
  n := jsonb_array_length(m.payload->'options');
  select coalesce(array_agg(distinct x order by x), '{}') into picked from unnest(coalesce(p_options, '{}')) x;
  if exists (select 1 from unnest(picked) x where x < 0 or x >= n) then raise exception 'No such choice'; end if;
  update public.messages
     set payload = jsonb_set(payload, '{votes}',
       case when cardinality(picked) = 0 then coalesce(payload->'votes', '{}'::jsonb) - auth.uid()::text
            else coalesce(payload->'votes', '{}'::jsonb) || jsonb_build_object(auth.uid()::text, to_jsonb(picked)) end)
   where id = p_message;
end $$;

-- One-answer polls keep their own vote function; it no longer touches date polls.
create or replace function public.vote_poll(p_message uuid, p_option int)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message and kind = 'poll';
  if m.id is null or not private.can_post(m.trip_id) then raise exception 'not allowed'; end if;
  if coalesce(m.payload->>'type', '') = 'dates' then raise exception 'not allowed'; end if;
  if coalesce((m.payload->>'closed')::boolean, false) then raise exception 'This poll is closed'; end if;
  if p_option is not null and (p_option < 0 or p_option >= jsonb_array_length(m.payload->'options')) then raise exception 'No such choice'; end if;
  update public.messages
     set payload = jsonb_set(payload, '{votes}',
       case when p_option is null then coalesce(payload->'votes', '{}'::jsonb) - auth.uid()::text
            else coalesce(payload->'votes', '{}'::jsonb) || jsonb_build_object(auth.uid()::text, p_option) end)
   where id = p_message;
end $$;

revoke all on function public.create_date_poll(uuid, jsonb), public.vote_dates(uuid, int[]), public.vote_poll(uuid, int) from public, anon;
grant execute on function public.create_date_poll(uuid, jsonb), public.vote_dates(uuid, int[]), public.vote_poll(uuid, int) to authenticated;
