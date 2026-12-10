-- Pantry achievement tracking (future only).

create table public.pantry_rescue_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item_name text,
  created_at timestamptz not null default now()
);

create index pantry_rescue_events_household_created_idx
  on public.pantry_rescue_events (household_id, created_at desc);

alter table public.pantry_rescue_events enable row level security;

create policy "member pantry rescue events" on public.pantry_rescue_events
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

create table public.pantry_week_checks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  week_start date not null,
  expired_count integer not null default 0,
  checked_at timestamptz not null default now(),
  unique (household_id, week_start)
);

create index pantry_week_checks_household_week_idx
  on public.pantry_week_checks (household_id, week_start desc);

alter table public.pantry_week_checks enable row level security;

create policy "member pantry week checks" on public.pantry_week_checks
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
