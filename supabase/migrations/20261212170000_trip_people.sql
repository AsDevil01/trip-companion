-- People in a trip who haven't joined the app yet, so costs can be split with them from day one.
-- Their id stands in for a user id inside expenses.split. When they join, they say which one they are
-- and claim_trip_person moves their shares to their own account.
create table if not exists public.trip_people (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  claimed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists trip_people_trip_idx on public.trip_people(trip_id);
create index if not exists trip_people_created_by_idx on public.trip_people(created_by);
create index if not exists trip_people_claimed_by_idx on public.trip_people(claimed_by);

alter table public.trip_people enable row level security;
create policy "people: members read" on public.trip_people for select to authenticated using (private.is_member(trip_id));
create policy "people: members add" on public.trip_people for insert to authenticated
  with check (private.can_post(trip_id) and created_by = (select auth.uid()) and claimed_by is null);
-- Removing someone is only for a person nobody has split a cost with yet.
create policy "people: adder or planner removes" on public.trip_people for delete to authenticated
  using (
    (created_by = (select auth.uid()) or private.can_edit(trip_id))
    and claimed_by is null
    and not exists (
      select 1 from public.expenses e, jsonb_array_elements(case when jsonb_typeof(e.split) = 'array' then e.split else '[]'::jsonb end) s
      where e.trip_id = trip_people.trip_id and s.value ->> 'user_id' = trip_people.id::text
    )
  );

-- "That's me": a member takes over a person added before they joined. Their shares in every expense of the
-- trip move to their account (merged if they were already in that split).
create or replace function public.claim_trip_person(p_person uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_trip uuid; v_name text; v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'Please sign in first'; end if;
  select trip_id, name into v_trip, v_name from public.trip_people where id = p_person and claimed_by is null for update;
  if v_trip is null then raise exception 'Someone already said that is them'; end if;
  if not exists (select 1 from public.trip_members where trip_id = v_trip and user_id = v_me) then
    raise exception 'Join the trip first';
  end if;
  update public.expenses e
  set split = (
    select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'share', sh) order by u), '[]'::jsonb)
    from (
      select case when s.value ->> 'user_id' = p_person::text then v_me::text else s.value ->> 'user_id' end as u,
             round(sum((s.value ->> 'share')::numeric), 2) as sh
      from jsonb_array_elements(e.split) s
      group by 1
    ) x
  )
  where e.trip_id = v_trip
    and jsonb_typeof(e.split) = 'array'
    and exists (select 1 from jsonb_array_elements(e.split) s where s.value ->> 'user_id' = p_person::text);
  update public.trip_people set claimed_by = v_me where id = p_person;
  insert into public.messages (trip_id, user_id, kind, body)
  values (v_trip, v_me, 'system', coalesce((select name from public.profiles where id = v_me), 'A friend') || ' took over ' || v_name || '''s costs');
end $$;
revoke all on function public.claim_trip_person(uuid) from public, anon;
grant execute on function public.claim_trip_person(uuid) to authenticated;

alter publication supabase_realtime add table public.trip_people;
