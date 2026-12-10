import { Suspense } from "react";
import { requireDal } from "@/lib/auth";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PlanView,
  type PlannedDay,
  type WeekPlan,
} from "@/components/plan/plan-view";
import { addDays, dayLabel, isIsoDate, mondayOf } from "@/lib/plan";
import {
  buildRecipeCoverage,
  buildWeekSummary,
  emptyWeekSummary,
  type RecipeCoverage,
  type WeekSummary,
} from "@/lib/meal-summary";
import {
  buildPlanIngredientTotals,
  type PlanIngredientSource,
} from "@/lib/plan-ingredients";
import type { CustomMealRow, MealPlanDayRow, RecipeRow } from "@/lib/types";

export const metadata = { title: "Meal plan" };

export function PlanSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-5 w-40" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 16 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

async function PlanContent({ weekStart }: { weekStart: string }) {
  const { supabase, householdId } = await requireDal();
  const week2Start = addDays(weekStart, 7);

  const [mealsResult, recipesResult, inventoryResult, itemsResult, groceryResult, customMealsResult, customUsageResult] = await Promise.all([
    supabase
      .from("meal_plan_days")
      .select("*")
      .eq("household_id", householdId)
      .in("week_start", [weekStart, week2Start]),
    supabase
      .from("recipes")
      .select("id, name, time, tags, recipe_ingredients(id)")
      .eq("household_id", householdId)
      .order("name", { ascending: true }),
    supabase
      .from("inventory")
      .select("item_id, quantity, unit")
      .eq("household_id", householdId),
    supabase
      .from("items")
      .select("id, name, canonical_item_id")
      .eq("household_id", householdId),
    supabase
      .from("grocery_items")
      .select("item_id, name")
      .eq("household_id", householdId)
      .eq("checked", false),
    supabase
      .from("custom_meals")
      .select("id, name, icon, classification, created_at, updated_at")
      .eq("household_id", householdId)
      .order("name", { ascending: true }),
    supabase
      .from("meal_plan_days")
      .select("custom_meal_id")
      .eq("household_id", householdId),
  ]);

  const meals = (mealsResult.data ?? []) as MealPlanDayRow[];
  const rawCustomMeals = (customMealsResult.data ?? []) as CustomMealRow[];
  const usageCounts = new Map<string, number>();
  for (const row of (customUsageResult.data ?? []) as { custom_meal_id: string | null }[]) {
    if (!row.custom_meal_id) continue;
    usageCounts.set(row.custom_meal_id, (usageCounts.get(row.custom_meal_id) ?? 0) + 1);
  }
  const customMeals = [...rawCustomMeals].sort((a, b) =>
    (usageCounts.get(b.id) ?? 0) - (usageCounts.get(a.id) ?? 0) ||
    a.name.localeCompare(b.name),
  );

  const buildDays = (start: string): PlannedDay[] => {
    const byDay = new Map<number, MealPlanDayRow>(
      meals
        .filter((meal) => meal.week_start === start)
        .map((meal) => [meal.day_index, meal]),
    );
    return Array.from({ length: 7 }, (_, index) => ({
      index,
      entry: byDay.get(index) ?? null,
    }));
  };
  const week1Days = buildDays(weekStart);
  const week2Days = buildDays(week2Start);

  const recipes = (
    (recipesResult.data ?? []) as (Pick<
      RecipeRow,
      "id" | "name" | "time" | "tags"
    > & { recipe_ingredients: { id: string }[] })[]
  ).map(({ recipe_ingredients, ...recipe }) => ({
    ...recipe,
    hasIngredients: recipe_ingredients.length > 0,
  }));

  // Ingredient coverage per week: planned, un-made recipes only (matches shop).
  const weekDayLists = [week1Days, week2Days];
  const recipeIdsByWeek = weekDayLists.map(
    (days) =>
      new Set(
        days
          .map((day) =>
            day.entry?.recipe_id && !day.entry.made_at
              ? day.entry.recipe_id
              : null,
          )
          .filter((id): id is string => id !== null),
      ),
  );
  const allRecipeIds = Array.from(
    new Set(recipeIdsByWeek.flatMap((set) => Array.from(set))),
  );

  // Every recipe scheduled in the 14 days (cooked or not) drives the
  // two-week ingredient summary.
  const plannedRecipeIds = Array.from(
    new Set(
      weekDayLists
        .flatMap((days) => days.map((day) => day.entry?.recipe_id ?? null))
        .filter((id): id is string => id !== null),
    ),
  );

  type PlanIngredientRow = {
    recipe_id: string;
    name: string;
    quantity_text: string;
    item_id: string | null;
    optional: boolean;
    on_shopping_list: boolean;
  };
  let ingredientRows: PlanIngredientRow[] = [];
  if (plannedRecipeIds.length > 0) {
    // One wide fetch serves the weekly tiles, per-recipe coverage, and the
    // summary — optional / off-list rows are filtered in memory.
    const ingredientsResult = await supabase
      .from("recipe_ingredients")
      .select(
        "recipe_id, name, quantity_text, item_id, optional, on_shopping_list",
      )
      .eq("household_id", householdId)
      .in("recipe_id", plannedRecipeIds);
    ingredientRows = (ingredientsResult.data ?? []) as PlanIngredientRow[];
  }

  const inventory = (inventoryResult.data ?? []) as {
    item_id: string;
    quantity: number;
    unit: string | null;
  }[];
  const items = (itemsResult.data ?? []) as {
    id: string;
    name: string;
    canonical_item_id: string | null;
  }[];
  const groceryItems = (groceryResult.data ?? []) as {
    item_id: string | null;
    name: string;
  }[];

  // Weekly tiles keep their existing "shopping list ingredients only" scope.
  const shoppingRows = ingredientRows.filter((row) => row.on_shopping_list);

  const summaries: Record<string, WeekSummary> = {
    [weekStart]: emptyWeekSummary(),
    [week2Start]: emptyWeekSummary(),
  };
  let coverageById: Record<string, RecipeCoverage> = {};
  if (allRecipeIds.length > 0) {
    for (let index = 0; index < 2; index += 1) {
      const start = index === 0 ? weekStart : week2Start;
      const ids = recipeIdsByWeek[index];
      const lines = shoppingRows
        .filter((row) => ids.has(row.recipe_id))
        .map((row) => ({
          name: row.name,
          quantityText: row.quantity_text,
          itemId: row.item_id,
        }));
      summaries[start] = buildWeekSummary(lines, inventory, items, groceryItems);
    }

    coverageById = Object.fromEntries(
      buildRecipeCoverage(
        shoppingRows.map((row) => ({
          recipeId: row.recipe_id,
          name: row.name,
          quantityText: row.quantity_text,
          itemId: row.item_id,
        })),
        inventory,
        items,
        groceryItems,
      ),
    );
  }

  // 2-week summary: every non-optional recipe line, split into original
  // (all planned days) and remaining (days not cooked). Pantry stock is the
  // current inventory only — cooking already deducted it.
  const recipeNameById = new Map(
    recipes.map((recipe) => [recipe.id, recipe.name]),
  );
  const rowsByRecipe = new Map<string, PlanIngredientRow[]>();
  for (const row of ingredientRows) {
    const list = rowsByRecipe.get(row.recipe_id) ?? [];
    list.push(row);
    rowsByRecipe.set(row.recipe_id, list);
  }
  const ingredientUses: PlanIngredientSource[] = [];
  weekDayLists.forEach((days, weekIndex) => {
    const start = weekIndex === 0 ? weekStart : week2Start;
    for (const day of days) {
      const recipeId = day.entry?.recipe_id;
      if (!recipeId) continue;
      const rows = rowsByRecipe.get(recipeId) ?? [];
      if (rows.length === 0) continue;
      const label = dayLabel(day.index, start);
      const date = addDays(start, day.index);
      const dateLabel = `${label.weekday} ${label.month} ${label.dayOfMonth}`;
      for (const row of rows) {
        ingredientUses.push({
          recipeId,
          recipeName: recipeNameById.get(recipeId) ?? "Recipe",
          date,
          dateLabel,
          made: Boolean(day.entry?.made_at),
          name: row.name,
          quantityText: row.quantity_text,
          itemId: row.item_id,
          optional: row.optional,
        });
      }
    }
  });
  const ingredientTotals = buildPlanIngredientTotals(
    ingredientUses,
    inventory,
    items,
  );

  const weeks: WeekPlan[] = [
    { start: weekStart, days: week1Days, summary: summaries[weekStart] },
    { start: week2Start, days: week2Days, summary: summaries[week2Start] },
  ];

  return (
    <PlanView
      weekStart={weekStart}
      weeks={weeks}
      recipes={recipes}
      coverageById={coverageById}
      customMeals={customMeals}
      ingredientTotals={ingredientTotals}
    />
  );
}

export default function PlanPage({
  searchParams,
}: PageProps<"/plan">) {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <PlanWrapper searchParams={searchParams} />
    </Suspense>
  );
}

async function PlanWrapper({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = typeof params.week === "string" ? params.week : "";
  if (!isIsoDate(raw)) {
    // No ?week= yet: the client redirects with its local Monday so the
    // server never reads wall-clock time during prerender.
    return (
      <PlanView weekStart={null} weeks={[]} recipes={[]} coverageById={{}} ingredientTotals={[]} />
    );
  }
  const weekStart = mondayOf(new Date(`${raw}T00:00:00Z`));
  return <PlanContent weekStart={weekStart} />;
}
