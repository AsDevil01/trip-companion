-- Names of everyone who took part in a trip (members, and anyone who paid, was in a split,
-- settled up or chatted), so people who left still show by name in expenses, settle up and chat.
-- Only members of the trip get anything back.
create or replace function public.trip_names(p_trip uuid)
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name
  from public.profiles p
  where private.is_member(p_trip)
    and p.id in (
      select m.user_id from public.trip_members m where m.trip_id = p_trip
      union
      select e.paid_by from public.expenses e where e.trip_id = p_trip
      union
      select (s.value ->> 'user_id')::uuid
      from public.expenses e
      cross join lateral jsonb_array_elements(case when jsonb_typeof(e.split) = 'array' then e.split else '[]'::jsonb end) s
      where e.trip_id = p_trip
        and (s.value ->> 'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      union
      select st.from_user from public.settlements st where st.trip_id = p_trip
      union
      select st.to_user from public.settlements st where st.trip_id = p_trip
      union
      select msg.user_id from public.messages msg where msg.trip_id = p_trip and msg.user_id is not null
    );
$$;

revoke all on function public.trip_names(uuid) from public, anon;
grant execute on function public.trip_names(uuid) to authenticated;
