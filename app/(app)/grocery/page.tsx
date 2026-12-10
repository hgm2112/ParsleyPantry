import { Suspense } from "react";
import { requireDal } from "@/lib/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { GroceryView, type CatalogEntry } from "@/components/grocery/grocery-view";
import type {
  CategoryRow,
  GroceryItemRow,
  HouseholdSettingsRow,
  InventoryEntry,
  RecipeRow,
  StoreAisleRow,
  StoreRow,
} from "@/lib/types";

export const metadata = { title: "Shopping list" };

type RecipeWithIngredients = RecipeRow & {
  recipe_ingredients: {
    id: string;
    item_id: string | null;
    name: string;
    quantity_text: string;
    optional: boolean;
    on_shopping_list: boolean;
  }[];
};

export function GrocerySkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

async function GroceryContent() {
  const { supabase, householdId } = await requireDal();

  const [
    groceryResult,
    storesResult,
    aislesResult,
    assignmentsResult,
    rememberedResult,
    categoriesResult,
    settingsResult,
    inventoryResult,
    recipesResult,
    catalogResult,
    itemStoresResult,
    householdCatalogResult,
  ] = await Promise.all([
    supabase
      .from("grocery_items")
      .select(
        "*, item:items(id, name, category_id, unit, barcode, default_location)",
      )
      .eq("household_id", householdId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("stores")
      .select("*")
      .eq("household_id", householdId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("store_aisles")
      .select("*")
      .eq("household_id", householdId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("grocery_item_aisles")
      .select("grocery_item_id, store_id, aisle_id")
      .eq("household_id", householdId),
    supabase
      .from("item_store_aisles")
      .select("item_id, store_id, aisle_id")
      .eq("household_id", householdId),
    supabase
      .from("categories")
      .select("*")
      .eq("household_id", householdId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("household_settings")
      .select("*")
      .eq("household_id", householdId)
      .maybeSingle(),
    supabase
      .from("inventory")
      .select("*, item:items!inner(*)")
      .eq("household_id", householdId),
    supabase
      .from("recipes")
      .select(
        "id, household_id, name, description, prep_time, cook_time, time, yields, source, tags, recipe_ingredients(id, item_id, name, quantity_text, optional, on_shopping_list)",
      )
      .eq("household_id", householdId)
      .order("name", { ascending: true }),
    supabase
      .from("items")
      .select(
        "id, name, unit, category_id, barcode, canonical_item_id, grocery_add_count, grocery_last_added_at",
      )
      .eq("household_id", householdId)
      .order("name", { ascending: true }),
    supabase
      .from("grocery_item_stores")
      .select("grocery_item_id, store_id")
      .eq("household_id", householdId),
    // Barcode source for household supplies on the list. Kept separate from
    // `catalog` so these never leak into the food quick-add search.
    supabase
      .from("household_items")
      .select("id, name, barcode, canonical_household_item_id")
      .eq("household_id", householdId),
  ]);
  

  const items = (groceryResult.data ?? []) as unknown as (GroceryItemRow & {
    item: {
      id: string;
      name: string;
      category_id: string | null;
      unit: string | null;
      barcode: string | null;
      default_location: string;
    } | null;
  })[];
  const stores = (storesResult.data ?? []) as StoreRow[];
  const aisles = (aislesResult.data ?? []) as StoreAisleRow[];
  const assignments = (assignmentsResult.data ?? []) as {
    grocery_item_id: string;
    store_id: string;
    aisle_id: string;
  }[];
  const categories = (categoriesResult.data ?? []) as CategoryRow[];
  const rememberedAisles = (rememberedResult.data ?? []) as {
    item_id: string;
    store_id: string;
    aisle_id: string;
  }[];
  const catalog = (catalogResult.data ?? []) as CatalogEntry[];
  const itemStores = (itemStoresResult.data ?? []) as {
    grocery_item_id: string;
    store_id: string;
  }[];
  const householdCatalog = (householdCatalogResult.data ?? []) as {
    id: string;
    name: string;
    barcode: string | null;
    canonical_household_item_id: string | null;
  }[];
  const settings = (settingsResult.data ?? null) as HouseholdSettingsRow | null;
  const inventory = (inventoryResult.data ?? []) as unknown as InventoryEntry[];
  const recipes = (recipesResult.data ?? []) as unknown as RecipeWithIngredients[];

  return (
    <GroceryView
      initialItems={items}
      stores={stores}
      aisles={aisles}
      assignments={assignments}
      categories={categories}
      itemStores={itemStores}
      settings={
        settings ?? {
          household_id: householdId,
          selected_store_ids: [],
          selected_store_id: null,
          grocery_view_mode: "aisle",
          default_location: "pantry",
          dashboard_widget_order: [],
          home_snack_item_ids: [],
        }
      }
      inventory={inventory}
      recipes={recipes}
      rememberedAisles={rememberedAisles}
      catalog={catalog}
      householdCatalog={householdCatalog}
    />
  );
}

export default function GroceryPage() {
  return (
    <Suspense fallback={<GrocerySkeleton />}>
      <GroceryContent />
    </Suspense>
  );
}
