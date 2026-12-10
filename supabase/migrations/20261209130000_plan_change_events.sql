-- Track meal-plan edits (future only). Used for Stats "Plan changes" count.
-- No backfill: rows are created only when a plan day is changed after this migration.

create table public.plan_change_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  week_start date not null,
  day_index integer not null check (day_index >= 0 and day_index <= 6),
  created_at timestamptz not null default now()
);

create index plan_change_events_household_created_idx
  on public.plan_change_events (household_id, created_at desc);

alter table public.plan_change_events enable row level security;

create policy "member plan change events" on public.plan_change_events
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
