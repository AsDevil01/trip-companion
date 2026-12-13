-- Packing round 2: who brings the group's things, and items made from the trip itself (tickets, photo ID)
-- so they're added once however often the list is refreshed.
alter table public.packing_items add column if not exists bring_by uuid references auth.users(id) on delete set null;
alter table public.packing_items add column if not exists source text check (source is null or length(source) <= 80);
create unique index if not exists packing_items_trip_source on public.packing_items(trip_id, source) where source is not null;
create index if not exists packing_items_bring_by on public.packing_items(bring_by);

-- Say who brings a group item. Anyone can take an item nobody has, or drop their own;
-- the planner can hand it to any member. p_user null = nobody yet.
create or replace function public.claim_packing(p_item uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare it public.packing_items;
begin
  select * into it from public.packing_items where id = p_item;
  if it.id is null or not private.can_post(it.trip_id) then raise exception 'not allowed'; end if;
  if not it.shared then raise exception 'Only group items need someone to bring them'; end if;
  if not private.can_edit(it.trip_id) then
    -- Not the planner: only yourself, and only onto a free item or off your own.
    if p_user is not null and (p_user <> auth.uid() or (it.bring_by is not null and it.bring_by <> auth.uid())) then
      raise exception 'Someone else is already bringing this';
    end if;
    if p_user is null and it.bring_by is distinct from auth.uid() then raise exception 'not allowed'; end if;
  end if;
  if p_user is not null and not exists (select 1 from public.trip_members m where m.trip_id = it.trip_id and m.user_id = p_user) then
    raise exception 'They are not in this trip';
  end if;
  update public.packing_items set bring_by = p_user where id = p_item;
  -- A new person brings it: their packed tick starts fresh.
  if p_user is distinct from it.bring_by then
    delete from public.packing_checks where item_id = p_item and user_id is distinct from p_user;
  end if;
end $$;
revoke all on function public.claim_packing(uuid, uuid) from public, anon;
grant execute on function public.claim_packing(uuid, uuid) to authenticated;

-- On insert, someone other than the planner can only name themselves as the one bringing it.
create or replace function private.packing_bring_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.bring_by is not null and (
       not new.shared
       or (new.bring_by <> auth.uid() and not private.can_edit(new.trip_id))
       or not exists (select 1 from public.trip_members m where m.trip_id = new.trip_id and m.user_id = new.bring_by)
     ) then
    new.bring_by := null;
  end if;
  return new;
end $$;
create trigger packing_items_bring_guard before insert on public.packing_items
  for each row when (auth.uid() is not null) execute function private.packing_bring_guard();

-- Clearer messages (applied as packing_claim_messages).
create or replace function public.claim_packing(p_item uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare it public.packing_items;
begin
  select * into it from public.packing_items where id = p_item;
  if it.id is null or not private.can_post(it.trip_id) then raise exception 'not allowed'; end if;
  if not it.shared then raise exception 'Only group things need someone to bring them'; end if;
  if not private.can_edit(it.trip_id) then
    if p_user is not null and p_user <> auth.uid() then raise exception 'Only the planner can hand things to someone else'; end if;
    if p_user is not null and it.bring_by is not null and it.bring_by <> auth.uid() then raise exception 'Someone else is already bringing this'; end if;
    if p_user is null and it.bring_by is distinct from auth.uid() then raise exception 'Only the person bringing it or the planner can change this'; end if;
  end if;
  if p_user is not null and not exists (select 1 from public.trip_members m where m.trip_id = it.trip_id and m.user_id = p_user) then
    raise exception 'They are not in this trip';
  end if;
  update public.packing_items set bring_by = p_user where id = p_item;
  if p_user is distinct from it.bring_by then
    delete from public.packing_checks where item_id = p_item and user_id is distinct from p_user;
  end if;
end $$;
