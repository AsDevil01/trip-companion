-- How an expense was split, so the list can say "split by shares" or "exact amounts".
alter table public.expenses
  add column if not exists split_kind text not null default 'equal'
  check (split_kind in ('equal', 'shares', 'exact'));
