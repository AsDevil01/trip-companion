-- A planner moves the trip to new dates (usually the winner of a date poll). The plan's days and travel dates move
-- with it (the way back keeps its place relative to the last day); a longer trip gets free days at the end, a shorter
-- one loses its last days. Recorded in trip_ops like a
-- Trip AI change, with an Undo card in the chat (Undo is handled by the trip-ai function).
-- Refused while anything is booked: those bookings are for the old dates.

create or replace function public.move_trip_dates(p_trip uuid, p_start date, p_end date, p_poll uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.trips;
  after_row public.trips;
  np jsonb;
  days jsonb := '[]'::jsonb;
  d jsonb;
  o jsonb;
  lst jsonb;
  k text;
  shift_by int;
  want int;
  n int := 0;
  dropped int := 0;
  booked text[];
  changes jsonb;
  summary text;
  before_trip jsonb;
  after_trip jsonb;
  op_id uuid;
  card_id uuid;
  pm public.messages;
  chosen int;
begin
  if not private.can_edit(p_trip) then raise exception 'A planner can change the dates'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 20 then raise exception 'Those dates don''t look right'; end if;
  if p_start < current_date then raise exception 'Pick dates from today on'; end if;
  select * into t from public.trips where id = p_trip for update;
  if t.id is null then raise exception 'That trip is gone'; end if;
  if t.start_date = p_start and t.end_date = p_end then return jsonb_build_object('ok', true, 'changes', '[]'::jsonb); end if;
  select array_agg(split_part(b.title, ' · ', 1)) into booked from public.bookings b where b.trip_id = p_trip and b.status = 'booked';
  if coalesce(cardinality(booked), 0) > 0 then
    raise exception '% % already booked for the current dates. Change or cancel % first.',
      array_to_string(booked[1:3], ', '), case when cardinality(booked) = 1 then 'is' else 'are' end,
      case when cardinality(booked) = 1 then 'that booking' else 'those bookings' end;
  end if;

  shift_by := coalesce(p_start - t.start_date, 0);
  want := p_end - p_start + 1;
  np := coalesce(t.plan, '{}'::jsonb);
  for d in select x from jsonb_array_elements(coalesce(np->'days', '[]'::jsonb)) x loop
    n := n + 1;
    if n > want then dropped := dropped + 1; continue; end if;
    if coalesce(d->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then d := jsonb_set(d, '{date}', to_jsonb(((d->>'date')::date + shift_by)::text)); end if;
    days := days || jsonb_build_array(d);
  end loop;
  while jsonb_array_length(days) < want loop
    days := days || jsonb_build_array(jsonb_build_object('date', (p_start + jsonb_array_length(days))::text, 'label', 'Free day', 'items', '[]'::jsonb));
  end loop;
  np := jsonb_set(np, '{days}', days);
  foreach k in array array['getting_there', 'getting_back'] loop
    if jsonb_typeof(np->k) = 'array' then
      lst := '[]'::jsonb;
      for o in select x from jsonb_array_elements(np->k) x loop
        if coalesce(o->>'depart_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then
          o := jsonb_set(o, '{depart_date}', to_jsonb((least(case when k = 'getting_back' then p_end else '9999-12-31'::date end, (o->>'depart_date')::date + case when k = 'getting_back' then coalesce(p_end - t.end_date, shift_by) else shift_by end))::text));
        end if;
        lst := lst || jsonb_build_array(o);
      end loop;
      np := jsonb_set(np, array[k], lst);
    end if;
  end loop;
  np := np || jsonb_build_object('start_date', p_start::text, 'end_date', p_end::text, 'nights', want - 1);

  summary := 'Dates: ' || to_char(p_start, 'Dy FMDD Mon') || ' → ' || to_char(p_end, 'Dy FMDD Mon');
  changes := jsonb_build_array(summary);
  if dropped > 0 then changes := changes || to_jsonb(case when dropped = 1 then 'Removed the last day from the plan' else 'Removed the last ' || dropped || ' days from the plan' end); end if;

  before_trip := jsonb_build_object('title', t.title, 'start_date', t.start_date, 'end_date', t.end_date, 'travellers', t.travellers,
    'budget_per_person', t.budget_per_person, 'plan', t.plan, 'request', coalesce(t.request, '{}'::jsonb));
  update public.trips set start_date = p_start, end_date = p_end, plan = np where id = p_trip returning * into after_row;
  after_trip := jsonb_build_object('title', after_row.title, 'start_date', after_row.start_date, 'end_date', after_row.end_date, 'travellers', after_row.travellers,
    'budget_per_person', after_row.budget_per_person, 'plan', after_row.plan, 'request', coalesce(after_row.request, '{}'::jsonb));

  insert into public.trip_ops (trip_id, actor_id, summary, changes, ops, before, after)
  values (p_trip, auth.uid(), summary, changes,
          -- 'set_travel' makes Undo put the old travel dates back too (it keeps travel options otherwise).
          jsonb_build_array(jsonb_build_object('op', 'set_trip', 'start_date', p_start::text, 'end_date', p_end::text), jsonb_build_object('op', 'set_travel')),
          jsonb_build_object('trip', before_trip, 'bookings', '[]'::jsonb, 'removed_expenses', '[]'::jsonb),
          jsonb_build_object('trip', after_trip, 'bookings', '[]'::jsonb, 'added_expenses', '[]'::jsonb))
  returning id into op_id;
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (p_trip, auth.uid(), 'action', summary,
          jsonb_build_object('v', 2, 'summary', summary, 'changes', changes, 'op_id', op_id, 'status', 'applied', 'requested_by', auth.uid(), 'manual', true))
  returning id into card_id;
  update public.trip_ops set message_id = card_id where id = op_id;

  -- The date poll that picked these dates closes with its winner marked.
  if p_poll is not null then
    select * into pm from public.messages where id = p_poll and trip_id = p_trip and kind = 'poll' and payload->>'type' = 'dates';
    if pm.id is not null then
      select (i - 1)::int into chosen from jsonb_array_elements(pm.payload->'ranges') with ordinality r(x, i)
       where x->>'start' = p_start::text and x->>'end' = p_end::text limit 1;
      update public.messages set payload = payload || jsonb_build_object('closed', true, 'chosen', chosen) where id = pm.id;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'changes', changes);
end $$;

revoke all on function public.move_trip_dates(uuid, date, date, uuid) from public, anon;
grant execute on function public.move_trip_dates(uuid, date, date, uuid) to authenticated;
