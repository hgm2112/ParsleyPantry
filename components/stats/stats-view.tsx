"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChefHat,
  ChevronRight,
  Flame,
  Leaf,
  Lock,
  Refrigerator,
  RotateCcw,
  ShoppingBasket,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToday } from "@/lib/use-now";
import type { MealPlanDayRow } from "@/lib/types";
import {
  PERIODS,
  cookedBuckets,
  cookedDates,
  cookedOccurrences,
  cookingStreak,
  favoriteMeals,
  firstCookedByRecipe,
  isStatsPeriod,
  localDateOfTimestamp,
  milestoneState,
  monthStart,
  mostActiveWeekday,
  newRecipesTried,
  nextGoal,
  noCookDates,
  otherMealOccurrences,
  pantrySnapshot,
  periodLabel,
  periodRange,
  planningStats,
  scheduledDate,
  type StatBucket,
  type StatsPeriod,
} from "@/lib/stats";

type Props = {
  meals: MealPlanDayRow[];
  recipes: { id: string; name: string; recipe_type: string }[];
  inventory: {
    item_id: string;
    quantity: number;
    unit: string | null;
    expiration_date: string | null;
  }[];
  items: { id: string; name: string; canonical_item_id: string | null }[];
  holds: {
    item_id: string;
    quantity: number;
    unit: string | null;
    week_start: string;
    day_index: number;
  }[];
  ingredientLines: {
    recipe_id: string;
    name: string;
    quantity_text: string;
    item_id: string | null;
  }[];
  planChanges: { created_at: string }[];
  rescueEvents: { created_at: string }[];
  weekChecks: { week_start: string; expired_count: number }[];
  leftoverEvents: { created_at: string }[];
};

function fmtDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function Section({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold tracking-tight">{title}</h2>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  className,
  valueClassName,
  spark,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  className?: string;
  valueClassName?: string;
  spark?: number[];
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-xl border bg-card p-4 shadow-sm", className)}>
      {icon ? (
        <div className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
      ) : null}
      <p className="pr-8 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={cn("mt-2 text-3xl font-extrabold leading-none tabular-nums tracking-tight", valueClassName)}>
        {value}
      </p>
      {sub ? <p className="mt-2 text-[11px] text-muted-foreground">{sub}</p> : null}
      {spark && spark.length > 1 ? <Sparkline values={spark} className="mt-3 h-6 w-full text-primary" /> : null}
    </div>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl border bg-muted/20 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-extrabold leading-tight tabular-nums">{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const range = Math.max(1, max - min);
  const w = 120;
  const h = 24;
  const pad = 3;
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * w;
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const last = values[values.length - 1] ?? 0;
  const lastX = w;
  const lastY = h - pad - ((last - min) / range) * (h - pad * 2);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lastX} cy={lastY} r="2.4" fill="currentColor" />
    </svg>
  );
}

function BarChart({ buckets, period }: { buckets: StatBucket[]; period: StatsPeriod }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const avg = buckets.length > 0 ? total / buckets.length : 0;
  const w = 480;
  const h = 250;
  const left = 52;
  const right = 18;
  const top = 20;
  const bottom = 42;
  const innerW = w - left - right;
  const innerH = h - top - bottom;
  const yMax = Math.max(5, Math.ceil(max * 1.15));
  const yTicks = 4;
  const tickVals = Array.from({ length: yTicks + 1 }, (_, i) => Math.round((yMax / yTicks) * i));
  const yFor = (v: number) => top + innerH - (v / yMax) * innerH;
  const slot = innerW / Math.max(1, buckets.length);
  const barW = Math.min(64, slot * 0.52);
  const monthly = period === "all" || period === "year";
  // mark last bucket as partial when it's monthly and total context suggests current month
  const lastIsPartial = monthly && buckets.length > 0;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Meals cooked per {monthly ? "month" : "week"}</p>
        <p className="text-xs text-muted-foreground">
          {monthly ? "By month" : "By week"} · {periodLabel(period).toLowerCase()}
        </p>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full" role="img" aria-label={`Meals cooked chart, total ${total}`}>
        {tickVals.map((tv) => (
          <g key={tv}>
            <line
              x1={left}
              y1={yFor(tv)}
              x2={w - right}
              y2={yFor(tv)}
              stroke="currentColor"
              className="text-border"
              strokeWidth="1"
            />
            <text x={left - 8} y={yFor(tv) + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground">
              {tv}
            </text>
          </g>
        ))}
        {avg > 0 ? (
          <g>
            <line
              x1={left}
              y1={yFor(avg)}
              x2={w - right}
              y2={yFor(avg)}
              stroke="currentColor"
              className="text-amber-500"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.85"
            />
            <text x={w - right} y={yFor(avg) - 5} textAnchor="end" fontSize="10" className="fill-amber-500">
              avg {avg.toFixed(1)}
            </text>
          </g>
        ) : null}
        {buckets.map((b, i) => {
          const x = left + i * slot + (slot - barW) / 2;
          const y = yFor(b.count);
          const bh = Math.max(0, top + innerH - y);
          const partial = lastIsPartial && i === buckets.length - 1;
          return (
            <g key={`${b.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={bh}
                rx="5"
                className={partial ? "fill-primary/45" : "fill-primary/80"}
              />
              {b.count > 0 ? (
                <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize="12" fontWeight="700" className="fill-foreground">
                  {b.count}
                </text>
              ) : null}
              <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="10" className="fill-muted-foreground">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {lastIsPartial && (period === "all" || period === "year") ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          The latest month may still be in progress, so it can look lower.
        </p>
      ) : null}
    </div>
  );
}

function Donut({
  value,
  total,
  label,
  sub,
}: {
  value: number;
  total: number;
  label: string;
  sub?: string;
}) {
  const r = 48;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? value / total : 0;
  const dash = pct * c;
  return (
    <div className="flex items-center gap-5">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 120 120" className="h-28 w-28 -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="currentColor" className="text-muted/60" strokeWidth="14" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="currentColor"
            className="text-primary"
            strokeWidth="14"
            strokeDasharray={`${dash} ${c}`}
            strokeLinecap="round"
          />
          {total - value > 0 ? (
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke="currentColor"
              className="text-destructive/70"
              strokeWidth="14"
              strokeDasharray={`${Math.max(0, c - dash)} ${c}`}
              strokeDashoffset={-dash}
              strokeLinecap="round"
            />
          ) : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold tabular-nums">{Math.round(pct * 100)}%</span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
      </div>
    </div>
  );
}

function CoverageGauge({ covered, total }: { covered: number; total: number }) {
  const r = 68;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? covered / total : 0;
  const dash = pct * c;
  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Planned demand covered</p>
      <svg viewBox="0 0 170 170" className="my-2 h-44 w-44">
        <circle cx="85" cy="85" r={r} fill="none" stroke="currentColor" className="text-muted/60" strokeWidth="14" />
        <circle
          cx="85"
          cy="85"
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-primary"
          strokeWidth="14"
          strokeDasharray={`${dash} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 85 85)"
        />
        <text x="85" y="82" textAnchor="middle" className="fill-foreground text-[34px] font-extrabold">
          {Math.round(pct * 100)}%
        </text>
        <text x="85" y="104" textAnchor="middle" className="fill-muted-foreground text-[11px]">
          {covered} of {total} lines on hand
        </text>
      </svg>
      <p className="text-xs text-muted-foreground">Upcoming ingredient lines covered by current pantry stock</p>
    </div>
  );
}

export function StatsView({
  meals,
  recipes,
  inventory,
  items,
  holds,
  ingredientLines,
  planChanges,
  rescueEvents,
  weekChecks,
  leftoverEvents,
}: Props) {
  const today = useToday();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showAllFavorites, setShowAllFavorites] = useState(false);

  const periodParam = searchParams.get("period");
  const period: StatsPeriod =
    periodParam && isStatsPeriod(periodParam)
      ? (periodParam as StatsPeriod)
      : "all";

  const stats = useMemo(() => {
    const range = periodRange(period, today);
    const monthRange = { start: monthStart(today), end: today };

    const recipeByType = new Map(recipes.map((recipe) => [recipe.id, recipe.recipe_type]));
    const occurrences = cookedOccurrences(meals, range, recipeByType);
    const monthOccurrences = cookedOccurrences(meals, monthRange, recipeByType);
    const allTime = cookedOccurrences(meals, { start: null, end: today }, recipeByType);
    const allDates = cookedDates(meals, recipeByType);
    const noCook = noCookDates(meals, range, recipeByType);
    const favorites = favoriteMeals(occurrences);
    const uniqueRecipes = new Set(occurrences.map((occ) => occ.recipeId).filter(Boolean)).size;
    const allTimeUniqueRecipes = new Set(allTime.map((occ) => occ.recipeId).filter(Boolean)).size;
    const buckets = cookedBuckets(occurrences, range, period);
    const activeDay = mostActiveWeekday(occurrences);
    const firstCooked = firstCookedByRecipe(meals, recipeByType);
    const newTried = newRecipesTried(firstCooked, range);
    const milestones = milestoneState(allTime.length);
    const planning = planningStats(meals, range, today, recipeByType);
    const allTimePlanning = planningStats(meals, { start: null, end: today }, today, recipeByType);
    const otherMeals = otherMealOccurrences(meals, range);
    const planChangeCount = planChanges.filter((row) => {
      const iso = localDateOfTimestamp(row.created_at);
      if (range.start !== null && iso < range.start) return false;
      return iso <= range.end;
    }).length;
    const leftoversAdded = leftoverEvents.filter((row) => {
      const iso = localDateOfTimestamp(row.created_at);
      if (range.start !== null && iso < range.start) return false;
      return iso <= range.end;
    }).length;

    // Perfect weeks (all-time): a week with >=1 past home-cooking plan and no missed past home-cooking plans.
    const byWeek = new Map<string, { completedPast: number; unresolvedPast: number }>();
    for (const row of meals) {
      if (!row.recipe_id && row.kind === null && !row.custom_meal_id && !row.custom_meal_name && !row.note) continue;
      const iso = scheduledDate(row);
      if (iso >= today) continue;
      const isNoCook = row.kind === "no_cook" || row.kind === "eating_out" || row.kind === "meal_kit" || row.custom_meal_classification === "no_cook" || (row.recipe_id !== null && recipeByType.get(row.recipe_id) === "no_cook");
      // home-cooking intent only
      if (isNoCook) continue;
      // must have been a planned home-cooking row
      if (row.recipe_id === null && row.kind === null && row.custom_meal_id === null && !row.note) continue;
      const entry = byWeek.get(row.week_start) ?? { completedPast: 0, unresolvedPast: 0 };
      if (row.made_at) entry.completedPast += 1;
      else entry.unresolvedPast += 1;
      byWeek.set(row.week_start, entry);
    }
    const perfectWeeks = Array.from(byWeek.values()).filter((w) => w.completedPast > 0 && w.unresolvedPast === 0).length;
    const cleanPantryWeeks = weekChecks.filter((w) => w.expired_count === 0).length;
    const rescueCount = rescueEvents.length;

    const periodDays =
      range.start === null
        ? Math.max(1, allTime.length > 0 ? daySpan(allTime[0].cookedOn, today) : 7)
        : daySpan(range.start, today) + 1;
    const weeksInPeriod = Math.max(1, periodDays / 7);
    const avgPerWeek = occurrences.length / weeksInPeriod;

    const recipeNames = new Map(recipes.map((recipe) => [recipe.id, recipe.name]));
    const lastNewTriedId =
      newTried.length === 0
        ? null
        : newTried.reduce<string | null>((latest, id) => {
            const date = firstCooked.get(id);
            if (!date) return latest;
            if (!latest) return id;
            const latestDate = firstCooked.get(latest);
            return latestDate && date > latestDate ? id : latest;
          }, null);
    const lastNewTriedName = lastNewTriedId ? (recipeNames.get(lastNewTriedId) ?? "Recipe") : null;
    const itemNameById = new Map(items.map((item) => [item.id, item.name]));

    const upcomingRows = meals.filter(
      (meal) =>
        meal.recipe_id !== null &&
        meal.made_at === null &&
        meal.kind === null &&
        scheduledDate(meal) >= today,
    );
    const upcomingDayKeys = new Set(upcomingRows.map((meal) => `${meal.week_start}:${meal.day_index}`));
    const upcomingRecipeIds = new Set(upcomingRows.map((meal) => meal.recipe_id as string));
    const upcomingLines = ingredientLines
      .filter((line) => upcomingRecipeIds.has(line.recipe_id))
      .map((line) => ({
        name: line.name,
        quantityText: line.quantity_text,
        itemId: line.item_id,
      }));
    const snapshot = pantrySnapshot({
      inventory: inventory.map((row) => ({
        ...row,
        item_name: itemNameById.get(row.item_id) ?? "Item",
      })),
      holds,
      upcomingDayKeys,
      upcomingLines,
      items,
      today,
    });

    return {
      range,
      occurrences,
      monthCount: monthOccurrences.length,
      allTimeCount: allTime.length,
      streak: cookingStreak(allDates, today),
      noCookCount: noCook.size,
      favorites,
      uniqueRecipes,
      allTimeUniqueRecipes,
      buckets,
      activeDay,
      newTried,
      lastNewTriedName,
      milestones,
      planning,
      allTimePlanning,
      otherMeals,
      planChangeCount,
      leftoversAdded,
      perfectWeeks,
      cleanPantryWeeks,
      rescueCount,
      avgPerWeek,
      recipeNames,
      snapshot,
    };
  }, [meals, recipes, items, holds, ingredientLines, planChanges, rescueEvents, weekChecks, leftoverEvents, period, today]);

  function setPeriod(value: StatsPeriod) {
    router.replace(`/stats?period=${value}`, { scroll: false });
  }

  const favoriteLimit = showAllFavorites ? stats.favorites.length : 5;
  const coveragePct =
    stats.snapshot.coverage && stats.snapshot.coverage.total > 0
      ? Math.round((stats.snapshot.coverage.covered / stats.snapshot.coverage.total) * 100)
      : null;

  const mealsGoal = nextGoal(stats.allTimeCount, [1, 10, 25, 50, 100, 250, 500]);
  const streakGoal = nextGoal(stats.streak, [3, 7, 14, 30, 60, 90, 180, 365]);
  const varietyGoal = nextGoal(stats.allTimeUniqueRecipes, [1, 5, 10, 25, 50, 100]);
  const planningGoal = nextGoal(stats.allTimePlanning.weeksWithPlans, [4, 8, 12, 26, 52]);

  const sparkBuckets = stats.buckets.map((b) => b.count);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Stats</h1>
          <p className="text-xs text-muted-foreground">
            Showing {periodLabel(period).toLowerCase()} · cooked meals use each confirmation date
          </p>
        </div>
        <div role="radiogroup" aria-label="Period" className="inline-flex overflow-hidden rounded-lg border bg-card p-1 shadow-sm">
          {PERIODS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={period === value}
              onClick={() => setPeriod(value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                period === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Section title="Overview" hint="Your cooking at a glance">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <StatCard
            label="Meals cooked"
            value={stats.occurrences.length}
            sub={periodLabel(period)}
            icon={<Flame className="h-4 w-4" />}
            spark={sparkBuckets.length > 1 ? sparkBuckets : undefined}
          />
          <StatCard
            label="Meals this month"
            value={stats.monthCount}
            sub="Current calendar month"
            icon={<Sparkles className="h-4 w-4" />}
          />
          <StatCard
            label="Unique recipes"
            value={stats.uniqueRecipes}
            sub={periodLabel(period)}
            icon={<Leaf className="h-4 w-4" />}
          />
          <StatCard
            label="Cooking streak"
            value={stats.streak}
            sub={stats.streak === 1 ? "day in a row" : "days in a row"}
            icon={<Trophy className="h-4 w-4" />}
          />
          <StatCard
            label="No cooking days"
            value={stats.noCookCount}
            sub={`${periodLabel(period)} · planned non-cook days`}
            className="border-dashed bg-muted/20"
          />
          <StatCard
            label="Leftovers added"
            value={stats.leftoversAdded}
            sub={`${periodLabel(period)} · times you added a leftover`}
            icon={<Refrigerator className="h-4 w-4" />}
          />
        </div>
      </Section>

      <Section title="Cooking habits" hint={`Avg ${stats.avgPerWeek.toFixed(1)} meals / week ${periodLabel(period).toLowerCase()}`}>
        {stats.occurrences.length === 0 ? (
          <EmptyHint>No cooked meals in this period yet — mark a planned meal as made and it will show up here.</EmptyHint>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <BarChart buckets={stats.buckets} period={period} />
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <MiniStat label="Avg per week" value={stats.avgPerWeek.toFixed(1)} sub={periodLabel(period)} />
                <MiniStat
                  label="Most active day"
                  value={stats.activeDay ? <>{stats.activeDay.label} <span className="text-primary text-sm">· {stats.activeDay.count}</span></> : "—"}
                  sub={stats.activeDay ? `${stats.activeDay.count} cooked on ${stats.activeDay.label}s` : "No data yet"}
                />
                <MiniStat label="Different recipes" value={stats.uniqueRecipes} sub="Cooked this period" />
                <MiniStat
                  label="New recipes tried"
                  value={stats.newTried.length}
                  sub={stats.lastNewTriedName ? `Latest: ${stats.lastNewTriedName}` : "First cooks in this period"}
                />
              </div>

              <div className="rounded-xl border border-primary/25 bg-primary/5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
                      <Flame className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {stats.milestones.next !== null ? `Next milestone: ${stats.milestones.next} meals` : "All milestones reached"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {stats.milestones.next !== null
                          ? `${stats.milestones.next - stats.allTimeCount} more to go`
                          : `${stats.allTimeCount} meals cooked all-time`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-extrabold tabular-nums text-primary">
                      {stats.allTimeCount}
                      {stats.milestones.next !== null ? <span className="text-sm text-muted-foreground">/{stats.milestones.next}</span> : null}
                    </p>
                    {stats.milestones.next !== null ? (
                      <p className="text-[11px] text-muted-foreground">{Math.round(stats.milestones.progress * 100)}% there</p>
                    ) : null}
                  </div>
                </div>
                {stats.milestones.next !== null ? (
                  <>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(stats.milestones.progress * 100)}%` }} />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
                      <span>0</span>
                      <span>{Math.round(stats.milestones.next / 2)}</span>
                      <span>{stats.milestones.next} meals</span>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </Section>

      <Section
        title="Your favorite meals"
        hint={stats.favorites.length > 0 ? "The meals you cook most often" : undefined}
        action={
          stats.favorites.length > 5 ? (
            <Button variant="ghost" size="sm" className="text-xs" onClick={() => setShowAllFavorites((p) => !p)}>
              {showAllFavorites ? "Show top 5" : `Show all ${stats.favorites.length}`}
              <ChevronRight className={cn("h-3.5 w-3.5", showAllFavorites && "rotate-90")} />
            </Button>
          ) : null
        }
      >
        {stats.favorites.length === 0 ? (
          <EmptyHint>Cook a meal and mark it made — favorites will build up here.</EmptyHint>
        ) : (
          <div className="rounded-xl border bg-card shadow-sm">
            <ul className="divide-y">
              {stats.favorites.slice(0, favoriteLimit).map((fav, index) => {
                const maxCount = stats.favorites[0]?.count ?? 1;
                return (
                  <li key={fav.recipeId} className="grid grid-cols-[24px_1fr_auto] items-center gap-3 px-4 py-3">
                    <span className="text-center text-sm font-bold tabular-nums text-muted-foreground">{index + 1}</span>
                    <div className="min-w-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <Link href={`/recipes/${fav.recipeId}`} className="truncate text-sm font-semibold hover:underline">
                          {stats.recipeNames.get(fav.recipeId) ?? "Recipe"}
                        </Link>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">last cooked {fmtDate(fav.lastCooked)}</p>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(6, (fav.count / maxCount) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold tabular-nums text-primary">{fav.count}×</p>
                      <p className="text-[10px] text-muted-foreground">cooked</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Meal planning" hint="How reliable your plans are">
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-xl border bg-card p-4 shadow-sm space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MiniStat label="Meals planned" value={stats.planning.planned} sub={periodLabel(period)} />
              <MiniStat label="Completed" value={stats.planning.cooked} sub="Planned meals marked made" />
              <MiniStat label="No cooking" value={stats.planning.noCook} sub="Planned non-cook entries" />
              <MiniStat label="Eating out" value={stats.planning.eatingOut} sub="Planned eating-out meals" />
              <MiniStat label="Weeks with plans" value={stats.planning.weeksWithPlans} sub={periodLabel(period)} />
              <MiniStat label="Plan changes" value={stats.planChangeCount} sub="Future only · edits/swaps tracked from now on" />
            </div>
            {stats.planning.completionRate !== null ? (
              <div className="space-y-3">
                <Donut
                  value={stats.planning.completedPast}
                  total={stats.planning.completedPast + stats.planning.unresolvedPast}
                  label={`${Math.round(stats.planning.completionRate * 100)}% follow-through`}
                  sub={`${stats.planning.completedPast} of ${stats.planning.completedPast + stats.planning.unresolvedPast} past home-cooking plans completed`}
                />
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" />Completed {stats.planning.completedPast}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-destructive/70" />Missed {stats.planning.unresolvedPast}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Eating out ({stats.planning.eatingOut}) and meal kits ({stats.planning.mealKit}) aren&apos;t counted as misses.
                </p>
              </div>
            ) : (
              <EmptyHint>Not enough past home-cooking plans yet for a completion rate.</EmptyHint>
            )}
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-sm font-semibold">Planned vs. cooked</p>
            <p className="mt-0.5 text-xs text-muted-foreground">How often planned meals actually got made</p>
            {stats.planning.mostPlanned.length === 0 ? (
              <div className="mt-4"><EmptyHint>Plan a few meals to see your most-planned recipes.</EmptyHint></div>
            ) : (
              <ul className="mt-3 divide-y">
                {stats.planning.mostPlanned.slice(0, 5).map((entry, index) => (
                  <li key={entry.recipeId} className="grid grid-cols-[24px_1fr_auto] items-center gap-3 py-2.5">
                    <span className="text-center text-sm font-bold tabular-nums text-muted-foreground">{index + 1}</span>
                    <Link href={`/recipes/${entry.recipeId}`} className="min-w-0 truncate text-sm font-semibold hover:underline">
                      {stats.recipeNames.get(entry.recipeId) ?? "Recipe"}
                    </Link>
                    <span className="rounded-md bg-primary/10 px-2 py-1 text-[11px] font-bold tabular-nums text-primary">
                      {entry.cooked} / {entry.planned}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground">Format: cooked / planned</p>
          </div>
        </div>
      </Section>

      <Section title="Other meals" hint="Eaten out, takeout & leftovers">
        {stats.otherMeals.total === 0 ? (
          <EmptyHint>Mark an Other Meal as made to see what you actually ate here.</EmptyHint>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatCard label="Meals eaten" value={stats.otherMeals.total} sub={periodLabel(period)} />
              <StatCard label="Cooking" value={stats.otherMeals.cooking} sub="Cooking-classified meals" />
              <StatCard label="No cooking" value={stats.otherMeals.noCook} sub="Cooking-free meals" className="border-dashed bg-muted/20" />
            </div>
            <div className="rounded-xl border bg-card shadow-sm">
              <ul className="divide-y">
                {stats.otherMeals.byName.slice(0, 5).map((entry, index) => {
                  const max = stats.otherMeals.byName[0]?.count ?? 1;
                  return (
                    <li key={entry.name} className="grid grid-cols-[24px_1fr_auto] items-center gap-3 px-4 py-3">
                      <span className="text-center text-sm font-bold tabular-nums text-muted-foreground">{index + 1}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{entry.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">last {fmtDate(entry.lastEaten)}</p>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.max(6, (entry.count / max) * 100)}%` }} />
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-extrabold tabular-nums text-sky-600 dark:text-sky-400">{entry.count}×</p>
                        <p className="text-[10px] text-muted-foreground">eaten</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </Section>

      <Section title="Pantry insights" hint="Stock health & what needs attention">
        <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            {stats.snapshot.coverage ? (
              <CoverageGauge covered={stats.snapshot.coverage.covered} total={stats.snapshot.coverage.total} />
            ) : (
              <div className="flex flex-col items-center py-6 text-center">
                <ShoppingBasket className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm font-semibold">No upcoming planned recipes</p>
                <p className="mt-1 text-xs text-muted-foreground">Plan meals to see how well your pantry covers them.</p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Expiring soon</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700 dark:text-amber-300">{stats.snapshot.expiringSoonCount}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Within 3 days</p>
              </div>
              <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-destructive">Expired</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-destructive">{stats.snapshot.expiredCount}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Past expiration date</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
                <h3 className="text-sm font-semibold">Expired — {stats.snapshot.expiredCount} item{stats.snapshot.expiredCount === 1 ? "" : "s"}</h3>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Past their expiration date · remove or replace</p>
              {stats.snapshot.expiredNames.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {stats.snapshot.expiredNames.map((name) => (
                    <span key={name} className="rounded-md border border-destructive/25 bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">
                      {name}
                    </span>
                  ))}
                  {stats.snapshot.expiredCount > stats.snapshot.expiredNames.length ? (
                    <span className="rounded-md border border-destructive/15 bg-destructive/5 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      +{stats.snapshot.expiredCount - stats.snapshot.expiredNames.length} more
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">No expired items. Nice.</p>
              )}
            </div>

            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <h3 className="text-sm font-semibold">Expiring soon — {stats.snapshot.expiringSoonCount} item{stats.snapshot.expiringSoonCount === 1 ? "" : "s"}</h3>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Use within 3 days</p>
              {stats.snapshot.expiringSoonNames.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {stats.snapshot.expiringSoonNames.map((name) => (
                    <span key={name} className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                      {name}
                    </span>
                  ))}
                  {stats.snapshot.expiringSoonCount > stats.snapshot.expiringSoonNames.length ? (
                    <span className="rounded-md border border-amber-500/15 bg-amber-500/5 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                      +{stats.snapshot.expiringSoonCount - stats.snapshot.expiringSoonNames.length} more
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">Nothing expiring in the next 3 days.</p>
              )}
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              <RotateCcw className="mr-1 inline h-3 w-3 align-[-2px]" />
              Coverage uses your pantry&apos;s canonical ingredient pools, with stock reserved for other planned days set aside. Ingredient consumption isn&apos;t tracked yet, so usage stats aren&apos;t shown.
            </p>
          </div>
        </div>
      </Section>

      <Section
        title="Achievements"
        hint="Your rank and your next goal in each path. Rescue and Clean Pantry Week tracking starts counting from now (no backfill)."
      >
        <div className="space-y-5">
          <RankJourney meals={stats.allTimeCount} />

          <div>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 className="text-base font-semibold">Your paths</h3>
              <p className="text-xs text-muted-foreground">The next glowing dot is the goal to chase now.</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <LadderTrack
                label="Meals cooked"
                sub="Total meals marked made"
                accent="green"
                current={stats.allTimeCount}
                goals={[1, 10, 25, 50, 100, 250, 500]}
                icon="meals"
              />
              <LadderTrack
                label="Cooking streak"
                sub={stats.streak === 1 ? "1 day in a row — keep it going" : `${stats.streak} days in a row`}
                accent="orange"
                current={stats.streak}
                goals={[3, 7, 14, 30, 60, 90, 180, 365]}
                icon="streak"
              />
              <LadderTrack
                label="Recipe variety"
                sub="Different recipes cooked"
                accent="purple"
                current={stats.allTimeUniqueRecipes}
                goals={[1, 5, 10, 25, 50, 100]}
                icon="variety"
              />
              <LadderTrack
                label="Planning reliability"
                sub={`${stats.perfectWeeks} perfect week${stats.perfectWeeks === 1 ? "" : "s"} so far`}
                accent="blue"
                current={stats.allTimePlanning.weeksWithPlans}
                goals={[4, 8, 12, 26, 52]}
                icon="planning"
                valueLabel="weeks"
              />
              <LadderTrack
                label="Perfect weeks"
                sub="Every past home-cooking plan was marked made"
                accent="teal"
                current={stats.perfectWeeks}
                goals={[1, 10]}
                icon="perfect"
                valueLabel={stats.perfectWeeks === 1 ? "week" : "weeks"}
              />
              <LadderTrack
                label="Rescues"
                sub="Expiring-soon ingredients used before they went bad"
                accent="gold"
                current={stats.rescueCount}
                goals={[1, 10, 25, 50, 100]}
                icon="rescue"
                note="Future only · starts counting from now"
              />
            </div>
          </div>

          <div className="rounded-xl border border-lime-500/30 bg-lime-500/5 p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-500/15 text-lime-600 dark:text-lime-400">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V7l-8-4-8 4v5c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-5"/></svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {stats.snapshot.expiredCount > 0
                    ? `Clear ${stats.snapshot.expiredCount} expired item${stats.snapshot.expiredCount === 1 ? "" : "s"} to earn a Fresh Start`
                    : "Fresh Start unlocked — no expired items right now"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  A Clean Pantry Week is recorded when a week is checked and has 0 expired items. Tracking starts now (no backfill).
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-extrabold tabular-nums text-lime-600 dark:text-lime-400">{stats.cleanPantryWeeks}</p>
                <p className="text-[11px] text-muted-foreground">Clean Pantry Weeks</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-muted/20 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <p><span className="font-semibold text-foreground">How tracking works:</span> Rescues, Clean Pantry Weeks, and Perfect Weeks start counting from now (no backfill). Your past cooking already counts toward meals, variety, streak, and planning milestones.</p>
            <p className="mt-1"><span className="font-medium text-foreground">Rescue</span> = you used/finished an item that was expiring soon (within 3 days) before it expired. <span className="font-medium text-foreground">Clean Pantry Week</span> = a week checked with 0 expired items. <span className="font-medium text-foreground">Perfect Week</span> = every past home-cooking plan that week was marked made.</p>
          </div>
        </div>
      </Section>
    </div>
  );
}

type Accent = "green" | "orange" | "purple" | "blue" | "teal" | "gold";

const ACCENT: Record<Accent, { text: string; bg: string; bgSoft: string; border: string; fill: string; ring: string; track: string }> = {
  green:  { text: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500", bgSoft: "bg-emerald-500/12", border: "border-emerald-500/30", fill: "bg-emerald-500", ring: "ring-emerald-500/25", track: "bg-emerald-500/15" },
  orange: { text: "text-orange-600 dark:text-orange-400",   bg: "bg-orange-500",  bgSoft: "bg-orange-500/12",  border: "border-orange-500/30",  fill: "bg-orange-500",  ring: "ring-orange-500/25",  track: "bg-orange-500/15" },
  purple: { text: "text-purple-600 dark:text-purple-400",   bg: "bg-purple-500",  bgSoft: "bg-purple-500/12",  border: "border-purple-500/30",  fill: "bg-purple-500",  ring: "ring-purple-500/25",  track: "bg-purple-500/15" },
  blue:   { text: "text-sky-600 dark:text-sky-400",         bg: "bg-sky-500",     bgSoft: "bg-sky-500/12",     border: "border-sky-500/30",     fill: "bg-sky-500",     ring: "ring-sky-500/25",     track: "bg-sky-500/15" },
  teal:   { text: "text-teal-600 dark:text-teal-400",       bg: "bg-teal-500",    bgSoft: "bg-teal-500/12",    border: "border-teal-500/30",    fill: "bg-teal-500",    ring: "ring-teal-500/25",    track: "bg-teal-500/15" },
  gold:   { text: "text-amber-600 dark:text-amber-400",     bg: "bg-amber-500",   bgSoft: "bg-amber-500/12",   border: "border-amber-500/30",   fill: "bg-amber-500",   ring: "ring-amber-500/25",   track: "bg-amber-500/15" },
};

const RANKS = [
  { name: "Sprout",      min: 0,   max: 9,   range: "0 – 10 meals",   color: "text-emerald-600 dark:text-emerald-300",  bg: "bg-emerald-500/10", border: "border-emerald-500/30", req: "First meal · First planned week · 5 unique recipes" },
  { name: "Prep Cook",   min: 10,  max: 24,  range: "10 – 25 meals",  color: "text-teal-600 dark:text-teal-300",        bg: "bg-teal-500/10",    border: "border-teal-500/30",    req: "10 meals · 3-day streak · 10 recipes · 4 planned weeks" },
  { name: "Home Chef",   min: 25,  max: 99,  range: "25 – 100 meals", color: "text-green-600 dark:text-green-400",      bg: "bg-green-500/10",   border: "border-green-500/35",   req: "50 · 100 meals · 30-day streak · 25 recipes · 1st Clean Pantry Week" },
  { name: "Sous Chef",   min: 100, max: 249, range: "100 – 250 meals",color: "text-orange-600 dark:text-orange-400",    bg: "bg-orange-500/10",  border: "border-orange-500/30",  req: "60-day streak · 50 recipes · 26 planned weeks · 25 rescues" },
  { name: "Master Chef", min: 250, max: Infinity, range: "250+ meals",color: "text-amber-600 dark:text-amber-400",      bg: "bg-amber-500/10",   border: "border-amber-500/30",   req: "250 · 500 meals · 90-day streak · 52-week planner · 100 rescues" },
] as const;

function rankIndex(meals: number): number {
  if (meals >= 250) return 4;
  if (meals >= 100) return 3;
  if (meals >= 25) return 2;
  if (meals >= 10) return 1;
  return 0;
}

function RankBadge({ index, state }: { index: number; state: "past" | "now" | "future" }) {
  const dim = state === "future";
  const stroke = dim ? "currentColor" : "currentColor";
  const cls = dim ? "opacity-60" : "";
  // simple distinct shapes per rank
  if (index === 0) {
    return (
      <svg viewBox="0 0 64 64" className={cn("h-14 w-14", cls)} aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="currentColor" fillOpacity={dim ? 0.06 : 0.14} stroke={stroke} strokeWidth="1.8" strokeDasharray={dim ? "3 2" : undefined} />
        <path d="M32 28v18M32 38c-4 0-7-3-7-7M32 34c4 0 7-3 7-7" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="32" cy="46" r="2.5" fill="currentColor" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 64 64" className={cn("h-14 w-14", cls)} aria-hidden="true">
        <rect x="9" y="9" width="46" height="46" rx="12" fill="currentColor" fillOpacity={dim ? 0.06 : 0.14} stroke={stroke} strokeWidth="1.8" strokeDasharray={dim ? "3 2" : undefined} />
        <g transform="translate(0.9,14.2) scale(0.050)" fill="currentColor" stroke="none">
          <path d="M767.107,45.563l-2.192,212.614c-0.068,6.625-3.216,12.842-8.514,16.82l-44.531,33.43 c-4.946,3.712-7.804,9.579-7.678,15.762l7.514,334.254c0.338,15.138-11.847,27.565-26.951,27.565c-0.095,0-0.189-0.001-0.284-0.002 c-15.235-0.157-27.314-12.896-26.661-28.119l14.404-334.028c0.253-6.179-2.483-12.103-7.352-15.917l-43.832-34.34 c-5.216-4.087-8.233-10.367-8.165-16.993l2.192-212.613c0.057-5.547,4.57-10.003,10.104-10.003c0.295,0,0.593,0.013,0.894,0.039 c5.117,0.44,8.974,4.894,9.226,10.022l6.495,185.255c0.43,8.759,7.609,15.666,16.379,15.757h0.001 c0.059,0.001,0.116,0.001,0.175,0.001c8.879,0,16.195-7.011,16.553-15.904l6.095-184.783c0.217-5.428,4.682-9.707,10.102-9.707 c0.377,0,0.759,0.021,1.144,0.063c5.12,0.563,8.877,5.131,8.977,10.282l2.274,184.486c0.177,9.016,7.532,16.246,16.57,16.246 c0.616,0,1.242-0.034,1.872-0.103c8.055-0.882,14.13-7.791,14.693-15.874l10.308-185.019c0.369-5.301,4.778-9.403,10.08-9.403 c0.035,0,0.071,0,0.106,0.001l0,0C762.686,35.409,767.164,39.981,767.107,45.563z" />
          <path d="M570.716,652.632l-1.935-121.593l0,0l-0.619-38.952l0,0l-4.298-270.199l0,0l-1.459-91.652l-1.096-68.912l0,0l-0.288-18.104 c-0.038-2.409-2.015-3.991-4.075-3.991c-0.987,0-1.994,0.363-2.816,1.175l-35.604,35.159c-9.202,9.086-14.963,21.089-16.296,33.952 l-26.906,259.702c-0.551,5.321,2.648,10.316,7.712,12.041l36.96,12.592c6.298,2.146,10.403,8.214,10.054,14.857l-6.963,132.147l0,0 l-6.181,117.311c-0.029,0.913-0.009,1.814,0.052,2.706c0.003,0.054,0.004,0.108,0.007,0.161c0.062,0.834,0.168,1.656,0.303,2.468 c0.02,0.114,0.034,0.23,0.055,0.345c0.135,0.745,0.307,1.478,0.503,2.2c0.048,0.18,0.092,0.36,0.145,0.539 c0.19,0.65,0.41,1.287,0.647,1.916c0.092,0.245,0.182,0.489,0.28,0.731c0.228,0.553,0.478,1.095,0.739,1.63 c0.148,0.303,0.298,0.603,0.457,0.898c0.249,0.462,0.513,0.914,0.787,1.359c0.213,0.346,0.431,0.687,0.657,1.021 c0.261,0.383,0.531,0.76,0.812,1.129c4.914,6.504,12.694,10.738,21.506,10.738c15.236,0,27.446-12.615,26.949-27.843 L570.716,652.632L570.716,652.632z" />
        </g>
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 64 64" className={cn("h-14 w-14", cls)} aria-hidden="true">
        <path d="M32 6l22 12v28L32 58 10 46V18z" fill="currentColor" fillOpacity={dim ? 0.06 : 0.14} stroke={stroke} strokeWidth="1.8" strokeDasharray={dim ? "3 2" : undefined} />
        <path d="M22 30h20v8a6 6 0 01-6 6h-8a6 6 0 01-6-6z" fill="none" stroke={stroke} strokeWidth="2" />
        <path d="M20 30h24M26 26v4M38 26v4" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        <path d="M32 18c-2 2-2 4 0 5 2-1 2-3 0-5z" fill="currentColor" />
      </svg>
    );
  }
  if (index === 3) {
    return (
      <svg viewBox="0 0 64 64" className={cn("h-14 w-14", cls)} aria-hidden="true">
        <path d="M22 8h20l14 14v20l-14 14H22L8 42V22z" fill="currentColor" fillOpacity={dim ? 0.06 : 0.14} stroke={stroke} strokeWidth="1.8" strokeDasharray={dim ? "3 2" : undefined} />
        <path d="M22 22l20 20M42 22 22 42" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="22" cy="22" r="3" fill="none" stroke={stroke} strokeWidth="1.8" />
        <circle cx="42" cy="22" r="3" fill="none" stroke={stroke} strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <div className={cn("relative h-14 w-14", cls)} aria-hidden="true">
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <path
          d="M32 2l8.9 14.6L57 20.6 45.5 33.7 47.8 51 32 43.8 16.2 51 18.5 33.7 7 20.6l16.1-4z"
          fill="currentColor"
          fillOpacity={dim ? 0.06 : 0.14}
          stroke={stroke}
          strokeWidth="1.8"
          strokeDasharray={dim ? "3 2" : undefined}
          strokeLinejoin="round"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pb-1">
        <ChefHat className="h-[18px] w-[18px]" />
      </div>
    </div>
  );
}

function RankJourney({ meals }: { meals: number }) {
  const current = rankIndex(meals);
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold">Your rank journey</h3>
        <p className="hidden text-xs text-muted-foreground sm:block">Sprout → Prep Cook → Home Chef → Sous Chef → Master Chef</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-0">
        {RANKS.map((rank, i) => {
          const state: "past" | "now" | "future" = i < current ? "past" : i === current ? "now" : "future";
          return (
            <div key={rank.name} className="contents">
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center rounded-xl border p-3 text-center",
                  state === "past" && "bg-card opacity-75",
                  state === "now" && "bg-primary/5 ring-1 ring-primary/25 border-primary/35 shadow-sm",
                  state === "future" && "bg-card/60 opacity-60 border-dashed",
                )}
              >
                <div className={cn(rank.color)}>
                  <RankBadge index={i} state={state} />
                </div>
                <p className={cn("mt-1 text-sm font-bold", rank.color)}>{rank.name}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{rank.range}</p>
                <div className={cn(
                  "mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  state === "past" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                  state === "now" && "bg-primary/12 text-primary",
                  state === "future" && "bg-muted text-muted-foreground",
                )}>
                  {state === "past" ? <><Check className="h-3 w-3" /> Earned</> : state === "now" ? <><span className="h-1.5 w-1.5 rounded-full bg-primary" /> You are here</> : <><Lock className="h-3 w-3" /> Locked</>}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{rank.req}</p>
              </div>
              {i < RANKS.length - 1 ? (
                <div className="flex items-center justify-center sm:w-5 sm:shrink-0" aria-hidden="true">
                  <div className={cn("sm:hidden h-4 w-0.5 rounded-full", i < current ? "bg-primary/50" : "bg-border")} />
                  <div className={cn("hidden sm:block h-0.5 w-full rounded-full", i < current ? "bg-primary/50" : "bg-border")} />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TrackIcon({ icon, className }: { icon: string; className?: string }) {
  const common = { className: cn("h-[18px] w-[18px]", className), viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (icon === "meals") return <svg {...common}><path d="M6 13.87A4 4 0 0 1 7.41 6.6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6.6 4 4 0 0 1 18 13.87V21H6Z"/><line x1="6" x2="18" y1="17" y2="17"/></svg>;
  if (icon === "streak") return <Flame className={cn("h-[18px] w-[18px]", className)} />;
  if (icon === "variety") return <svg {...common}><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>;
  if (icon === "planning") return <svg {...common}><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>;
  if (icon === "perfect") return <svg {...common}><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>;
  return <Sparkles className={cn("h-[18px] w-[18px]", className)} />;
}

function LadderTrack({
  label,
  sub,
  accent,
  current,
  goals,
  icon,
  note,
  valueLabel,
}: {
  label: string;
  sub: string;
  accent: Accent;
  current: number;
  goals: number[];
  icon: string;
  note?: string;
  valueLabel?: string;
}) {
  const a = ACCENT[accent];
  const next = goals.find((g) => current < g) ?? null;
  const nextIndex = next === null ? -1 : goals.indexOf(next);
  const remaining = next === null ? 0 : next - current;
  const doneCount = goals.filter((g) => current >= g).length;
  // progress along the ladder line: from 0 to 1 across segments
  const progress = next === null ? 1 : doneCount / Math.max(1, goals.length - 1);

  return (
    <div className={cn("rounded-xl border bg-card p-4 shadow-sm border-l-[3px]", a.border)}>
      <div className="flex items-start gap-3">
        <div className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", a.bgSoft, a.text)}>
          <TrackIcon icon={icon} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{label}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>
        </div>
        <div className="shrink-0 text-right">
          {next !== null ? (
            <>
              <p className={cn("text-xl font-extrabold tabular-nums leading-none", a.text)}>{current}<span className="text-sm font-semibold text-muted-foreground">/{next}</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground"><span className={cn("font-semibold", a.text)}>{remaining}</span> to go</p>
            </>
          ) : (
            <>
              <p className={cn("text-xl font-extrabold tabular-nums leading-none", a.text)}>{current}</p>
              <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Complete</p>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 px-1">
        <div className="relative">
          <div className="absolute left-[7px] right-[7px] top-[7px] h-0.5 rounded-full bg-muted" />
          <div className={cn("absolute left-[7px] top-[7px] h-0.5 rounded-full", a.fill)} style={{ width: `calc((100% - 14px) * ${progress})`, opacity: 0.55 }} />
          <div className="relative flex justify-between">
            {goals.map((goal, i) => {
              const done = current >= goal;
              const isCurrent = i === nextIndex;
              return (
                <div key={goal} className="flex flex-col items-center gap-1.5" style={{ width: `${100 / goals.length}%` }}>
                  <div
                    className={cn(
                      "relative z-10 flex h-[14px] w-[14px] items-center justify-center rounded-full border-2",
                      done && cn(a.fill, "border-transparent"),
                      isCurrent && cn("border-current bg-background ring-4", a.text, a.ring),
                      !done && !isCurrent && "border-muted-foreground/25 bg-background",
                    )}
                  >
                    {done ? <Check className="h-2.5 w-2.5 text-white dark:text-black" strokeWidth={3} /> : null}
                    {isCurrent ? <span className={cn("h-1.5 w-1.5 rounded-full", a.fill)} /> : null}
                  </div>
                  <span className={cn(
                    "text-[10px] font-semibold tabular-nums",
                    done && "text-muted-foreground",
                    isCurrent && a.text,
                    !done && !isCurrent && "text-muted-foreground/50",
                  )}>
                    {goal}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {note ? <p className="mt-2 text-[10px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function daySpan(start: string, end: string): number {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const ms = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.max(0, Math.round(ms / 86_400_000));
}
