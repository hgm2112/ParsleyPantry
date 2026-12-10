-- Update the canonical new-user category list to the 19 generic store categories.
-- Personal/location-specific categories (e.g. "Right side", "Amazon", "Kroger")
-- must never be part of the default signup set.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household uuid;
  v_name text;
  v_email text;
begin
  v_email := new.email;
  v_name := coalesce(
    new.raw_user_meta_data ->> 'display_name',
    split_part(coalesce(new.email, 'You'), '@', 1)
  );

  insert into public.households (name, is_auto, created_by)
  values ('Parsley Pantry', true, new.id)
  returning id into v_household;

  insert into public.household_members (household_id, user_id, role)
  values (v_household, new.id, 'owner');

  insert into public.profiles (id, email, display_name, current_household_id)
  values (new.id, v_email, v_name, v_household);

  insert into public.household_settings (household_id)
  values (v_household);

  insert into public.categories (household_id, name, sort_order)
  values
    (v_household, 'Produce', 1),
    (v_household, 'Bakery', 2),
    (v_household, 'Deli & Prepared', 3),
    (v_household, 'Meat & Seafood', 4),
    (v_household, 'Dairy & Eggs', 5),
    (v_household, 'Frozen', 6),
    (v_household, 'Pantry', 7),
    (v_household, 'Canned', 8),
    (v_household, 'Breakfast & Cereal', 9),
    (v_household, 'Baking & Spices', 10),
    (v_household, 'Snacks & Candy', 11),
    (v_household, 'Beverages', 12),
    (v_household, 'Condiments & Sauces', 13),
    (v_household, 'Health & Personal Care', 14),
    (v_household, 'Paper & Disposables', 15),
    (v_household, 'Cleaning', 16),
    (v_household, 'Pet', 17),
    (v_household, 'Household', 18),
    (v_household, 'Other', 19);

  return new;
end;
$$;
