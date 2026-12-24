"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CircleAlert,
  Info,
  Minus,
  MoreVertical,
  Pencil,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ExpiryChip } from "@/components/expiry-chip";
import { LocationBadge, locationLabel } from "@/components/location-badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  AllFilterPill,
  FilterPill,
  ToggleFilterPill,
} from "@/components/filter-pill";
import { ConsumeDialog } from "@/components/inventory/consume-dialog";
import { ScanSheet } from "@/components/scan-sheet";
import {
  addInventoryToGrocery,
  consumeFromItem,
  deleteInventory,
  listCanonicalCandidates,
  restoreBatches,
  setItemCanonical,
  updateInventory,
  type CanonicalCandidateView,
} from "@/app/(app)/inventory/actions";
import { compareByExpiry } from "@/lib/expiry";
import { expiryChipProps } from "@/lib/freezer";
import {
  earliestEffective,
  groupByItem,
  multiDate,
  pickFefoBatch,
  scopedBatches,
  toBatchSnapshot,
  type ItemGroup,
} from "@/lib/batches";
import { daysUntil } from "@/lib/expiry";
import { displayQtyUnit, packCount, packHintText, stockPoolKey } from "@/lib/stock";
import { cn } from "@/lib/utils";
import type { InventoryEntry, Location, SubcategoryRow } from "@/lib/types";

type Tab = "all" | Location;

const LOCATION_OPTIONS = [
  { value: "pantry", label: "Pantry" },
  { value: "fridge", label: "Fridge" },
  { value: "freezer", label: "Freezer" },
] as const;

const SORT_OPTIONS = [
  { value: "recent-newest", label: "Recently added — newest first" },
  { value: "expiry-soonest", label: "Expiration date — soonest first" },
  { value: "recent-oldest", label: "Recently added — oldest first" },
  { value: "name-az", label: "Name — A to Z" },
  { value: "name-za", label: "Name — Z to A" },
  { value: "qty-low", label: "Quantity — lowest first" },
  { value: "qty-high", label: "Quantity — highest first" },
];

export function InventoryView({
  rows,
  subcategories,
  holdsByItem,
  canonicalNames,
  onGroceryIds,
  initialFilter = null,
}: {
  rows: InventoryEntry[];
  subcategories: SubcategoryRow[];
  holdsByItem: Record<string, number>;
  /** Item id → display name of its generic ingredient ("as Ground Beef"). */
  canonicalNames: Record<string, string>;
  /** Canonical root item ids currently on the unchecked shopping list. */
  onGroceryIds: Record<string, true>;
  initialFilter?: "expired" | "expiring" | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [subFilter, setSubFilter] = useState<string | null>(null);
  const [expiryFilter, setExpiryFilter] = useState<"expired" | "expiring" | null>(initialFilter);
  const [scanOpen, setScanOpen] = useState(false);
  const [sortKey, setSortKey] = useState<string>(() => {
    if (initialFilter === "expiring") return "expiry-soonest";
    if (typeof window === "undefined") return "recent-newest";
    try {
      return localStorage.getItem("parsley-inventory-sort") || "recent-newest";
    } catch {
      return "recent-newest";
    }
  });
  const [consumeTarget, setConsumeTarget] = useState<{
    item: ItemGroup["item"];
    mode: "partial" | "last";
  } | null>(null);

  const sortLabel = SORT_OPTIONS.find((o) => o.value === sortKey)?.label ?? "Sort";
  useEffect(() => {
    try {
      localStorage.setItem("parsley-inventory-sort", sortKey);
    } catch {}
  }, [sortKey]);
  const groups = useMemo(() => groupByItem(rows), [rows]);

  const counts = useMemo(() => {
    const byLocation: Record<Tab, number> = {
      all: groups.length,
      pantry: 0,
      fridge: 0,
      freezer: 0,
    };
    const byType: Record<string, number> = {};
    for (const group of groups) {
      for (const location of group.locations) byLocation[location] += 1;
      const subcategoryId = group.item.subcategory_id;
      if (subcategoryId) {
        byType[subcategoryId] = (byType[subcategoryId] ?? 0) + 1;
      }
    }
    return { byLocation, byType };
  }, [groups]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const result = groups.filter((group) => {
      const scoped = scopedBatches(group.batches, tab);
      if (scoped.length === 0) return false;
      if (subFilter && group.item.subcategory_id !== subFilter) return false;
      if (lowOnly && !group.low) return false;
      if (expiryFilter === "expired") {
        const hasExpired = scoped.some((b) => {
          const d = daysUntil(b.expiration_date);
          return d !== null && d < 0;
        });
        if (!hasExpired) return false;
      }
      if (expiryFilter === "expiring") {
        const hasSoon = scoped.some((b) => {
          const d = daysUntil(b.expiration_date);
          return d !== null && d >= 0 && d <= 3;
        });
        if (!hasSoon) return false;
      }
      if (needle) {
        const name = group.item.name.toLowerCase();
        const barcode = group.item.barcode ?? "";
        if (!name.includes(needle) && !barcode.includes(needle)) return false;
      }
      return true;
    });

    const sorted = [...result];
    sorted.sort((a, b) => {
      switch (sortKey) {
        case "recent-newest": {
          const aMax = Math.max(...a.batches.map((r) => new Date(r.created_at).getTime()));
          const bMax = Math.max(...b.batches.map((r) => new Date(r.created_at).getTime()));
          return bMax - aMax;
        }
        case "recent-oldest": {
          const aMin = Math.min(...a.batches.map((r) => new Date(r.created_at).getTime()));
          const bMin = Math.min(...b.batches.map((r) => new Date(r.created_at).getTime()));
          return aMin - bMin;
        }
        case "expiry-soonest":
          return compareByExpiry(
            earliestEffective(scopedBatches(a.batches, tab)),
            a.item.name,
            earliestEffective(scopedBatches(b.batches, tab)),
            b.item.name,
          );
        case "name-az":
          return a.item.name.localeCompare(b.item.name);
        case "name-za":
          return b.item.name.localeCompare(a.item.name);
        case "qty-low":
          return (a.totalQuantity ?? 0) - (b.totalQuantity ?? 0);
        case "qty-high":
          return (b.totalQuantity ?? 0) - (a.totalQuantity ?? 0);
        default:
          return compareByExpiry(
            earliestEffective(scopedBatches(a.batches, tab)),
            a.item.name,
            earliestEffective(scopedBatches(b.batches, tab)),
            b.item.name,
          );
      }
    });
    return sorted;
  }, [groups, tab, query, lowOnly, subFilter, sortKey, expiryFilter]);

  const lowCount = groups.filter((group) => group.low).length;

  const locationOptions = useMemo(
    () =>
      LOCATION_OPTIONS.map((option) => ({
        ...option,
        count: counts.byLocation[option.value],
      })),
    [counts],
  );

  const typeOptions = useMemo(
    () =>
      subcategories.map((subcategory) => ({
        value: subcategory.id,
        label: subcategory.name,
        count: counts.byType[subcategory.id] ?? 0,
      })),
    [subcategories, counts],
  );

  const subNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const subcategory of subcategories) {
      map.set(subcategory.id, subcategory.name);
    }
    return map;
  }, [subcategories]);

  // Every scan lands on the same inventory form: the form itself runs the
  // barcode lookup (existing product or Open Food Facts) and prefills. Scanning
  // never navigates to the item detail page and never changes quantities —
  // only saving the form adds stock.
  function handleBarcode(code: string) {
    const clean = code.trim();
    if (clean.length < 4) {
      toast.error(
        "That code doesn't look like a barcode — try scanning it again.",
      );
      return;
    }
    setScanOpen(false);
    router.push(
      `/inventory/add?barcode=${encodeURIComponent(clean)}&scan=${Date.now()}&returnTo=%2Finventory`,
    );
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
              <span className="flex-1 bg-primary px-3 py-1.5 text-center text-sm font-semibold text-primary-foreground">
                Pantry
              </span>
              <Link
                href="/household"
                className="flex-1 bg-background px-3 py-1.5 text-center text-sm font-semibold text-muted-foreground hover:bg-accent"
              >
                Household
              </Link>
            </div>
            <p className="text-center text-xs text-muted-foreground">
              {groups.length} {groups.length === 1 ? "item" : "items"} ·{" "}
              {rows.length} {rows.length === 1 ? "batch" : "batches"}
              {lowCount > 0 ? (
                <span className="text-orange-600 dark:text-orange-300"> · {lowCount} running low</span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Popover>
              <div className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-sm font-semibold text-foreground hover:bg-muted hover:text-foreground">
                <Link href="/inventory/normalize" className="inline-flex items-center justify-center gap-1.5">
                  Name Matching
                </Link>
                <PopoverTrigger
                  type="button"
                  aria-label="What is Name Matching?"
                  className="inline-flex items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Info className="h-4 w-4" />
                </PopoverTrigger>
              </div>
              <PopoverContent align="center" sideOffset={6} className="max-w-xs space-y-1">
                <p className="text-sm font-semibold">What is Name Matching?</p>
                <p className="text-xs text-muted-foreground">
                  Name Matching helps Parsley Pantry recognize when differently
                  named items refer to the same ingredient. For example,
                  “100% Grass Fed Ground Beef” and “Ground Beef” can be matched so
                  your pantry inventory is correctly recognized by recipes and meal
                  planning. Review and manage matches here to improve ingredient
                  availability and shopping-list accuracy.
                </p>
              </PopoverContent>
            </Popover>
            <Link
              href="/inventory/items"
              className="inline-flex h-9 shrink-0 items-center rounded-md border border-border bg-background px-2.5 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Items
            </Link>
            <div className="flex h-9 flex-1 overflow-hidden rounded-md">
              <Link
                href="/inventory/add"
                className="inline-flex flex-1 items-center justify-center gap-1.5 bg-emerald-600 px-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Plus className="h-4 w-4" /> Add
              </Link>
              <button
                type="button"
                aria-label="Scan an item"
                title="Scan an item"
                onClick={() => setScanOpen(true)}
                className="inline-flex flex-1 items-center justify-center border-l border-white/25 bg-emerald-600 px-2 text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <ScanBarcode className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop header */}
        <div className="hidden flex-wrap items-center justify-between gap-2 md:flex">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold">Pantry</h1>
            <p className="text-xs text-muted-foreground">
              {groups.length} {groups.length === 1 ? "item" : "items"} ·{" "}
              {rows.length} {rows.length === 1 ? "batch" : "batches"}
              {lowCount > 0 ? (
                <span className="text-orange-600 dark:text-orange-300"> · {lowCount} running low</span>
              ) : null}
            </p>
            <div
              className="mt-1.5 flex w-fit overflow-hidden rounded-md border"
              aria-label="Inventory section"
            >
              <span className="bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                Pantry
              </span>
              <Link
                href="/household"
                className="bg-background px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-accent"
              >
                Household
              </Link>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Popover>
              <div className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-sm font-semibold text-foreground hover:bg-muted hover:text-foreground">
                <Link href="/inventory/normalize" className="inline-flex items-center gap-1.5">
                  Name Matching
                </Link>
                <PopoverTrigger
                  type="button"
                  aria-label="What is Name Matching?"
                  className="inline-flex items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Info className="h-4 w-4" />
                </PopoverTrigger>
              </div>
              <PopoverContent align="end" sideOffset={6} className="max-w-xs space-y-1">
                <p className="text-sm font-semibold">What is Name Matching?</p>
                <p className="text-xs text-muted-foreground">
                  Name Matching helps Parsley Pantry recognize when differently
                  named items refer to the same ingredient. For example,
                  “100% Grass Fed Ground Beef” and “Ground Beef” can be matched so
                  your pantry inventory is correctly recognized by recipes and meal
                  planning. Review and manage matches here to improve ingredient
                  availability and shopping-list accuracy.
                </p>
              </PopoverContent>
            </Popover>
            <Link
              href="/inventory/items"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Items
            </Link>
            <div className="flex h-9 shrink-0 overflow-hidden rounded-md">
              <Link
                href="/inventory/add"
                className="inline-flex items-center gap-1.5 bg-emerald-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Plus className="h-4 w-4" /> Add
              </Link>
              <button
                type="button"
                aria-label="Scan an item"
                title="Scan an item"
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
              placeholder="Search name or barcode"
              className="h-9 pl-8 pr-3"
            />
          </div>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <AllFilterPill
            count={groups.length}
            active={tab === "all" && !subFilter && !lowOnly && !expiryFilter}
            onClick={() => {
              setTab("all");
              setSubFilter(null);
              setLowOnly(false);
              setExpiryFilter(null);
            }}
          />
          <FilterPill
            label="Location"
            allLabel="All locations"
            options={locationOptions}
            value={tab === "all" ? null : tab}
            totalCount={groups.length}
            onChange={(value) => setTab((value ?? "all") as Tab)}
          />
          {typeOptions.length > 0 ? (
            <FilterPill
              label="Type"
              allLabel="All types"
              options={typeOptions}
              value={subFilter}
              totalCount={groups.length}
              tone="emerald"
              onChange={setSubFilter}
            />
          ) : null}
          {expiryFilter ? (
            <ToggleFilterPill
              label={expiryFilter === "expired" ? "Expired" : "Expiring soon"}
              count={visible.length}
              active
              onClick={() => setExpiryFilter(null)}
            />
          ) : null}
          <ToggleFilterPill
            label="Low stock"
            count={lowCount}
            active={lowOnly}
            onClick={() => setLowOnly((value) => !value)}
          />
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1 text-xs" />
                }
              >
                Sort: {sortLabel}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {SORT_OPTIONS.map((opt) => (
                  <DropdownMenuItem key={opt.value} onClick={() => setSortKey(opt.value)} className={cn(sortKey === opt.value && "font-medium bg-muted")}>
                    {opt.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          hasRows={rows.length > 0}
          onScan={() => setScanOpen(true)}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((group) => (
            <InventoryItemCard
              key={group.item.id}
              group={group}
              tab={tab}
              canonicalName={canonicalNames[group.item.id] ?? null}
              subcategoryName={
                group.item.subcategory_id
                  ? (subNameById.get(group.item.subcategory_id) ?? null)
                  : null
              }
              onHold={
                holdsByItem[
                  stockPoolKey(group.item.id, group.batches[0]?.unit ?? null)
                ] ?? 0
              }
              onGrocery={
                Boolean(onGroceryIds[group.item.canonical_item_id ?? group.item.id]) ||
                Boolean(onGroceryIds[group.item.id])
              }
              onConsume={(mode) =>
                setConsumeTarget({ item: group.item, mode })
              }
            />
          ))}
        </ul>
      )}

      <ScanSheet
        open={scanOpen}
        onOpenChange={setScanOpen}
        onBarcode={handleBarcode}
        onManualEntry={() => router.push("/inventory/add")}
        title="Scan an item"
        description="Opens the add form with this barcode looked up — you review and save."
      />

      {consumeTarget ? (
        <ConsumeDialog
          key={`${consumeTarget.item.id}-${tab}-${consumeTarget.mode}`}
          item={consumeTarget.item}
          totalQuantity={
            scopedQuantity(
              groups.find((group) => group.item.id === consumeTarget.item.id),
              tab,
            )
          }
          scope={tab}
          mode={consumeTarget.mode}
          open
          onOpenChange={(open) => {
            if (!open) setConsumeTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}

function scopedQuantity(group: ItemGroup | undefined, tab: Tab): number {
  if (!group) return 0;
  if (tab === "all") return group.totalQuantity;
  return group.locationTotals[tab] ?? 0;
}

function EmptyState({
  hasRows,
  onScan,
}: {
  hasRows: boolean;
  onScan: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <div className="rounded-full bg-accent p-3 text-primary">
        <Search className="h-6 w-6" />
      </div>
      {hasRows ? (
        <>
          <p className="text-sm font-semibold">Nothing matches those filters</p>
          <p className="text-xs text-muted-foreground">
            Try a different tab or clear the search.
          </p>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold">Your pantry is empty</p>
          <p className="text-xs text-muted-foreground max-w-xs">
            Scan a barcode or add items manually to start tracking what you
            have.
          </p>
          <div className="flex gap-2">
            <Button size="sm" render={<Link href="/inventory/add" />}>
              <Plus /> Add item
            </Button>
            <Button variant="outline" size="sm" onClick={onScan}>
              Scan barcode
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function InventoryItemCard({
  group,
  tab,
  canonicalName,
  subcategoryName,
  onHold,
  onGrocery,
  onConsume,
}: {
  group: ItemGroup;
  tab: Tab;
  /** Generic ingredient this product matches recipes as, when mapped. */
  canonicalName: string | null;
  subcategoryName: string | null;
  onHold: number;
  /** The canonical root already has an unchecked shopping-list line. */
  onGrocery: boolean;
  onConsume: (mode: "partial" | "last") => void;
}) {
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [useLastOpen, setUseLastOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [editingCanonical, setEditingCanonical] = useState(false);
  const [canonicalDraft, setCanonicalDraft] = useState("");
  const [canonicalOptions, setCanonicalOptions] = useState<CanonicalCandidateView[]>([]);
  const [canonicalBusy, setCanonicalBusy] = useState(false);

  const { item, batches } = group;
  const scoped = scopedBatches(batches, tab);
  const quantity =
    tab === "all" ? group.totalQuantity : (group.locationTotals[tab] ?? 0);
  const [qtyOverride, setQtyOverride] = useState<number | null>(null);
  const displayedQuantity = qtyOverride ?? quantity;
  const baseQtyRef = useRef<number | null>(null);
  const pendingDeltaRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef<{ id: string; quantity: number } | null>(null);
  useEffect(() => {
    if (pendingDeltaRef.current === 0 && timerRef.current == null) {
      setQtyOverride(null);
    }
  }, [quantity]);
  const chipEntry = pickFefoBatch(scoped) ?? batches[0];
  const unit = scoped[0]?.unit ?? batches[0]?.unit ?? item.unit;
  const { unitText } = displayQtyUnit(displayedQuantity, unit);
  const scopedLocations = tab === "all" ? group.locations : [tab];
  const multi = multiDate(scoped);
  const low = group.low;

  function scheduleFlush() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void flushQty();
    }, 450);
  }

  async function flushQty() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const delta = pendingDeltaRef.current;
    const baseQty = baseQtyRef.current;
    const target = targetRef.current;
    pendingDeltaRef.current = 0;
    baseQtyRef.current = null;
    targetRef.current = null;
    if (delta === 0 || baseQty == null) {
      if (pendingDeltaRef.current === 0) setQtyOverride(null);
      return;
    }
    if (delta > 0) {
      if (!target) {
        setQtyOverride(null);
        return;
      }
      const result = await updateInventory({
        inventoryId: target.id,
        quantity: target.quantity + delta,
      });
      if (!result.ok) {
        setQtyOverride(null);
        toast.error(result.error);
        router.refresh();
        return;
      }
    } else {
      const amount = Math.abs(delta);
      const result = await consumeFromItem({
        itemId: item.id,
        amount,
        location: tab === "all" ? undefined : tab,
        addToGrocery: false,
      });
      if (!result.ok) {
        setQtyOverride(null);
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success(amount === 1 ? `Used 1 ${item.name}` : `Used ${amount} ${item.name}`, {
        action: {
          label: "Undo",
          onClick: () => void restoreBatches({ snapshots: result.data.snapshots }),
        },
      });
    }
    // Keep the optimistic number until refreshed props arrive (avoids bounce).
    router.refresh();
  }

  function quickUse() {
    const current = qtyOverride ?? quantity;
    if (current <= 0) return;
    if (current <= 1 && pendingDeltaRef.current <= 0) {
      setUseLastOpen(true);
      return;
    }
    if (baseQtyRef.current == null) baseQtyRef.current = quantity;
    if (pendingDeltaRef.current > 0) {
      // switching direction: flush pending adds first
      void flushQty();
      baseQtyRef.current = quantity;
    }
    pendingDeltaRef.current -= 1;
    setQtyOverride(Math.max(0, (baseQtyRef.current ?? quantity) + pendingDeltaRef.current));
    scheduleFlush();
  }

  async function confirmUseLast() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingDeltaRef.current = 0;
    baseQtyRef.current = null;
    targetRef.current = null;
    setQtyOverride(null);
    const result = await consumeFromItem({
      itemId: item.id,
      amount: quantity,
      location: tab === "all" ? undefined : tab,
      addToGrocery: false,
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Used the last ${item.name} · removed from pantry`, {
      action: {
        label: "Undo",
        onClick: () => void restoreBatches({ snapshots: result.data.snapshots }),
      },
      duration: 8000,
    });
    router.refresh();
  }

  function quickAdd() {
    const target = pickFefoBatch(scoped);
    if (!target) return;
    if (baseQtyRef.current == null) baseQtyRef.current = quantity;
    if (targetRef.current == null) {
      targetRef.current = { id: target.id, quantity: target.quantity };
    }
    if (pendingDeltaRef.current < 0) {
      // switching direction: flush pending consumes first
      void flushQty();
      baseQtyRef.current = quantity;
      targetRef.current = { id: target.id, quantity: target.quantity };
    }
    pendingDeltaRef.current += 1;
    setQtyOverride((baseQtyRef.current ?? quantity) + pendingDeltaRef.current);
    scheduleFlush();
  }

  /** Reset view/edit mode whenever the info popover closes. */
  function handleInfoOpenChange(open: boolean) {
    setInfoOpen(open);
    if (!open) {
      setEditingCanonical(false);
      setCanonicalDraft("");
    }
  }

  /** Enter edit mode; candidates load once per card, lazily. */
  async function openCanonicalEdit() {
    setEditingCanonical(true);
    if (canonicalOptions.length > 0) return;
    const result = await listCanonicalCandidates();
    if (result.ok) {
      setCanonicalOptions([
        ...result.data.items,
        ...result.data.recipeNames.map((name) => ({
          id: `recipe:${name}`,
          name,
          categoryId: null,
          canonicalItemId: null,
        })),
      ]);
    }
  }

  async function commitCanonical() {
    if (canonicalBusy) return;
    setCanonicalBusy(true);
    const result = await setItemCanonical(item.id, canonicalDraft.trim() || null);
    setCanonicalBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setEditingCanonical(false);
    setInfoOpen(false);
    toast.success(
      result.data.canonicalName
        ? `Matches recipes as ${result.data.canonicalName}`
        : "Match cleared",
    );
    router.refresh();
  }

  async function toggleLow() {
    const target = !batches.some((row) => row.is_low);
    for (const row of batches) {
      if (row.is_low === target) continue;
      const result = await updateInventory({
        inventoryId: row.id,
        isLow: target,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
    }
    if (target) toast.success(`${item.name} flagged as running low`);
    router.refresh();
  }

  async function removeItem() {
    const snapshots = batches.map(toBatchSnapshot);
    for (const row of batches) {
      const result = await deleteInventory(row.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
    }
    toast.success(`${item.name} removed`, {
      action: {
        label: "Undo",
        onClick: () => void restoreBatches({ snapshots }),
      },
      duration: 8000,
    });
    router.refresh();
  }

  return (
    <li className="rounded-xl border bg-card p-3 shadow-sm transition-colors hover:border-primary/40">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <Link
              href={`/inventory/${item.id}`}
              prefetch
              className="min-w-0 truncate text-sm font-semibold hover:text-primary"
            >
              {item.name}
            </Link>
            {canonicalName ? (
              <Popover open={infoOpen} onOpenChange={handleInfoOpenChange}>
                <PopoverTrigger
                  type="button"
                  aria-label={`Info for ${item.name}`}
                  className="inline-flex shrink-0 items-center rounded-sm text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Info className="h-3 w-3" />
                </PopoverTrigger>
                <PopoverContent align="start" sideOffset={4} className="max-w-xs">
                  {editingCanonical ? (
                    <form
                      className="flex items-center gap-1.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void commitCanonical();
                      }}
                    >
                      <Input
                        autoFocus
                        list={`canonical-options-${item.id}`}
                        value={canonicalDraft}
                        aria-label="Canonical ingredient"
                        className="h-8 text-sm"
                        onChange={(event) => setCanonicalDraft(event.target.value)}
                      />
                      <datalist id={`canonical-options-${item.id}`}>
                        {canonicalOptions.map((option) => (
                          <option key={option.id} value={option.name} />
                        ))}
                      </datalist>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        className="h-8 shrink-0 px-2 text-xs"
                        disabled={canonicalBusy}
                      >
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 shrink-0 px-2 text-xs"
                        onClick={() => {
                          setEditingCanonical(false);
                          setCanonicalDraft("");
                        }}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">
                          Matches recipes as
                        </p>
                        <p className="truncate text-sm font-medium">
                          {canonicalName}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit match for ${item.name}`}
                        onClick={() => {
                          setCanonicalDraft(canonicalName);
                          void openCanonicalEdit();
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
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
                  Toggle from the item menu or detail page.
                </p>
              </PopoverContent>
            </Popover>
          ) : null}

          <div className="flex shrink-0 items-center gap-1">
            <div className="inline-flex h-8 items-center rounded-md border bg-background">
              <button
                type="button"
                aria-label={`Use one ${item.name}`}
                className="inline-flex h-full w-7 items-center justify-center rounded-l-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={() => {
                  const current = qtyOverride ?? quantity;
                  if (current <= 1) setUseLastOpen(true);
                  else quickUse();
                }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-6 text-center text-sm font-extrabold tabular-nums">
                {displayedQuantity % 1 === 0 ? displayedQuantity : displayedQuantity.toFixed(1)}
              </span>
              <button
                type="button"
                aria-label={`Add one ${item.name}`}
                className="inline-flex h-full w-7 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={quickAdd}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="icon-sm" aria-label="More actions" className="text-muted-foreground" />
                }
              >
                <MoreVertical className="h-4 w-4" />
              </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                onConsume("partial");
              }}
            >
              Use some…
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                onConsume("last");
              }}
            >
              Used the last one
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                void addInventoryToGrocery(batches[0].id).then((result) => {
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success(
                    result.data.created
                      ? `${result.data.name} added to grocery list`
                      : "Already on the grocery list",
                  );
                  router.refresh();
                });
              }}
            >
              <ShoppingCart /> Add to grocery list
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                void toggleLow();
              }}
            >
              <CircleAlert /> {low ? "Clear low flag" : "Mark running low"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 /> Remove from inventory
            </DropdownMenuItem>
          </DropdownMenuContent>
          </DropdownMenu>
          </div>
        </div>

        <Link
          href={`/inventory/${item.id}`}
          prefetch
          className="flex flex-wrap items-center gap-1.5"
        >
          {unitText ? (
            <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold uppercase text-violet-800 dark:bg-violet-950 dark:text-violet-200">
              {unitText}
            </span>
          ) : null}
          {chipEntry ? (
            <ExpiryChip {...expiryChipProps(chipEntry)} className="uppercase" />
          ) : null}
          {multi ? (
            <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold uppercase text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              Multiple dates
            </span>
          ) : null}
          {scopedLocations.map((location) => (
            <LocationBadge key={location} location={location} />
          ))}
          {subcategoryName ? (
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold uppercase text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              {subcategoryName}
            </span>
          ) : null}
          {onHold > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              {onHold % 1 === 0 ? onHold : onHold.toFixed(1)} on hold
            </span>
          ) : null}
        </Link>
      </div>

      <ConfirmDialog
        open={useLastOpen}
        onOpenChange={setUseLastOpen}
        title={`Use the last ${item.name}?`}
        description={`${scopedLocations.map(locationLabel).join(", ")} stock will be removed from your pantry. The catalog item stays for next time.`}
        confirmLabel="Used the last one"
        onConfirm={confirmUseLast}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Remove ${item.name}?`}
        description={`All ${batches.length} ${
          batches.length === 1 ? "batch" : "batches"
        } (${quantity} total) will be deleted. The catalog item stays.`}
        confirmLabel="Remove"
        destructive
        onConfirm={removeItem}
      />
    </li>
  );
}
