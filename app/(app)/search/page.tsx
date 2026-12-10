import { Suspense } from "react";
import Link from "next/link";
import {
  BookOpen,
  Package,
  Search as SearchIcon,
  ShoppingCart,
} from "lucide-react";
import { requireDal } from "@/lib/auth";
import { SearchForm } from "@/app/(app)/nav";
import { Skeleton } from "@/components/ui/skeleton";
import { CanonicalInfo } from "@/components/canonical-info";
import { AddToListButton } from "@/components/search/add-to-list-button";
import { SearchGroceryControls } from "@/components/search/search-grocery-controls";
import { groupByItem } from "@/lib/batches";
import { buildCanonicalNameMap } from "@/lib/canonical";
import { cn } from "@/lib/utils";
import type { CategoryRow, InventoryEntry, ItemRow, RecipeRow } from "@/lib/types";

export const metadata = { title: "Search" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function SearchSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-9 w-full max-w-lg md:hidden" />
      <Skeleton className="h-6 w-40" />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-20 rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  count,
}: {
  icon: typeof BookOpen;
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-2 pt-2">
      <Icon className="h-5 w-5 text-primary" />
      <h2 className="text-lg font-extrabold">{title}</h2>
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
        {count}
      </span>
    </div>
  );
}

function EmptySearch({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
      <SearchIcon className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm font-semibold">
        {query ? `Nothing matches “${query}”` : "Type to search"}
      </p>
      <p className="max-w-md text-xs text-muted-foreground">
        Search covers pantry items, grocery list entries, and recipes. You can
        search by name, tag, or barcode.
      </p>
    </div>
  );
}

async function SearchContent({ query }: { query: string }) {
  const { supabase, householdId } = await requireDal();
  // Commas/parens break PostgREST .or() filters; drop them from the needle.
  const clean = query.replace(/[,()]/g, " ").trim();
  const needle = `%${clean.replace(/[%_\\]/g, (match) => `\\${match}`)}%`;
  const isBarcode = /^\d{6,14}$/.test(query);

  const [recipesResult, inventoryResult, itemsResult, groceryResult, namesResult] =
    await Promise.all([
      supabase
        .from("recipes")
        .select("*")
        .eq("household_id", householdId)
        .or(`name.ilike.${needle},description.ilike.${needle}`)
        .limit(24),
      supabase
        .from("inventory")
        .select("*, item:items!inner(*)")
        .eq("household_id", householdId)
        .ilike("items.name", needle)
        .limit(24),
      supabase
        .from("items")
        .select("*")
        .eq("household_id", householdId)
        .or(
          isBarcode
            ? `name.ilike.${needle},barcode.eq.${query}`
            : `name.ilike.${needle}`,
        )
        .limit(24),
      supabase
        .from("grocery_items")
        .select("id, name, quantity, unit, checked, category_id")
        .eq("household_id", householdId)
        .ilike("name", needle)
        .limit(24),
      supabase
        .from("items")
        .select("id, name, canonical_item_id")
        .eq("household_id", householdId),
    ]);

  const recipes = (recipesResult.data ?? []) as RecipeRow[];
  const inventory = (inventoryResult.data ?? []) as InventoryEntry[];
  const items = (itemsResult.data ?? []) as ItemRow[];
  const grocery = (groceryResult.data ?? []) as {
    id: string;
    name: string;
    quantity: number;
    unit: string | null;
    checked: boolean;
  }[];
  const categoriesResult = await supabase
    .from("categories")
    .select("*")
    .eq("household_id", householdId)
    .order("sort_order", { ascending: true });
  const categories = (categoriesResult.data ?? []) as CategoryRow[];

  // One card per item — batches (locations/dates) are shown as totals.
  const inventoryGroups = groupByItem(inventory);
  const inventoryItemIds = new Set(inventoryGroups.map((group) => group.item.id));
  const catalogOnly = items.filter((item) => !inventoryItemIds.has(item.id));
  const canonicalNames = buildCanonicalNameMap(
    (namesResult.data ?? []) as {
      id: string;
      name: string;
      canonical_item_id: string | null;
    }[],
  );

  const total =
    recipes.length + inventoryGroups.length + catalogOnly.length + grocery.length;

  if (total === 0) {
    return <EmptySearch query={query} />;
  }

  const categoryName = (id: string | null) =>
    id ? (categories.find((category) => category.id === id)?.name ?? null) : null;

  return (
    <div className="space-y-2">
      {inventoryGroups.length > 0 ? (
        <section>
          <SectionHeader
            icon={Package}
            title="In your pantry"
            count={inventoryGroups.length}
          />
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {inventoryGroups.map((group) => {
              const canonical = canonicalNames[group.item.id];
              return (
                <li
                  key={group.item.id}
                  className="relative rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/inventory/${group.item.id}`}
                      className="block min-w-0 truncate text-sm font-semibold after:absolute after:inset-0 after:content-['']"
                    >
                      {group.item.name}
                    </Link>
                    {canonical ? (
                      <span className="relative z-10">
                        <CanonicalInfo name={canonical} />
                      </span>
                    ) : null}
                    <AddToListButton
                      className="ml-auto"
                      itemId={group.item.canonical_item_id ?? group.item.id}
                      name={group.item.name}
                      unit={group.batches[0]?.unit ?? group.item.unit}
                      categoryId={group.item.category_id}
                    />
                  </div>
                  <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground">
                    <span className="font-bold">{group.totalQuantity}</span>
                    {group.batches[0]?.unit ?? group.item.unit ? (
                      <span>{group.batches[0]?.unit ?? group.item.unit}</span>
                    ) : null}
                    <span>· {group.locations.join(", ")}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {grocery.length > 0 ? (
        <section>
          <SectionHeader
            icon={ShoppingCart}
            title="On your shopping list"
            count={grocery.length}
          />
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {grocery.map((row) => (
              <li
                key={row.id}
                className="flex items-center gap-2 rounded-xl border bg-card p-3 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href="/grocery"
                    className={cn(
                      "block truncate text-sm font-semibold hover:underline",
                      row.checked && "text-muted-foreground line-through",
                    )}
                  >
                    {row.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    On your shopping list
                  </span>
                </div>
                <SearchGroceryControls
                  id={row.id}
                  name={row.name}
                  quantity={row.quantity}
                  unit={row.unit}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {recipes.length > 0 ? (
        <section>
          <SectionHeader icon={BookOpen} title="Recipes" count={recipes.length} />
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <Link
                  href={`/recipes/${recipe.id}`}
                  className="block rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/50"
                >
                  <span className="block truncate text-sm font-semibold">
                    {recipe.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {recipe.tags.join(" · ") || "Recipe"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {catalogOnly.length > 0 ? (
        <section>
          <SectionHeader
            icon={Package}
            title="Items (not in pantry)"
            count={catalogOnly.length}
          />
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {catalogOnly.map((item) => {
              const canonical = canonicalNames[item.id];
              return (
                <li
                  key={item.id}
                  className="relative rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-1.5">
<Link
                        href={`/inventory/add?item=${item.id}&returnTo=/search?q=${encodeURIComponent(query)}`}
                        className="block min-w-0 truncate text-sm font-semibold after:absolute after:inset-0 after:content-['']"
                        aria-label={`Add ${item.name} to inventory`}
                      >
                        {item.name}
                      </Link>
                    {canonical ? (
                      <span className="relative z-10">
                        <CanonicalInfo name={canonical} />
                      </span>
                    ) : null}
                    <AddToListButton
                      className="ml-auto"
                      itemId={item.canonical_item_id ?? item.id}
                      name={item.name}
                      unit={item.unit}
                      categoryId={item.category_id}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.barcode
                      ? `Barcode ${item.barcode} · ${
                          categoryName(item.category_id) ?? "No category"
                        }`
                      : (categoryName(item.category_id) ?? "No category")}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

async function SearchWrapper({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const raw = typeof params.q === "string" ? params.q.trim() : "";
  const query = raw.slice(0, 80);

  return (
    <div className="space-y-3">
      {/* Mobile: the nav only has a search icon, so this page owns the input.
          Desktop has the persistent nav SearchForm — hide the duplicate. */}
      <div className="relative max-w-lg md:hidden">
        <SearchForm className="w-full" autoFocus />
      </div>

      {query ? (
        <Suspense fallback={<SearchSkeleton />} key={query}>
          <SearchContent query={query} />
        </Suspense>
      ) : (
        <EmptySearch query="" />
      )}
    </div>
  );
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchWrapper searchParams={searchParams} />
    </Suspense>
  );
}
