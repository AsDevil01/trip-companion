-- The group trip that happens: private answers, and a yes by a deadline.
--
-- trip_answers holds what each person can spend, when they're free and what they won't do. Only that person can read
-- their row. The fit function reads the rows on the server and says only whether things fit, never whose answer was in
-- the way. trip_go and trip_yes are open to the group: how many must say yes, by when, and who has.

create table if not exists public.trip_answers (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  max_budget int check (max_budget is null or max_budget between 500 and 1000000),
  no_limit boolean not null default false,
  -- For a trip without dates: the ranges they can make, 'YYYY-MM-DD/YYYY-MM-DD'.
  free text[] not null default '{}' check (cardinality(free) <= 40),
  -- For a trip with dates: whether those dates work, and which dates that was about.
  dates_ok boolean,
  dates_for text check (dates_for is null or dates_for ~ '^\d{4}-\d{2}-\d{2}/\d{4}-\d{2}-\d{2}$'),
  wont text[] not null default '{}' check (cardinality(wont) <= 12),
  note text check (note is null or length(note) <= 160),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index if not exists trip_answers_user_idx on public.trip_answers(user_id);
alter table public.trip_answers enable row level security;
revoke all on public.trip_answers from anon, authenticated;
grant select on public.trip_answers to authenticated;
create policy "answers: only your own" on public.trip_answers for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.trip_go (
  trip_id uuid primary key references public.trips(id) on delete cascade,
  need int not null check (need between 2 and 30),
  by timestamptz not null,
  state text not null default 'asking' check (state in ('asking', 'on', 'off')),
  -- Dates on offer while the trip has none: [{"start": "2027-01-23", "end": "2027-01-26", "label": "Republic Day"}]
  windows jsonb not null default '[]'::jsonb check (jsonb_typeof(windows) = 'array' and jsonb_array_length(windows) <= 40),
  started_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists trip_go_started_by_idx on public.trip_go(started_by);
alter table public.trip_go enable row level security;
revoke all on public.trip_go from anon, authenticated;
grant select on public.trip_go to authenticated;
create policy "go: members read" on public.trip_go for select to authenticated using (private.is_member(trip_id));

create table if not exists public.trip_yes (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  yes boolean not null,
  at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index if not exists trip_yes_user_idx on public.trip_yes(user_id);
alter table public.trip_yes enable row level security;
revoke all on public.trip_yes from anon, authenticated;
grant select on public.trip_yes to authenticated;
create policy "yes: members read" on public.trip_yes for select to authenticated using (private.is_member(trip_id));

-- ---------- your private answers ----------
create or replace function public.save_answers(p_trip uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  a jsonb := coalesce(p_answers, '{}'::jsonb);
  v_free text[];
  v_wont text[];
begin
  if v_me is null or not private.is_member(p_trip) then raise exception 'Join the trip first'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_free from jsonb_array_elements_text(case when jsonb_typeof(a->'free') = 'array' then a->'free' else '[]'::jsonb end) x
   where x ~ '^\d{4}-\d{2}-\d{2}/\d{4}-\d{2}-\d{2}$';
  select coalesce(array_agg(distinct x), '{}') into v_wont from jsonb_array_elements_text(case when jsonb_typeof(a->'wont') = 'array' then a->'wont' else '[]'::jsonb end) x
   where x in ('night', 'flight', 'long', 'trek', 'cold', 'crowd', 'party', 'share', 'early');
  insert into public.trip_answers (trip_id, user_id, max_budget, no_limit, free, dates_ok, dates_for, wont, note, updated_at)
  values (p_trip, v_me,
    case when coalesce((a->>'no_limit')::boolean, false) then null else (a->>'max_budget')::int end,
    coalesce((a->>'no_limit')::boolean, false),
    v_free[1:40], (a->>'dates_ok')::boolean, nullif(a->>'dates_for', ''), v_wont,
    nullif(left(btrim(coalesce(a->>'note', '')), 160), ''), now())
  on conflict (trip_id, user_id) do update set
    max_budget = excluded.max_budget, no_limit = excluded.no_limit, free = excluded.free, dates_ok = excluded.dates_ok,
    dates_for = excluded.dates_for, wont = excluded.wont, note = excluded.note, updated_at = now();
end $$;

-- ---------- saying yes ----------
-- Counts the yeses and turns the trip on when there are enough. True when this call turned it on.
create or replace function private.count_yes(p_trip uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  g public.trip_go;
  n int;
begin
  select * into g from public.trip_go where trip_id = p_trip for update;
  if g.trip_id is null or g.state <> 'asking' then return false; end if;
  select count(*) into n from public.trip_yes y join public.trip_members m on m.trip_id = y.trip_id and m.user_id = y.user_id
   where y.trip_id = p_trip and y.yes;
  if n < g.need then return false; end if;
  update public.trip_go set state = 'on', decided_at = now() where trip_id = p_trip;
  -- A moment later than the yes that did it, so the chat reads in order.
  insert into public.messages (trip_id, user_id, kind, body, payload, created_at)
  values (p_trip, null, 'system', 'It''s on! ' || n || ' people said yes.', '{"type": "go", "state": "on"}'::jsonb, clock_timestamp() + interval '5 milliseconds');
  return true;
end $$;
revoke all on function private.count_yes(uuid) from public, anon, authenticated;

create or replace function public.ask_group(p_trip uuid, p_need int, p_by timestamptz, p_windows jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_name text;
begin
  if v_me is null or not private.can_edit(p_trip) then raise exception 'Only planners can ask the group'; end if;
  if p_need is null or p_need < 2 or p_need > 30 then raise exception 'At least 2 people have to say yes'; end if;
  if p_by is null or p_by < now() + interval '30 minutes' or p_by > now() + interval '90 days' then raise exception 'Pick a deadline between an hour and three months from now'; end if;
  insert into public.trip_go (trip_id, need, by, windows, started_by)
  values (p_trip, p_need, p_by, coalesce(p_windows, '[]'::jsonb), v_me)
  on conflict (trip_id) do update set need = excluded.need, by = excluded.by, state = 'asking', decided_at = null, started_at = now(), started_by = excluded.started_by,
    windows = case when p_windows is null then public.trip_go.windows else excluded.windows end;
  -- Whoever asks is in.
  insert into public.trip_yes (trip_id, user_id, yes) values (p_trip, v_me, true)
  on conflict (trip_id, user_id) do update set yes = true, at = now();
  v_name := coalesce((select name from public.profiles where id = v_me), 'A planner');
  insert into public.messages (trip_id, user_id, kind, body, payload)
  values (p_trip, v_me, 'system', v_name || ' asked who''s in. It''s on when ' || p_need || ' say yes by ' || to_char(p_by at time zone 'Asia/Kolkata', 'FMDy FMDD Mon, FMHH12:MI AM'),
    jsonb_build_object('type', 'go', 'state', 'asking'));
  perform private.count_yes(p_trip);
end $$;

create or replace function public.say_yes(p_trip uuid, p_yes boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_name text;
  v_was boolean;
  g public.trip_go;
begin
  if v_me is null or not private.can_post(p_trip) then raise exception 'Join the trip first'; end if;
  select * into g from public.trip_go where trip_id = p_trip;
  if g.trip_id is null or g.state = 'off' then raise exception 'Nobody is counting yeses for this trip right now'; end if;
  select yes into v_was from public.trip_yes where trip_id = p_trip and user_id = v_me;
  insert into public.trip_yes (trip_id, user_id, yes) values (p_trip, v_me, coalesce(p_yes, true))
  on conflict (trip_id, user_id) do update set yes = excluded.yes, at = now();
  if v_was is distinct from coalesce(p_yes, true) then
    v_name := coalesce((select name from public.profiles where id = v_me), 'A friend');
    insert into public.messages (trip_id, user_id, kind, body, payload)
    values (p_trip, v_me, 'system', v_name || case when coalesce(p_yes, true) then ' said yes' else ' can''t make it' end, '{"type": "yes"}'::jsonb);
  end if;
  if private.count_yes(p_trip) then return 'on'; end if;
  return (select state from public.trip_go where trip_id = p_trip);
end $$;

-- After the deadline, or any time: more time, go with who's in, or call it off.
create or replace function public.decide_go(p_trip uuid, p_do text, p_by timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_name text;
  n int;
begin
  if v_me is null or not private.can_edit(p_trip) then raise exception 'Only planners can decide this'; end if;
  if not exists (select 1 from public.trip_go where trip_id = p_trip) then raise exception 'Nobody has been asked yet'; end if;
  v_name := coalesce((select name from public.profiles where id = v_me), 'A planner');
  select count(*) into n from public.trip_yes where trip_id = p_trip and yes;
  if p_do = 'extend' then
    if p_by is null or p_by < now() + interval '30 minutes' or p_by > now() + interval '90 days' then raise exception 'Pick a deadline between an hour and three months from now'; end if;
    update public.trip_go set by = p_by, state = 'asking', decided_at = null where trip_id = p_trip;
    insert into public.messages (trip_id, user_id, kind, body, payload)
    values (p_trip, v_me, 'system', v_name || ' gave it more time: say yes by ' || to_char(p_by at time zone 'Asia/Kolkata', 'FMDy FMDD Mon, FMHH12:MI AM'), '{"type": "go", "state": "asking"}'::jsonb);
    perform private.count_yes(p_trip);
  elsif p_do = 'anyway' then
    update public.trip_go set state = 'on', decided_at = now() where trip_id = p_trip;
    insert into public.messages (trip_id, user_id, kind, body, payload)
    values (p_trip, v_me, 'system', 'It''s on, with the ' || n || ' who said yes.', '{"type": "go", "state": "on"}'::jsonb);
  elsif p_do = 'off' then
    update public.trip_go set state = 'off', decided_at = now() where trip_id = p_trip;
    insert into public.messages (trip_id, user_id, kind, body, payload)
    values (p_trip, v_me, 'system', v_name || ' called it off for now.', '{"type": "go", "state": "off"}'::jsonb);
  else
    raise exception 'Unknown choice';
  end if;
end $$;

-- What an invite says before you join: how many have said yes, how many it needs, by when, and the dates on offer.
create or replace function public.trip_preview_go(p_token text)
returns table (need int, by timestamptz, state text, yes int, windows jsonb, planned boolean)
language sql stable security definer set search_path = '' as $$
  select g.need, g.by, g.state,
         (select count(*)::int from public.trip_yes y join public.trip_members m on m.trip_id = y.trip_id and m.user_id = y.user_id where y.trip_id = t.id and y.yes),
         g.windows, t.plan is not null
  from public.trips t join public.trip_go g on g.trip_id = t.id where t.invite_token = p_token;
$$;

-- Leaving a trip takes your answers with you.
create or replace function private.forget_member_answers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.trip_answers where trip_id = old.trip_id and user_id = old.user_id;
  delete from public.trip_yes where trip_id = old.trip_id and user_id = old.user_id;
  return old;
end $$;
drop trigger if exists on_member_left_forget_answers on public.trip_members;
create trigger on_member_left_forget_answers after delete on public.trip_members for each row execute function private.forget_member_answers();

-- ---------- budgets leave the open answers ----------
-- "What do you like?" used to ask for a budget everyone could see. It moves to the private answers, and is no longer
-- written in the chat.
insert into public.trip_answers (trip_id, user_id, max_budget, no_limit, updated_at)
select p.trip_id, p.user_id, case p.budget when 'low' then 5000 when 'mid' then 10000 when 'high' then 20000 end, p.budget = 'any', p.updated_at
  from public.trip_prefs p join public.trip_members m on m.trip_id = p.trip_id and m.user_id = p.user_id
 where p.budget is not null
on conflict (trip_id, user_id) do nothing;
update public.trip_prefs set budget = null where budget is not null;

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
  values (p_trip, v_me, p_food, p_pace, null, p_rhythm, now())
  on conflict (trip_id, user_id) do update
    set food = excluded.food, pace = excluded.pace, budget = null, rhythm = excluded.rhythm, updated_at = now();
  -- An app that was open before this change still sends a budget: it goes to the private answers.
  if p_budget is not null then
    insert into public.trip_answers (trip_id, user_id, max_budget, no_limit)
    values (p_trip, v_me, case p_budget when 'low' then 5000 when 'mid' then 10000 when 'high' then 20000 end, p_budget = 'any')
    on conflict (trip_id, user_id) do update set max_budget = excluded.max_budget, no_limit = excluded.no_limit, updated_at = now();
  end if;
  v_name := coalesce((select name from public.profiles where id = v_me), 'A friend');
  v_line := concat_ws(', ',
    case p_food when 'veg' then 'veg food' when 'egg' then 'veg food, eggs are fine' when 'jain' then 'Jain food' when 'any' then 'eats anything' end,
    case p_pace when 'relaxed' then 'a relaxed pace' when 'balanced' then 'a balanced pace' when 'packed' then 'a packed plan' end,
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

alter table public.reminder_prefs add column if not exists go boolean not null default true;

revoke all on function public.save_answers(uuid, jsonb), public.ask_group(uuid, int, timestamptz, jsonb), public.say_yes(uuid, boolean),
  public.decide_go(uuid, text, timestamptz), public.trip_preview_go(text) from public, anon;
grant execute on function public.save_answers(uuid, jsonb), public.ask_group(uuid, int, timestamptz, jsonb), public.say_yes(uuid, boolean),
  public.decide_go(uuid, text, timestamptz), public.trip_preview_go(text) to authenticated;
grant execute on function public.trip_preview_go(text) to anon;
