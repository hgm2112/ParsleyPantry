"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronRight,
  Flame,
  Leaf,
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

function GoalRow({
  label,
  current,
  next,
  remaining,
  progress,
  note,
}: {
  label: string;
  current: number;
  next: number | null;
  remaining: number;
  progress: number;
  note: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{label}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
        </div>
        <div className="shrink-0 text-right">
          {next !== null ? (
            <>
              <p className="text-sm font-extrabold tabular-nums text-primary">{remaining} to go</p>
              <p className="text-[11px] text-muted-foreground tabular-nums">{current}/{next}</p>
            </>
          ) : (
            <p className="text-sm font-extrabold text-primary">Complete</p>
          )}
        </div>
      </div>
      {next !== null ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-primary/15">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      ) : null}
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
      perfectWeeks,
      cleanPantryWeeks,
      rescueCount,
      avgPerWeek,
      recipeNames,
      snapshot,
    };
  }, [meals, recipes, items, holds, ingredientLines, planChanges, rescueEvents, weekChecks, period, today]);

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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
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

      <Section title="Achievements" hint="Your next goal in each path. Rescue/Clean Pantry Week tracking starts now (future only).">
        <div className="rounded-xl border bg-card p-4 shadow-sm space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Your rank:</span>
              {(() => {
                const rank = stats.allTimeCount >= 100 ? "Pantry Master" : stats.allTimeCount >= 10 ? "Home Cook" : "Sprout";
                const nextRank = stats.allTimeCount >= 100 ? null : stats.allTimeCount >= 10 ? { name: "Pantry Master", at: 100 } : { name: "Home Cook", at: 10 };
                return (
                  <>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{rank}</span>
                    {nextRank ? (
                      <span className="text-xs text-muted-foreground">
                        {stats.allTimeCount} / {nextRank.at} meals toward {nextRank.name} ({Math.max(0, nextRank.at - stats.allTimeCount)} to go)
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Top rank reached ({stats.allTimeCount} meals cooked)</span>
                    )}
                  </>
                );
              })()}
            </div>
            {stats.allTimeCount < 100 ? (
              <div className="h-1.5 overflow-hidden rounded-full bg-primary/15">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, Math.round((stats.allTimeCount / (stats.allTimeCount >= 10 ? 100 : 10)) * 100))}%` }}
                />
              </div>
            ) : null}
            <p className="text-[11px] text-muted-foreground">Sprout (0–10) · Home Cook (10–100) · Pantry Master (100+)</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <GoalRow label="Meals cooked" current={stats.allTimeCount} next={nextGoal(stats.allTimeCount,[1,10,25,50,100,250,500]).next} remaining={nextGoal(stats.allTimeCount,[1,10,25,50,100,250,500]).remaining} progress={nextGoal(stats.allTimeCount,[1,10,25,50,100,250,500]).progress} note="Milestones: 1, 10, 25, 50, 100, 250, 500" />
            <GoalRow label="Cooking streak" current={stats.streak} next={nextGoal(stats.streak,[3,7,14,30,60,90,180,365]).next} remaining={nextGoal(stats.streak,[3,7,14,30,60,90,180,365]).remaining} progress={nextGoal(stats.streak,[3,7,14,30,60,90,180,365]).progress} note={stats.streak === 1 ? "1 day in a row — keep it going." : `${stats.streak} days in a row. Goals: 3,7,14,30,60,90,180,365`} />
            <GoalRow label="Recipe variety" current={stats.allTimeUniqueRecipes} next={nextGoal(stats.allTimeUniqueRecipes,[1,5,10,25,50,100]).next} remaining={nextGoal(stats.allTimeUniqueRecipes,[1,5,10,25,50,100]).remaining} progress={nextGoal(stats.allTimeUniqueRecipes,[1,5,10,25,50,100]).progress} note="Different recipes cooked. Goals: 1,5,10,25,50,100" />
            <GoalRow label="Planning reliability" current={stats.allTimePlanning.weeksWithPlans} next={nextGoal(stats.allTimePlanning.weeksWithPlans,[4,8,12,26,52]).next} remaining={nextGoal(stats.allTimePlanning.weeksWithPlans,[4,8,12,26,52]).remaining} progress={nextGoal(stats.allTimePlanning.weeksWithPlans,[4,8,12,26,52]).progress} note={`${stats.perfectWeeks} perfect week${stats.perfectWeeks===1?"":"s"} so far · Goals: 4,8,12,26,52 weeks`} />
            <GoalRow label="Perfect weeks" current={stats.perfectWeeks} next={nextGoal(stats.perfectWeeks,[1,10]).next} remaining={nextGoal(stats.perfectWeeks,[1,10]).remaining} progress={nextGoal(stats.perfectWeeks,[1,10]).progress} note="A week where every past home-cooking plan was marked made. Goals: 1, 10" />
            <GoalRow label="Rescues" current={stats.rescueCount} next={nextGoal(stats.rescueCount,[1,10,25,50,100]).next} remaining={nextGoal(stats.rescueCount,[1,10,25,50,100]).remaining} progress={nextGoal(stats.rescueCount,[1,10,25,50,100]).progress} note="Future only: counted when you use/finish an expiring-soon item before it expires." />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-sm font-semibold">Pantry stewardship</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {stats.snapshot.expiredCount > 0
                  ? `Clear ${stats.snapshot.expiredCount} expired item${stats.snapshot.expiredCount === 1 ? "" : "s"} to earn a Fresh Start.`
                  : "Fresh Start unlocked — no expired items right now."}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Clean Pantry Weeks recorded: <span className="font-semibold text-foreground">{stats.cleanPantryWeeks}</span> (weeks checked with 0 expired items, tracked from now on).
              </p>
            </div>
            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-sm font-semibold">How tracking works</p>
              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                <li>• Plan changes / rescues / clean-pantry weeks start tracking from now (no backfill).</li>
                <li>• A “rescue” is counted when you use/consume an item that was expiring soon (within 3 days) before it expired.</li>
                <li>• A “Clean Pantry Week” is counted when a week is checked and has 0 expired items.</li>
              </ul>
            </div>
          </div>
        </div>
      </Section>
    </div>
  );
}

function daySpan(start: string, end: string): number {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const ms = Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd);
  return Math.max(0, Math.round(ms / 86_400_000));
}
