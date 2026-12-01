-- people can delete their own chat messages (used by "Delete my data")
create policy "messages: delete own" on public.messages for delete to authenticated using (user_id = (select auth.uid()));
-- and clear their own name
-- (profiles update policy already allows self-updates)

-- pg_net lets us smoke-test the edge functions from SQL
create extension if not exists pg_net;
