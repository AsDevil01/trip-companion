-- Indexes for foreign keys the database advisor flagged, so deletes of people and lookups by person stay fast.
create index if not exists bookings_assignee_idx on public.bookings(assignee);
create index if not exists bookings_paid_by_idx on public.bookings(paid_by);
create index if not exists expenses_created_by_idx on public.expenses(created_by);
create index if not exists expenses_paid_by_idx on public.expenses(paid_by);
create index if not exists messages_user_idx on public.messages(user_id);
create index if not exists messages_visible_to_idx on public.messages(visible_to);
create index if not exists packing_checks_user_idx on public.packing_checks(user_id);
create index if not exists packing_items_created_by_idx on public.packing_items(created_by);
create index if not exists settlements_from_user_idx on public.settlements(from_user);
create index if not exists settlements_to_user_idx on public.settlements(to_user);
create index if not exists settlements_marked_by_idx on public.settlements(marked_by);
