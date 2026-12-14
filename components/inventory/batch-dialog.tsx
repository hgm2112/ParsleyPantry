"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  ExpirationEntries,
  entriesToBatches,
  newExpirationEntry,
  type ExpirationEntryValue,
  type QtyScale,
} from "@/components/inventory/entry-fields";
import { locationLabel } from "@/components/location-badge";
import { FreezeDialog } from "@/components/inventory/freeze-dialog";
import {
  addToInventory,
  deleteInventory,
  restoreBatches,
  updateInventory,
} from "@/app/(app)/inventory/actions";
import { formatExpiry, parseDate } from "@/lib/expiry";
import { formatFreezerQuality } from "@/lib/freezer";
import { toBatchSnapshot } from "@/lib/batches";
import { formatPackageInfo, isFixedSizeUnit, packUnitLabel, suggestQtyUnitFix } from "@/lib/stock";
import { cn } from "@/lib/utils";
import type { InventoryEntry, InventoryWithItem, ItemRow, Location } from "@/lib/types";

const LOCATIONS: { value: Location; label: string }[] = [
  { value: "pantry", label: "Pantry" },
  { value: "fridge", label: "Fridge" },
  { value: "freezer", label: "Freezer" },
];

type BatchDialogProps = {
  item: ItemRow;
  subcategoryName?: string | null;
  /** Editing an existing batch; null/undefined = add a new one. */
  batch?: InventoryEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A batch was created/updated (and possibly merged into `replacedId`). */
  onSaved: (row: InventoryEntry, replacedId?: string) => void;
  /** The batch was removed. */
  onRemoved?: (id: string) => void;
};

function asEntry(row: InventoryWithItem): InventoryEntry | null {
  return row.item ? (row as InventoryEntry) : null;
}

/**
 * Add or edit one batch: quantity + expiration date + storage location.
 * Moving to the freezer hands off to FreezeDialog (date frozen + food type).
 */
export function BatchDialog({
  item,
  subcategoryName,
  batch,
  open,
  onOpenChange,
  onSaved,
  onRemoved,
}: BatchDialogProps) {
  const name = item.name;
  const editing = batch ?? null;
  const wasFrozen = editing?.location === "freezer";

  // Adding new batches counts packs for a pack item (the server scales to
  // pieces); editing stores raw piece counts, since an opened pack is not a
  // whole number of packs.
  const qtyScale: QtyScale | undefined =
    editing || item.pack_size == null || item.pack_size <= 1
      ? undefined
      : {
          noun: "pack",
          piecesPerUnit: item.pack_size,
          pieceNoun: packUnitLabel(item),
        };

  const [entries, setEntries] = useState<ExpirationEntryValue[]>(() => [
    newExpirationEntry(
      editing?.expiration_date ?? null,
      editing ? String(editing.quantity) : "",
      editing?.expiration_month_only ?? false,
    ),
  ]);
  const [location, setLocation] = useState<Location>(editing?.location ?? "pantry");
  const [unit, setUnit] = useState(editing?.unit ?? item.unit ?? "");
  const [packageQty, setPackageQty] = useState(
    editing?.package_quantity != null ? String(editing.package_quantity) : "",
  );
  const [packageUnit, setPackageUnit] = useState(editing?.package_unit ?? "");
  const [trackBy, setTrackBy] = useState<"count" | "weight">(() => {
    const u = (editing?.unit ?? item.unit ?? "").trim().toLowerCase();
    if (["lb", "lbs", "oz", "ounce", "ounces", "g", "gram", "grams", "kg"].includes(u)) return "weight";
    return "count";
  });
  // Editing touches one batch; the freezer flow hands off per batch too.
  const single = Boolean(editing) || location === "freezer";
  const [busy, setBusy] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [freezeRow, setFreezeRow] = useState<InventoryEntry | null>(null);

  const freezerBatch = wasFrozen ? editing : null;
  const unitFix = suggestQtyUnitFix(unit);
  const fixedSize = isFixedSizeUnit(unit);
  const pkgInfo = formatPackageInfo(
    packageQty.trim() === "" ? null : Number(packageQty),
    packageUnit,
    unit,
  );

  function handOffToFreeze(row: InventoryEntry, replacedId?: string) {
    onSaved(row, replacedId);
    setFreezeRow(row);
  }

  async function confirm() {
    const batches = entriesToBatches(single ? entries.slice(0, 1) : entries);
    if (batches.length === 0) {
      toast.error("Enter a quantity");
      return;
    }
    setBusy(true);

    const wantsFreezer = location === "freezer" && !wasFrozen;
    const unitValue = unit.trim() || null;
    const packageQuantityValue =
      !fixedSize && packageQty.trim() !== "" ? Number(packageQty) : null;
    const packageUnitValue = !fixedSize ? (packageUnit.trim() || null) : null;
    if (packageQuantityValue != null && (!Number.isFinite(packageQuantityValue) || packageQuantityValue < 0)) {
      toast.error("Package amount must be a number");
      setBusy(false);
      return;
    }

    if (editing) {
      const batch = batches[0];
      const result = await updateInventory({
        inventoryId: editing.id,
        quantity: batch.quantity,
        expirationDate: batch.expirationDate,
        expirationMonthOnly: batch.expirationMonthOnly,
        location,
        unit: unitValue,
        packageQuantity: packageQuantityValue,
        packageUnit: packageUnitValue,
      });
      setBusy(false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const row = asEntry(result.data.inventory);
      if (!row) {
        toast.error("Could not save batch");
        return;
      }
      if (wantsFreezer) {
        handOffToFreeze(row, editing.id);
        return;
      }
      const merged = row.id !== editing.id;
      onSaved(row, editing.id);
      onOpenChange(false);
      toast.success(merged ? `Merged into an existing ${name} batch` : "Batch saved");
      return;
    }

    const result = await addToInventory({
      itemId: item.id,
      name: item.name,
      location,
      batches,
      unit: unitValue ?? item.unit ?? undefined,
      packageQuantity: packageQuantityValue,
      packageUnit: packageUnitValue,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    if (wantsFreezer) {
      const row = asEntry(result.data.inventory);
      if (!row) {
        toast.error("Could not add batch");
        return;
      }
      handOffToFreeze(row);
      return;
    }

    const rows = result.data.inventories
      .map(asEntry)
      .filter((row): row is InventoryEntry => row != null);
    if (rows.length === 0) {
      toast.error("Could not add batch");
      return;
    }
    for (const row of rows) onSaved(row);
    onOpenChange(false);
    toast.success(`Batch added to ${locationLabel(location)}`);
  }

  async function removeBatch() {
    if (!editing) return;
    const snapshot = toBatchSnapshot(editing);
    setBusy(true);
    const result = await deleteInventory(editing.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onRemoved?.(editing.id);
    onOpenChange(false);
    toast.success("Batch removed", {
      action: {
        label: "Undo",
        onClick: () => void restoreBatches({ snapshots: [snapshot] }),
      },
      duration: 8000,
    });
  }

  return (
    <>
      <Dialog open={open && !freezeRow} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${name} batch` : `Add ${name} batch`}</DialogTitle>
            <DialogDescription>
              {editing
                ? `Quantities and dates are tracked per batch — this edit only touches the batch in ${locationLabel(editing.location)}.`
                : qtyScale
                  ? `Entries count packs — 1 pack = ${qtyScale.piecesPerUnit} ${qtyScale.pieceNoun}. Each batch keeps its own quantity, date, and storage history.`
                  : "Each batch keeps its own quantity, date, and storage history."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <ExpirationEntries
              entries={single ? entries.slice(0, 1) : entries}
              onChange={setEntries}
              single={single}
              qtyScale={qtyScale}
              labelInfo={
                freezerBatch
                  ? "Refrigerated date — kept while frozen; the quality date governs."
                  : undefined
              }
            />

            <div className="space-y-2">
              <Label>Track by</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["count", "weight"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setTrackBy(option);
                      const normalized = unit.trim().toLowerCase().replace(/\.$/, "");
                      const weightUnits = new Set(["oz", "ounce", "ounces", "lb", "lbs", "pound", "pounds", "g", "gr", "gram", "grams", "kg", "kgs"]);
                      const countUnits = new Set(["ea", "each", "ct", "count", "piece", "pieces", "pc", "pcs", "item", "items"]);
                      const isWeight = weightUnits.has(normalized) || /^(\d+(?:\.\d+)?)\s*(oz|ounce|ounces|lb|lbs|pound|pounds|g|gr|gram|grams|kg|kgs|fl\s*oz|ml|l)\.?$/.test(normalized);
                      const isCount = countUnits.has(normalized);
                      if (option === "count") {
                        if (!normalized || isWeight) setUnit("ea");
                      } else {
                        if (!normalized || isCount) setUnit("lb");
                      }
                    }}
                    className={cn(
                      "rounded-md border px-3 py-2 text-sm font-semibold transition-colors",
                      trackBy === option
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {option === "count" ? "Count" : "Weight"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="batch-unit">{trackBy === "weight" ? "Unit (for recipe math)" : "Unit (for recipe math)"}</Label>
              <Input
                id="batch-unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                placeholder={trackBy === "count" ? "ea, bunch, bag…" : "lb, oz, kg…"}
              />
              <p className="text-xs text-muted-foreground">
                {trackBy === "weight"
                  ? "What kind (lb, oz…). Put the number in Quantity, not here."
                  : "What kind (ea, bunch, eggs…). Put the number in Quantity, not here."}
              </p>
              {unitFix ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-200">
                  <span>
                    Looks like <span className="font-semibold">{unitFix.quantity} {unitFix.unit}</span> — move {unitFix.quantity} to Quantity?
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-xs"
                    onClick={() => {
                      setEntries((current) => {
                        if (current.length === 0) return current;
                        const [first, ...rest] = current;
                        return [{ ...first, quantity: String(unitFix.quantity) }, ...rest];
                      });
                      setUnit(unitFix.unit);
                    }}
                  >
                    Fix
                  </Button>
                </div>
              ) : null}
            </div>

            {!fixedSize ? (
              <div className="space-y-2">
                <Label>
                  {trackBy === "weight" ? "Approximate count (optional)" : "Package size/weight (optional)"}
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    inputMode="decimal"
                    value={packageQty}
                    onChange={(event) => setPackageQty(event.target.value)}
                    placeholder={trackBy === "weight" ? "12" : "5"}
                    aria-label="Package amount"
                  />
                  <Input
                    value={packageUnit}
                    onChange={(event) => setPackageUnit(event.target.value)}
                    placeholder={trackBy === "weight" ? "ea" : "lb"}
                    aria-label="Package unit"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  For your reference only. Recipe math uses Quantity + Unit above.
                  {pkgInfo ? ` Will show as “${pkgInfo}”.` : ""}
                </p>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label>Location</Label>
              <div className="grid grid-cols-3 gap-2">
                {LOCATIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLocation(option.value)}
                    className={cn(
                      "rounded-md border px-3 py-2 text-sm font-semibold transition-colors",
                      location === option.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {freezerBatch ? (
              <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
                <p className="text-sm font-semibold">
                  {freezerBatch.frozen_at
                    ? `❄️ Frozen on ${parseDate(freezerBatch.frozen_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}`
                    : freezerBatch.purchased_frozen
                      ? "❄️ Purchased frozen — original date unknown"
                      : "❄️ Frozen — date not tracked"}
                </p>
                <p className="text-sm">
                  {freezerBatch.freezer_quality_date
                    ? formatFreezerQuality(freezerBatch.freezer_quality_date)
                    : "No quality date tracked"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Refrigerated date:{" "}
                  {freezerBatch.expiration_date
                    ? formatExpiry(freezerBatch.expiration_date, {
                        monthOnly: freezerBatch.expiration_month_only,
                      })
                    : "none"}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFreezeRow(freezerBatch)}
                >
                  Edit freezer details
                </Button>
              </div>
            ) : null}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            {editing ? (
              <Button
                variant="outline"
                className="h-7 text-xs text-destructive sm:h-8 sm:text-sm"
                onClick={() => setRemoveOpen(true)}
              >
                <Trash2 /> Remove
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              className="h-11 sm:h-8"
              onClick={() => void confirm()}
              disabled={busy}
            >
              {busy ? "Saving…" : editing ? "Save" : "Add batch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {freezeRow ? (
        <FreezeDialog
          inventory={freezeRow}
          subcategoryName={subcategoryName ?? null}
          open
          onOpenChange={(open) => {
            if (!open) {
              setFreezeRow(null);
              onOpenChange(false);
            }
          }}
          onSaved={(row) => {
            const entry = asEntry(row);
            if (entry) onSaved(entry, entry.id);
            setFreezeRow(null);
            onOpenChange(false);
          }}
        />
      ) : null}

      {editing ? (
        <ConfirmDialog
          open={removeOpen}
          onOpenChange={setRemoveOpen}
          title={`Remove this ${name} batch?`}
          description={`${editing.quantity} in ${locationLabel(editing.location)}${
            editing.expiration_date
              ? ` · ${formatExpiry(editing.expiration_date, {
                  monthOnly: editing.expiration_month_only,
                })}`
              : ""
          } will be removed. The catalog item stays.`}
          confirmLabel="Remove"
          destructive
          onConfirm={removeBatch}
        />
      ) : null}
    </>
  );
}
