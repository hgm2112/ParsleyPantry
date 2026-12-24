alter table public.items
  add column if not exists merged_into_item_id uuid references public.items (id) on delete set null,
  add column if not exists merged_at timestamptz;

create index if not exists items_merged_into_idx on public.items (merged_into_item_id);
