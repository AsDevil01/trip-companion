-- keep policy helpers and trigger functions out of the public API
create schema if not exists private;
grant usage on schema private to authenticated;

alter function public.is_member(uuid) set schema private;
alter function public.member_role(uuid) set schema private;
alter function public.can_edit(uuid) set schema private;
alter function public.can_post(uuid) set schema private;
alter function public.shares_trip(uuid) set schema private;
alter function public.handle_new_user() set schema private;
alter function public.handle_user_updated() set schema private;
alter function public.handle_new_trip() set schema private;
alter function public.touch_updated_at() set schema private;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.member_role(uuid), private.can_edit(uuid), private.can_post(uuid), private.shares_trip(uuid) to authenticated;

-- these two are the only public RPCs: preview an invite, and join with it
revoke all on function public.trip_preview(text) from public;
grant execute on function public.trip_preview(text) to anon, authenticated;
revoke all on function public.join_trip(text, text) from public, anon;
grant execute on function public.join_trip(text, text) to authenticated;
