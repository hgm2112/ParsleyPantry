-- Optional package reference info for inventory batches.
-- quantity + unit remain the math fields used for recipes, totals, and deductions.

alter table public.inventory
  add column if not exists package_quantity numeric,
  add column if not exists package_unit text;

alter table public.inventory
  drop constraint if exists inventory_package_quantity_check;
alter table public.inventory
  add constraint inventory_package_quantity_check
    check (package_quantity is null or (package_quantity >= 0 and package_quantity <= 9999));

alter table public.inventory
  drop constraint if exists inventory_package_unit_check;
alter table public.inventory
  add constraint inventory_package_unit_check
    check (package_unit is null or char_length(package_unit) <= 32);
