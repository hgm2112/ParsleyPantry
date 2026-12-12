-- Allow inventory expiration dates to be entered as month+year only.
-- When expiration_month_only is true, expiration_date stores the last day of
-- that month. Day-specific behavior is unchanged when false.
alter table public.inventory
  add column expiration_month_only boolean not null default false;

-- Batch identity now distinguishes month-only vs day-specific expirations.
drop index if exists public.inventory_batch_key;

create unique index inventory_batch_key on public.inventory (
  household_id,
  item_id,
  location,
  coalesce(expiration_date, date '0001-01-01'),
  coalesce(frozen_at, date '0001-01-01'),
  coalesce(freezer_duration_months, -1),
  purchased_frozen,
  expiration_month_only
);
