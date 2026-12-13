-- Track leftover additions (future only). Used for Stats "Leftovers added" count.
-- No backfill: rows are created only when a leftover is added after this migration.

create table public.leftover_added_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index leftover_added_events_household_created_idx
  on public.leftover_added_events (household_id, created_at desc);

alter table public.leftover_added_events enable row level security;

create policy "member leftover added events" on public.leftover_added_events
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
