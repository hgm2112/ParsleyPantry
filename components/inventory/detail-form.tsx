"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Info,
  Loader2,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ExpiryChip } from "@/components/expiry-chip";
import { LocationBadge, locationLabel } from "@/components/location-badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ConsumeDialog } from "@/components/inventory/consume-dialog";
import { BatchDialog } from "@/components/inventory/batch-dialog";
import { ScanSheet } from "@/components/scan-sheet";
import {
  addInventoryToGrocery,
  deleteInventory,
  listCanonicalCandidates,
  renameCanonicalRoot,
  resolveBarcode,
  restoreBatches,
  searchCatalog,
  setItemCanonical,
  updateInventory,
  type CanonicalCandidateView,
  type ConsumeItemData,
} from "@/app/(app)/inventory/actions";
import type { OffProduct } from "@/lib/off";
import { effectiveExpiryDate, expiryChipProps } from "@/lib/freezer";
import { formatMonthYear } from "@/lib/expiry";
import {
  fefoSort,
  isItemLow,
  multiDate,
  pickFefoBatch,
  toBatchSnapshot,
} from "@/lib/batches";
import { displayQtyUnit, formatPackageInfo, normalizeUnitText, packHintText, packUnitLabel } from "@/lib/stock";
import type { InventoryEntry, ItemRow, SubcategoryRow } from "@/lib/types";

export function InventoryDetail({
  item: initialItem,
  entries: initialEntries,
  subcategories,
  canonicalItem,
}: {
  item: ItemRow;
  entries: InventoryEntry[];
  subcategories: SubcategoryRow[];
  canonicalItem: { id: string; name: string } | null;
}) {
  const router = useRouter();
  const [item, setItem] = useState<ItemRow>(initialItem);
  const [entries, setEntries] = useState<InventoryEntry[]>(initialEntries);
  const [canonical, setCanonical] = useState(canonicalItem);
  const [editingCanonical, setEditingCanonical] = useState(false);
  const [canonicalDraft, setCanonicalDraft] = useState(
    canonicalItem?.name ?? initialItem.name,
  );
  const [canonicalOptions, setCanonicalOptions] = useState<CanonicalCandidateView[]>([]);
  const canonicalBusyRef = useRef(false);
  const [editingRename, setEditingRename] = useState(false);
  const [renameDraft, setRenameDraft] = useState(canonicalItem?.name ?? "");
  const renameBusyRef = useRef(false);
  const [unit, setUnit] = useState(normalizeUnitText(initialItem.unit ?? ""));
  const [packSize, setPackSize] = useState(
    initialItem.pack_size != null && initialItem.pack_size > 1
      ? String(initialItem.pack_size)
      : "",
  );
  const [packUnit, setPackUnit] = useState(initialItem.pack_unit ?? "");
  const [lowThreshold, setLowThreshold] = useState(
    initialItem.low_threshold != null ? String(initialItem.low_threshold) : "",
  );
  const [saveBusy, setSaveBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [consumeMode, setConsumeMode] = useState<"partial" | "last" | null>(null);
  const [batchDialog, setBatchDialog] = useState<{
    batch: InventoryEntry | null;
  } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(initialItem.name);
  const nameBusyRef = useRef(false);
  const nameCancelRef = useRef(false);

  const [barcode, setBarcode] = useState(initialItem.barcode ?? "");
  const [brand, setBrand] = useState(initialItem.brand ?? "");
  const [lookupResult, setLookupResult] = useState<OffProduct | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const batches = fefoSort(entries);
  const total = entries.reduce((sum, row) => sum + row.quantity, 0);
  const low = isItemLow(total, entries, item);
  const earliest = pickFefoBatch(entries);
  const multi = multiDate(entries);
  const locations = batches.map((row) => row.location);
  const uniqueLocations = [...new Set(locations)];
  const anchorId = batches[0]?.id ?? null;
  const subcategoryName = item.subcategory_id
    ? (subcategories.find((sub) => sub.id === item.subcategory_id)?.name ?? null)
    : null;

  function applySaved(row: InventoryEntry, replacedId?: string) {
    setEntries((current) => {
      const drop = new Set<string>([row.id]);
      if (replacedId) drop.add(replacedId);
      return [...current.filter((entry) => !drop.has(entry.id)), row];
    });
    setItem(row.item);
    setBarcode(row.item?.barcode ?? "");
    setBrand(row.item?.brand ?? "");
    setLookupResult(null);
  }

  function applyAffected(affected: ConsumeItemData["affected"]) {
    setEntries((current) => {
      let next = current;
      for (const change of affected) {
        next = change.deleted
          ? next.filter((entry) => entry.id !== change.inventoryId)
          : next.map((entry) =>
              entry.id === change.inventoryId
                ? { ...entry, quantity: change.quantity }
                : entry,
            );
      }
      return next;
    });
  }

  async function patchItem(changes: Partial<Parameters<typeof updateInventory>[0]>) {
    if (!anchorId) return false;
    const result = await updateInventory({
      inventoryId: anchorId,
      ...changes,
    });
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    if (result.data.inventory.item) {
      applySaved(result.data.inventory as InventoryEntry, anchorId);
    }
    return true;
  }

  const parsedPackSize = Math.round(Number(packSize));
  const packActive =
    Number.isFinite(parsedPackSize) &&
    parsedPackSize >= 2 &&
    packSize.trim() !== "";

  async function saveDetails() {
    setSaveBusy(true);
    const ok = await patchItem({
      unit: unit.trim() || null,
      packSize: packActive ? parsedPackSize : null,
      packUnit: packUnit.trim() || null,
      lowThreshold: lowThreshold ? Number(lowThreshold) : null,
      autoRestock: item.auto_restock,
      barcode: barcode.trim() || null,
      brand: brand.trim() || null,
    });
    setSaveBusy(false);
    if (!ok) {
      toast.error("Could not save");
      return;
    }
    toast.success("Saved");
    router.push("/inventory");
  }

  async function commitName() {
    if (nameBusyRef.current || nameCancelRef.current) {
      nameCancelRef.current = false;
      return;
    }
    const trimmed = nameDraft.trim();
    if (!trimmed || trimmed === item.name) {
      setNameDraft(item.name);
      setEditingName(false);
      return;
    }
    if (!anchorId) return;

    // Proactive duplicate check so we give a helpful message instead of
    // a raw backend error when the user tries to rename across items.
    nameBusyRef.current = true;
    const search = await searchCatalog(trimmed, 5);
    if (search.ok) {
      const conflict = search.data.items.find(
        (i) => i.id !== item.id && i.name.trim().toLowerCase() === trimmed.toLowerCase(),
      );
      if (conflict) {
        toast.error(`An item named "${trimmed}" already exists`);
        nameBusyRef.current = false;
        return;
      }
    }

    const result = await updateInventory({
      inventoryId: anchorId,
      itemName: trimmed,
    });
    nameBusyRef.current = false;
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (result.data.inventory.item) {
      applySaved(result.data.inventory as InventoryEntry, anchorId ?? undefined);
    }
    setNameDraft(trimmed);
    setEditingName(false);
  }

  async function lookupFromBarcode(override?: string) {
    const code = (override ?? barcode).trim();
    if (!code || lookupBusy) return;
    setLookupBusy(true);
    try {
      const res = await resolveBarcode(code);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const off = res.data.off;
      if (off) {
        setLookupResult(off);
        toast.message(off.name || "Product found", {
          description: off.brands
            ? `Brand: ${off.brands} — you can apply it below.`
            : "Data found via Open Food Facts.",
        });
      } else {
        toast.message("No Open Food Facts data for this barcode");
        setLookupResult(null);
      }
    } finally {
      setLookupBusy(false);
    }
  }

  function applyLookupBrand() {
    if (lookupResult?.brands) {
      setBrand(lookupResult.brands);
      toast.success("Brand set from lookup");
    }
    setLookupResult(null);
  }

  async function openCanonicalEdit() {
    setEditingCanonical(true);
    if (canonicalOptions.length > 0) return;
    const result = await listCanonicalCandidates();
    if (!result.ok) return;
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

  /** Writes the match (null = clear) and adopts the result into local state. */
  async function writeCanonical(
    name: string | null,
  ): Promise<{ ok: boolean; next: { id: string; name: string } | null }> {
    if (canonicalBusyRef.current) return { ok: false, next: null };
    canonicalBusyRef.current = true;
    const result = await setItemCanonical(item.id, name);
    canonicalBusyRef.current = false;
    if (!result.ok) {
      toast.error(result.error);
      return { ok: false, next: null };
    }
    const next = result.data.canonicalItemId
      ? {
          id: result.data.canonicalItemId,
          name: result.data.canonicalName ?? name ?? item.name,
        }
      : null;
    setCanonical(next);
    setItem((current) => ({
      ...current,
      canonical_item_id: result.data.canonicalItemId,
    }));
    setCanonicalDraft(next?.name ?? item.name);
    return { ok: true, next };
  }

  /** Reverts a match change (null previous = clear back to own identity). */
  async function undoCanonicalChange(
    previous: { id: string; name: string } | null,
  ) {
    const { ok, next } = await writeCanonical(previous?.name ?? null);
    if (ok) toast.success(next ? `Matches recipes as ${next.name}` : "Match cleared");
    router.refresh();
  }

  async function commitCanonical() {
    const trimmed = canonicalDraft.trim();
    const previous = canonical;
    const { ok, next } = await writeCanonical(trimmed || null);
    if (!ok) return;
    setEditingCanonical(false);
    const changed = (previous?.id ?? null) !== (next?.id ?? null);
    toast.success(
      next ? `Matches recipes as ${next.name}` : "Match cleared",
      changed
        ? {
            action: {
              label: "Undo",
              onClick: () => void undoCanonicalChange(previous),
            },
            duration: 8000,
          }
        : undefined,
    );
  }

  /** One-click removal of the match — with Undo in the toast. */
  async function clearCanonical() {
    if (!canonical) return;
    const previous = canonical;
    const { ok, next } = await writeCanonical(null);
    if (!ok || next) return;
    toast.success("Match cleared", {
      action: {
        label: "Undo",
        onClick: () => void undoCanonicalChange(previous),
      },
      duration: 8000,
    });
    router.refresh();
  }

  /**
   * Renames the generic target itself (works even without stock). On a name
   * conflict the target's tree absorbs or promotes — never an error.
   */
  async function commitRename() {
    if (!canonical || renameBusyRef.current) return;
    const trimmed = renameDraft.trim();
    if (!trimmed || trimmed === canonical.name) {
      setRenameDraft(canonical.name);
      setEditingRename(false);
      return;
    }
    const previousId = canonical.id;
    renameBusyRef.current = true;
    const result = await renameCanonicalRoot(canonical.id, trimmed);
    renameBusyRef.current = false;
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    // Promoted result can be this very item → its own identity (null).
    const next =
      result.data.id === item.id
        ? null
        : { id: result.data.id, name: result.data.name };
    setCanonical(next);
    setCanonicalDraft(next?.name ?? item.name);
    setItem((current) => ({ ...current, canonical_item_id: next?.id ?? null }));
    setEditingRename(false);
    toast.success(
      !next
        ? "Match cleared"
        : next.id !== previousId
          ? `Matches recipes as ${next.name}`
          : `Renamed to ${next.name}`,
    );
    router.refresh();
  }

  async function toggleAutoRestock(checked: boolean) {
    if (!anchorId) return;
    setItem((current) => ({ ...current, auto_restock: checked }));
    const result = await updateInventory({
      inventoryId: anchorId,
      autoRestock: checked,
    });
    if (!result.ok) toast.error(result.error);
  }

  async function addToGrocery() {
    if (!anchorId) return;
    const result = await addInventoryToGrocery(anchorId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      result.data.created
        ? `${result.data.name} added to grocery list`
        : "Already on the grocery list",
    );
  }

  async function toggleLow() {
    const target = !entries.some((entry) => entry.is_low);
    for (const entry of batches) {
      if (entry.is_low === target) continue;
      const result = await updateInventory({
        inventoryId: entry.id,
        isLow: target,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.inventory.item) {
        applySaved(result.data.inventory as InventoryEntry, entry.id);
      }
    }
    if (target) toast.success(`${item.name} flagged as running low`);
  }

  const totalQtyLabel = total % 1 === 0 ? String(total) : total.toFixed(1);
  const batchUnitLabels = batches.map((batch) => {
    const { unitText } = displayQtyUnit(batch.quantity, batch.unit);
    return unitText?.trim().toLowerCase() || "";
  });
  const sharedBatchUnit =
    batchUnitLabels.length > 0 && batchUnitLabels.every((u) => u && u === batchUnitLabels[0])
      ? batchUnitLabels[0]
      : null;
  const totalLabel = sharedBatchUnit ? `${totalQtyLabel} ${sharedBatchUnit}` : totalQtyLabel;
  const earliestBatch = earliest ?? pickFefoBatch(batches);
  const earliestDate = earliestBatch ? effectiveExpiryDate(earliestBatch) : null;
  const earliestMonthOnly =
    earliestBatch?.location !== "freezer" &&
    earliestBatch?.expiration_month_only === true;
  const earliestLabel = earliestDate
    ? earliestMonthOnly
      ? formatMonthYear(earliestDate)
      : new Date(`${earliestDate}T00:00:00`).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })
    : null;
  const showBatchSummary = batches.length > 1;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-start justify-between gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-8 w-8 shrink-0"
          render={<Link href="/inventory" />}
          aria-label="Back to inventory"
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center">
            {editingName ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void commitName();
                }}
              >
                <Input
                  autoFocus
                  value={nameDraft}
                  aria-label="Item name"
                  className="h-8 text-center text-lg font-extrabold"
                  onChange={(event) => setNameDraft(event.target.value)}
                  onBlur={() => void commitName()}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      nameCancelRef.current = true;
                      setNameDraft(item.name);
                      setEditingName(false);
                    }
                  }}
                />
              </form>
            ) : (
              <h1 className="truncate">
                <button
                  type="button"
                  className="block w-full max-w-full cursor-text truncate text-center text-lg font-extrabold hover:text-primary"
                  onClick={() => {
                    setNameDraft(item.name);
                    nameCancelRef.current = false;
                    setEditingName(true);
                  }}
                >
                  {item.name}
                </button>
              </h1>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              {uniqueLocations.map((location) => (
                <LocationBadge key={location} location={location} />
              ))}
              {earliest ? (
                <ExpiryChip {...expiryChipProps(earliest)} />
              ) : null}
              {multi ? (
                <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
                  Multiple dates
                </span>
              ) : null}
              {low ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  Running low
                </span>
              ) : null}
            </div>
            <div className="mt-1 flex flex-col items-center gap-1 text-center text-xs text-muted-foreground">
              <span>Matches recipes as:</span>
              {editingCanonical ? (
                <form
                  className="flex min-w-0 w-full max-w-xs items-center justify-center gap-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void commitCanonical();
                  }}
                >
                  <Input
                    autoFocus
                    list="canonical-edit-options"
                    value={canonicalDraft}
                    aria-label="Canonical ingredient"
                    className="h-6 w-40 text-xs"
                    onChange={(event) => setCanonicalDraft(event.target.value)}
                  />
                  <datalist id="canonical-edit-options">
                    {canonicalOptions.map((option) => (
                      <option key={option.id} value={option.name} />
                    ))}
                  </datalist>
                  <Button type="submit" size="sm" variant="outline" className="h-6 px-2 text-xs">
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-xs"
                    onClick={() => {
                      setCanonicalDraft(canonical?.name ?? item.name);
                      setEditingCanonical(false);
                    }}
                  >
                    Cancel
                  </Button>
                </form>
              ) : editingRename ? (
                <form
                  className="flex min-w-0 w-full max-w-xs items-center justify-center gap-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void commitRename();
                  }}
                >
                  <Input
                    autoFocus
                    value={renameDraft}
                    aria-label="Rename generic ingredient"
                    className="h-6 w-40 text-xs"
                    onChange={(event) => setRenameDraft(event.target.value)}
                  />
                  <Button type="submit" size="sm" variant="outline" className="h-6 px-2 text-xs">
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-xs"
                    onClick={() => {
                      setRenameDraft(canonical?.name ?? "");
                      setEditingRename(false);
                    }}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="max-w-full truncate font-medium text-foreground underline-offset-2 hover:underline"
                    onClick={() => {
                      setCanonicalDraft(canonical?.name ?? item.name);
                      void openCanonicalEdit();
                    }}
                  >
                    {canonical?.name ?? item.name}
                  </button>
                  {canonical ? (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-5 px-1.5 text-xs text-muted-foreground"
                        aria-label={`Rename ${canonical.name}`}
                        onClick={() => {
                          setRenameDraft(canonical.name);
                          setEditingRename(true);
                        }}
                      >
                        <Pencil className="h-3 w-3" />
                        Rename
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-5 px-1.5 text-xs text-muted-foreground"
                        aria-label={`Clear match for ${canonical.name}`}
                        onClick={() => void clearCanonical()}
                      >
                        Clear match
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
              {!canonical && !editingCanonical && !editingRename ? (
                <span>({item.canonical_reviewed ? "kept as its own name" : "its own name"})</span>
              ) : null}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-8 w-8 shrink-0 text-destructive"
          onClick={() => setDeleteOpen(true)}
          aria-label="Remove from inventory"
        >
          <Trash2 />
        </Button>
      </div>

      <section className="space-y-3 rounded-xl border bg-background p-4">
        <div className="flex items-center justify-between gap-2">
          <Label>Batches</Label>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBatchDialog({ batch: null })}
          >
            <Plus /> Add more
          </Button>
        </div>
        {showBatchSummary ? (
          <div className="flex items-baseline justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2">
            <span className="text-lg font-extrabold tabular-nums text-foreground">
              {totalLabel} <span className="text-sm font-semibold text-muted-foreground">total</span>
            </span>
            <span className="text-right text-xs font-medium text-muted-foreground">
              {batches.length} {batches.length === 1 ? "batch" : "batches"}
              {earliestLabel ? ` / Earliest: ${earliestLabel}` : ""}
            </span>
          </div>
        ) : null}
        <ul className="space-y-3">
          {batches.map((batch) => {
            const { unitText } = displayQtyUnit(batch.quantity, batch.unit);
            const qtyLabel =
              batch.quantity % 1 === 0
                ? String(batch.quantity)
                : batch.quantity.toFixed(2).replace(/0$/, "");
            const nameLabel = (unitText || item.name || "").trim();
            const packageLabel = formatPackageInfo(
              batch.package_quantity,
              batch.package_unit,
              batch.unit ?? item.unit,
            );
            return (
              <li
                key={batch.id}
                className="relative rounded-xl border bg-muted/20 p-3 md:flex md:items-center md:justify-between md:gap-3"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute right-2 top-2 h-8 w-8 text-muted-foreground hover:text-foreground md:hidden"
                  onClick={() => setBatchDialog({ batch })}
                  aria-label="Edit batch"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <div className="pr-10 md:flex md:min-w-0 md:flex-1 md:flex-wrap md:items-center md:gap-x-3 md:gap-y-1 md:pr-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-2xl font-extrabold tabular-nums leading-none text-foreground">
                      {qtyLabel}
                    </span>
                    {nameLabel ? (
                      <span className="text-base font-semibold lowercase text-foreground">
                        {nameLabel}
                      </span>
                    ) : null}
                    {packageLabel ? (
                      <span className="text-sm text-muted-foreground">({packageLabel})</span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 md:mt-0">
                    <LocationBadge location={batch.location} />
                    <ExpiryChip {...expiryChipProps(batch)} showIcon bestBy />
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="hidden h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground md:inline-flex"
                  onClick={() => setBatchDialog({ batch })}
                  aria-label="Edit batch"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3 rounded-xl border bg-background p-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="barcode">Barcode</Label>
            <Popover>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    className="inline-flex text-muted-foreground hover:text-foreground"
                    aria-label="Barcode info"
                  />
                }
              >
                <Info className="h-3.5 w-3.5" />
              </PopoverTrigger>
              <PopoverContent align="start" sideOffset={4} className="max-w-xs text-xs">
                Clear an incorrect barcode here, then open the correct item and assign it there. Duplicates are blocked.
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                id="barcode"
                value={barcode}
                onChange={(event) => {
                  setBarcode(event.target.value);
                  if (lookupResult) setLookupResult(null);
                }}
                placeholder="Scan/Enter"
                className="h-11 pr-9 font-mono"
              />
              {barcode ? (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label="Clear barcode"
                  onClick={() => {
                    setBarcode("");
                    setLookupResult(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="Scan barcode"
              onClick={() => setScanOpen(true)}
            >
              <ScanBarcode className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="Lookup barcode"
              onClick={() => void lookupFromBarcode()}
              disabled={!barcode.trim() || lookupBusy}
            >
              {lookupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
          {lookupResult ? (
            <div className="rounded border bg-muted/50 p-2 text-xs">
              <div>
                OFF: <span className="font-medium">{lookupResult.name || "unknown"}</span>
                {lookupResult.brands ? ` · ${lookupResult.brands}` : ""}
              </div>
              <div className="mt-1 flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10px]"
                  onClick={applyLookupBrand}
                >
                  Use brand
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[10px]"
                  onClick={() => setLookupResult(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="brand">Brand (optional)</Label>
            <Popover>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    className="inline-flex text-muted-foreground hover:text-foreground"
                    aria-label="Brand info"
                  />
                }
              >
                <Info className="h-3.5 w-3.5" />
              </PopoverTrigger>
              <PopoverContent align="start" sideOffset={4} className="max-w-xs text-xs">
                Brand is stored separately from the item name. Use Lookup above to pull official brand data for the current barcode.
              </PopoverContent>
            </Popover>
          </div>
          <div className="relative">
            <Input
              id="brand"
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
              placeholder="e.g. Cheez-It, Nabisco"
              className="h-11 pr-9"
            />
            {brand ? (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label="Clear brand"
                onClick={() => setBrand("")}
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="unit">Unit</Label>
          <Input
            id="unit"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            placeholder="ea, lb, oz, bunch…"
          />
          <p className="text-xs text-muted-foreground">
            What kind (ea, lb, oz, bunch…). Put the number in Quantity, not here.
          </p>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border bg-background p-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold">Rules for this item</p>
          <p className="text-xs text-muted-foreground">
            These settings apply to this item overall, not just one batch.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Sub-category</Label>
          <Select
            value={item.subcategory_id ?? "__none"}
            items={[
              { value: "__none", label: "None" },
              ...subcategories.map((subcategory) => ({
                value: subcategory.id,
                label: subcategory.name,
              })),
            ]}
            onValueChange={(value) =>
              void patchItem({
                subcategoryId: value && value !== "__none" ? value : null,
              })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">None</SelectItem>
              {subcategories.map((subcategory) => (
                <SelectItem key={subcategory.id} value={subcategory.id}>
                  {subcategory.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="pack">Pieces per pack</Label>
          <div className="grid grid-cols-[1fr_1.4fr] gap-2">
            <Input
              id="pack"
              type="number"
              min={2}
              step={1}
              inputMode="numeric"
              placeholder="12"
              value={packSize}
              onChange={(event) => setPackSize(event.target.value)}
            />
            <Input
              id="pack-unit"
              placeholder={"eggs, packets…"}
              value={packUnit}
              onChange={(event) => setPackUnit(event.target.value)}
              aria-label="Piece name"
            />
          </div>
          <div className="text-xs text-muted-foreground">
            {packActive ? (
              <>
                <p className="md:hidden">
                  1 pack = {parsedPackSize} {packUnit.trim() || "pieces"} — buying counts packs
                </p>
                <p className="md:hidden">stock and low-threshold count pieces</p>
                <p className="hidden md:block">
                  1 pack = {parsedPackSize} {packUnit.trim() || "pieces"} — buying counts packs, stock and low-threshold count pieces.
                </p>
              </>
            ) : (
              <p>Only for items sold in same-size packs, like 12 eggs per carton. Leave blank for variable items like produce.</p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="threshold">Running low at or below</Label>
          <Input
            id="threshold"
            type="number"
            min={0}
            step="any"
            value={lowThreshold}
            onChange={(event) => setLowThreshold(event.target.value)}
            placeholder="e.g. 1"
          />
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={item.auto_restock}
              onCheckedChange={(checked) => void toggleAutoRestock(checked === true)}
            />
            Auto-add to grocery list when it gets low
          </label>
        </div>

        <Button className="w-full" onClick={saveDetails} disabled={saveBusy}>
          {saveBusy ? <Loader2 className="animate-spin" /> : <Check />}
          Save details
        </Button>
      </section>

      <section className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          disabled={total <= 0}
          onClick={() => setConsumeMode("partial")}
        >
          Use some…
        </Button>
        <Button
          variant="outline"
          disabled={total <= 0}
          onClick={() => setConsumeMode("last")}
        >
          Used the last one
        </Button>
        <Button variant="outline" className="col-span-2" onClick={addToGrocery}>
          <ShoppingCart /> Add to grocery list
        </Button>
        <Button variant="outline" className="col-span-2" onClick={toggleLow}>
          {low ? "Clear low flag" : "Mark running low"}
        </Button>
      </section>

      {consumeMode ? (
        <ConsumeDialog
          key={consumeMode}
          item={item}
          totalQuantity={total}
          scope="all"
          mode={consumeMode}
          open
          onOpenChange={(open) => {
            if (!open) setConsumeMode(null);
          }}
          onConsumed={(remaining, data) => {
            if (remaining <= 0) {
              router.push("/inventory");
              router.refresh();
              return;
            }
            applyAffected(data.affected);
            router.refresh();
          }}
        />
      ) : null}

      {batchDialog ? (
        <BatchDialog
          key={batchDialog.batch?.id ?? "new"}
          item={item}
          subcategoryName={subcategoryName}
          batch={batchDialog.batch}
          open
          onOpenChange={(open) => {
            if (!open) setBatchDialog(null);
          }}
          onSaved={(row, replacedId) => {
            applySaved(row, replacedId);
            router.refresh();
          }}
          onRemoved={(id) => {
            setEntries((current) =>
              current.filter((entry) => entry.id !== id),
            );
            router.refresh();
          }}
        />
      ) : null}

      <ScanSheet
        open={scanOpen}
        onOpenChange={setScanOpen}
        onBarcode={(code) => {
          setScanOpen(false);
          setBarcode(code);
          setLookupResult(null);
          void lookupFromBarcode(code);
        }}
        title="Scan product barcode"
        description="We'll fill in what we know about the product."
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Remove ${item.name}?`}
        description={`This deletes all ${batches.length} ${
          batches.length === 1 ? "batch" : "batches"
        }. The catalog item stays for next time.`}
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          const snapshots = batches.map(toBatchSnapshot);
          for (const batch of batches) {
            const result = await deleteInventory(batch.id);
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
          router.push("/inventory");
          router.refresh();
        }}
      />
    </div>
  );
}
