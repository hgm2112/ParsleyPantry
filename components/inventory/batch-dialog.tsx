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
import { formatPackageInfo, isFixedSizeUnit, normalizeUnitText, packUnitLabel, suggestQtyUnitFix } from "@/lib/stock";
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

  const [quantity, setQuantity] = useState(editing ? String(editing.quantity) : "1");
  const [entries, setEntries] = useState<ExpirationEntryValue[]>(() => [
    newExpirationEntry(
      editing?.expiration_date ?? null,
      editing ? String(editing.quantity) : "1",
      editing?.expiration_month_only ?? false,
    ),
  ]);
  const [location, setLocation] = useState<Location>(editing?.location ?? "pantry");
  const [unit, setUnit] = useState(normalizeUnitText(editing?.unit ?? item.unit ?? ""));
  const [packageQty, setPackageQty] = useState(
    editing?.package_quantity != null ? String(editing.package_quantity) : "",
  );
  const [packageUnit, setPackageUnit] = useState(editing?.package_unit ?? "");
  // Editing touches one batch; the freezer flow hands off per batch too.
  const single = Boolean(editing) || location === "freezer";
  const [busy, setBusy] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [freezeRow, setFreezeRow] = useState<InventoryEntry | null>(null);

  const freezerBatch = wasFrozen ? editing : null;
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
    const unitFixOnSave = suggestQtyUnitFix(unit);
    const effectiveQty = unitFixOnSave
      ? (Number.isFinite(Number(quantity)) && Number(quantity) > 0 ? Number(quantity) : 1) * unitFixOnSave.quantity
      : Number(quantity);
    const effectiveUnit = unitFixOnSave ? unitFixOnSave.unit : unit;
    if (unitFixOnSave) {
      setQuantity(String(effectiveQty));
      setUnit(effectiveUnit);
    }

    let batches: { quantity: number; expirationDate: string | null; expirationMonthOnly: boolean }[];
    if (single || entries.length <= 1) {
      if (!Number.isFinite(effectiveQty) || effectiveQty <= 0) {
        toast.error("Enter a quantity");
        return;
      }
      const e = entries[0];
      batches = [{ quantity: effectiveQty, expirationDate: e?.date ?? null, expirationMonthOnly: e?.monthOnly === true }];
    } else {
      batches = entriesToBatches(entries);
      if (batches.length === 0) {
        toast.error("Enter a quantity for at least one date");
        return;
      }
    }
    setBusy(true);

    const wantsFreezer = location === "freezer" && !wasFrozen;
    const unitValue = effectiveUnit.trim() || null;
    const fixedSizeForSave = isFixedSizeUnit(effectiveUnit);
    const packageQuantityValue =
      !fixedSizeForSave && packageQty.trim() !== "" ? Number(packageQty) : null;
    const packageUnitValue = !fixedSizeForSave ? (packageUnit.trim() || null) : null;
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
            <div className="space-y-2">
              <Label>How much do you have?</Label>
              <div className="grid grid-cols-[1fr_2fr] gap-3">
                <div className="space-y-1">
                  <Label htmlFor="batch-qty" className="text-xs text-muted-foreground">Quantity</Label>
                  <Input
                    id="batch-qty"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    onBlur={() => {
                      const fix = suggestQtyUnitFix(unit);
                      if (!fix) return;
                      const base = Number(quantity);
                      const multiplier = Number.isFinite(base) && base > 0 ? base : 1;
                      setQuantity(String(multiplier * fix.quantity));
                      setUnit(fix.unit);
                    }}
                    className="h-11 text-center text-2xl font-extrabold"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="batch-unit" className="text-xs text-muted-foreground">Unit</Label>
                  <Input
                    id="batch-unit"
                    value={unit}
                    onChange={(event) => setUnit(event.target.value)}
                    onBlur={() => {
                      const fix = suggestQtyUnitFix(unit);
                      if (!fix) return;
                      const base = Number(quantity);
                      const multiplier = Number.isFinite(base) && base > 0 ? base : 1;
                      setQuantity(String(multiplier * fix.quantity));
                      setUnit(fix.unit);
                    }}
                    placeholder="ea, 16 oz can, 6 oz tub…"
                    className="h-11"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Package size/weight (optional)</Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  inputMode="decimal"
                  value={packageQty}
                  onChange={(event) => setPackageQty(event.target.value)}
                  placeholder="5"
                  aria-label="Package amount"
                  className="h-11"
                />
                <Input
                  value={packageUnit}
                  onChange={(event) => setPackageUnit(event.target.value)}
                  placeholder="lb"
                  aria-label="Package unit"
                  className="h-11"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                For your reference only. Recipe math uses Quantity + Unit above.
                {pkgInfo ? ` Will show as “${pkgInfo}”.` : ""}
              </p>
            </div>

            <ExpirationEntries
              label="Expiration Date"
              entries={single ? entries.slice(0, 1) : entries}
              onChange={(next) => {
                if (entries.length === 1 && next.length > 1) {
                  const top = quantity.trim() || "1";
                  setEntries(
                    next.map((entry, index) =>
                      index === 0 && (!entry.quantity || entry.quantity === "1")
                        ? { ...entry, quantity: top }
                        : entry,
                    ),
                  );
                  return;
                }
                setEntries(next);
              }}
              single={single}
              hideQtyWhenSingle
              showTotal={!single && entries.length > 1}
              qtyScale={qtyScale}
              labelInfo={
                freezerBatch
                  ? "Refrigerated date — kept while frozen; the quality date governs."
                  : undefined
              }
            />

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
