"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Minus,
  MoreHorizontal,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  AllFilterPill,
  FilterPill,
  ToggleFilterPill,
} from "@/components/filter-pill";
import { ScanSheet } from "@/components/scan-sheet";
import {
  adjustHouseholdQuantity,
  addHouseholdItemToGrocery,
  deleteHouseholdItem,
} from "@/app/(app)/household/actions";
import { cn } from "@/lib/utils";
import {
  HOUSEHOLD_CATEGORIES,
  HOUSEHOLD_STORAGE_LOCATIONS,
  isHouseholdItemLow,
} from "@/lib/types";
import type { HouseholdItemRow } from "@/lib/types";

const SORTS = [
  { value: "name-az", label: "Name — A to Z" },
  { value: "low-first", label: "Low stock first" },
  { value: "qty-low", label: "Quantity — lowest first" },
  { value: "qty-high", label: "Quantity — highest first" },
  { value: "recent", label: "Recently added" },
];

export function HouseholdView({
  rows,
  onGroceryIds,
}: {
  rows: HouseholdItemRow[];
  /** Canonical household item ids currently on the unchecked shopping list. */
  onGroceryIds: Record<string, true>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [storage, setStorage] = useState<string | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const [sortKey, setSortKey] = useState("name-az");
  const [scanOpen, setScanOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HouseholdItemRow | null>(null);
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const pendingRef = useRef<Record<string, number>>({});
  const flushingRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    setQtyById((current) => {
      let changed = false;
      const next = { ...current };
      for (const row of rows) {
        if ((pendingRef.current[row.id] ?? 0) === 0 && !flushingRef.current[row.id] && next[row.id] !== undefined) {
          delete next[row.id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [rows]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (category && row.category !== category) return false;
        if (storage && row.storage_location !== storage) return false;
        if (lowOnly && !isHouseholdItemLow(row)) return false;
        if (needle) {
          return (
            row.name.toLowerCase().includes(needle) ||
            (row.barcode ?? "").includes(needle)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "low-first") {
          const al = isHouseholdItemLow(a) ? 0 : 1;
          const bl = isHouseholdItemLow(b) ? 0 : 1;
          return al - bl || a.name.localeCompare(b.name);
        }
        if (sortKey === "qty-low") return a.quantity - b.quantity;
        if (sortKey === "qty-high") return b.quantity - a.quantity;
        if (sortKey === "recent") return b.created_at.localeCompare(a.created_at);
        return a.name.localeCompare(b.name);
      });
  }, [rows, query, category, storage, lowOnly, sortKey]);

  const counts = useMemo(() => {
    const byCategory: Record<string, number> = {};
    const byStorage: Record<string, number> = {};
    for (const row of rows) {
      byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
      byStorage[row.storage_location] =
        (byStorage[row.storage_location] ?? 0) + 1;
    }
    return { byCategory, byStorage };
  }, [rows]);

  const lowCount = rows.filter(isHouseholdItemLow).length;

  const locationOptions = HOUSEHOLD_STORAGE_LOCATIONS.map((location) => ({
    value: location,
    label: location,
    count: counts.byStorage[location] ?? 0,
  }));

  const typeOptions = HOUSEHOLD_CATEGORIES.map((category) => ({
    value: category,
    label: category,
    count: counts.byCategory[category] ?? 0,
  }));

  function displayQty(row: HouseholdItemRow): number {
    return qtyById[row.id] ?? row.quantity;
  }

  async function flushQty(id: string, name: string) {
    if (flushingRef.current[id]) return;
    flushingRef.current[id] = true;
    try {
      while ((pendingRef.current[id] ?? 0) !== 0) {
        const delta = pendingRef.current[id] ?? 0;
        pendingRef.current[id] = 0;
        const result = await adjustHouseholdQuantity(id, delta);
        if (!result.ok) {
          pendingRef.current[id] = 0;
          setQtyById((current) => {
            const next = { ...current };
            delete next[id];
            return next;
          });
          toast.error(result.error);
          router.refresh();
          return;
        }
        if (result.data.deleted) {
          setQtyById((current) => {
            const next = { ...current };
            delete next[id];
            return next;
          });
          toast.success(`${name} removed (out of stock)`);
          router.refresh();
          return;
        }
      }
      // Keep optimistic number until refreshed props arrive (avoids bounce).
      router.refresh();
    } finally {
      flushingRef.current[id] = false;
      if ((pendingRef.current[id] ?? 0) !== 0) void flushQty(id, name);
    }
  }

  function handleQty(row: HouseholdItemRow, delta: number) {
    const current = displayQty(row);
    const next = Math.max(0, current + delta);
    if (next === current) return;
    setQtyById((prev) => ({ ...prev, [row.id]: next }));
    pendingRef.current[row.id] = (pendingRef.current[row.id] ?? 0) + delta;
    void flushQty(row.id, row.name);
  }

  async function handleGrocery(row: HouseholdItemRow) {
    const result = await addHouseholdItemToGrocery(row.id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      result.data.created
        ? `${result.data.name} added to shopping list`
        : "Already on the grocery list",
    );
    router.refresh();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const result = await deleteHouseholdItem(deleteTarget.id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`${deleteTarget.name} removed`);
    setDeleteTarget(null);
    router.refresh();
  }

  function handleBarcode(code: string) {
    setScanOpen(false);
    router.push(`/household/add?barcode=${encodeURIComponent(code)}`);
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-30 -mx-3 border-b bg-background/95 px-3 pt-3 pb-2.5 backdrop-blur md:top-14 md:-mx-6 md:px-6">
        {/* Mobile header */}
        <div className="space-y-2 md:hidden">
          <div className="flex flex-col items-center gap-1.5">
            <div
              className="flex w-full max-w-xs overflow-hidden rounded-md border"
              aria-label="Inventory section"
            >
              <Link
                href="/inventory"
                className="flex-1 bg-background px-3 py-1.5 text-center text-sm font-semibold text-muted-foreground hover:bg-accent"
              >
                Pantry
              </Link>
              <span className="flex-1 bg-primary px-3 py-1.5 text-center text-sm font-semibold text-primary-foreground">
                Household
              </span>
            </div>
            <p className="text-center text-xs text-muted-foreground">
              {rows.length} {rows.length === 1 ? "item" : "items"}
              {lowCount > 0 ? (
                <span className="text-orange-600 dark:text-orange-300">
                  {" "}
                  · {lowCount} running low
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex h-9 w-full overflow-hidden rounded-md">
            <Link
              href="/household/add"
              className="inline-flex flex-1 items-center justify-center gap-1.5 bg-emerald-600 px-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Plus className="h-4 w-4" /> Add
            </Link>
            <button
              type="button"
              aria-label="Scan a household supply"
              title="Scan a household supply"
              onClick={() => setScanOpen(true)}
              className="inline-flex flex-1 items-center justify-center border-l border-white/25 bg-emerald-600 px-2 text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <ScanBarcode className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop header */}
        <div className="hidden flex-wrap items-center justify-between gap-2 md:flex">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold">Household</h1>
            <p className="text-xs text-muted-foreground">
              {rows.length} {rows.length === 1 ? "item" : "items"}
              {lowCount > 0 ? (
                <span className="text-orange-600 dark:text-orange-300">
                  {" "}
                  · {lowCount} running low
                </span>
              ) : null}
            </p>
            <div
              className="mt-1.5 flex w-fit overflow-hidden rounded-md border"
              aria-label="Inventory section"
            >
              <Link
                href="/inventory"
                className="bg-background px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-accent"
              >
                Pantry
              </Link>
              <span className="bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                Household
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-9 shrink-0 overflow-hidden rounded-md">
              <Link
                href="/household/add"
                className="inline-flex items-center gap-1.5 bg-emerald-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Plus className="h-4 w-4" /> Add
              </Link>
              <button
                type="button"
                aria-label="Scan a household supply"
                title="Scan a household supply"
                onClick={() => setScanOpen(true)}
                className="inline-flex items-center border-l border-white/25 bg-emerald-600 px-2 text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <ScanBarcode className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search household items"
              className="h-9 pl-8 pr-3"
            />
          </div>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <AllFilterPill
            count={rows.length}
            active={!category && !storage && !lowOnly}
            onClick={() => {
              setCategory(null);
              setStorage(null);
              setLowOnly(false);
            }}
          />
          <FilterPill
            label="Location"
            allLabel="All locations"
            options={locationOptions}
            value={storage}
            totalCount={rows.length}
            onChange={setStorage}
          />
          <FilterPill
            label="Type"
            allLabel="All types"
            options={typeOptions}
            value={category}
            totalCount={rows.length}
            tone="emerald"
            onChange={setCategory}
          />
          <ToggleFilterPill
            label="Low stock"
            count={lowCount}
            active={lowOnly}
            onClick={() => setLowOnly((v) => !v)}
          />
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1 text-xs" />
                }
              >
                Sort: {SORTS.find((o) => o.value === sortKey)?.label ?? "Sort"}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {SORTS.map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => setSortKey(opt.value)}
                    className={cn(sortKey === opt.value && "font-medium bg-muted")}
                  >
                    {opt.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
          <p className="text-sm font-semibold">
            {rows.length === 0 ? "Your household stock is empty" : "Nothing matches those filters"}
          </p>
          <p className="max-w-xs text-xs text-muted-foreground">
            {rows.length === 0
              ? "Scan a barcode or add supplies manually to start tracking."
              : "Try a different filter or clear the search."}
          </p>
          <div className="flex gap-2">
            <Button size="sm" render={<Link href="/household/add" />}>
              <Plus /> Add item
            </Button>
            <Button variant="outline" size="sm" onClick={() => setScanOpen(true)}>
              <ScanBarcode /> Scan
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((row) => {
            const low = isHouseholdItemLow(row);
            const onGrocery =
              Boolean(
                onGroceryIds[row.canonical_household_item_id ?? row.id],
              ) || Boolean(onGroceryIds[row.id]);
            return (
              <li
                key={row.id}
                className="rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/40"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Link
                        href={`/household/${row.id}`}
                        className="min-w-0 truncate text-sm font-semibold hover:text-primary"
                      >
                        {row.name}
                      </Link>
                      {low ? (
                        <Popover>
                          <PopoverTrigger
                            type="button"
                            aria-label="Running low"
                            className="inline-flex shrink-0 items-center rounded-sm text-amber-600 transition-colors hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-amber-300"
                          >
                            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
                          </PopoverTrigger>
                          <PopoverContent align="start" sideOffset={4} className="max-w-xs">
                            <p className="text-sm font-medium">Running low</p>
                            <p className="text-xs text-muted-foreground">
                              At or below your low threshold.
                            </p>
                          </PopoverContent>
                        </Popover>
                      ) : null}
                      {onGrocery ? (
                        <span
                          className="inline-flex shrink-0 items-center text-emerald-600 dark:text-emerald-400"
                          title="On shopping list"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          <span className="sr-only">On shopping list</span>
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Add one ${row.name}`}
                        onClick={() => handleQty(row, 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="min-w-8 text-center text-sm font-extrabold tabular-nums">
                        {(() => {
                          const qty = displayQty(row);
                          return qty % 1 === 0 ? qty : qty.toFixed(1);
                        })()}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Remove one ${row.name}`}
                        disabled={displayQty(row) <= 0}
                        onClick={() => handleQty(row, -1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button variant="ghost" size="icon-sm" aria-label="More actions" />
                        }
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void handleGrocery(row)}>
                          <ShoppingCart /> Add to shopping list
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 /> Remove item
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold uppercase text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                      {row.category}
                    </span>
                    <span className="inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold uppercase text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                      {row.storage_location}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ScanSheet
        open={scanOpen}
        onOpenChange={setScanOpen}
        onBarcode={handleBarcode}
        onManualEntry={() => router.push("/household/add")}
        title="Scan a household supply"
        description="Opens the add form with this barcode looked up — you review and save."
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Remove ${deleteTarget?.name ?? "item"}?`}
        description="This permanently deletes the household supply."
        confirmLabel="Remove"
        destructive
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
