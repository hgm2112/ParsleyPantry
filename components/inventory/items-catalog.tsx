"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Barcode, Package, Pencil, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { moveBarcodeToItem, updateCatalogItem, type CatalogItem } from "@/app/(app)/inventory/items/actions";
import type { Location } from "@/lib/types";


function formatStockLabel(total: number, unit: string | null): string {
  const n = Number(total);
  const rounded = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
  const u = unit?.trim();
  return u ? `${rounded} ${u}` : rounded;
}
const LOCATIONS: { value: Location; label: string }[] = [
  { value: "pantry", label: "Pantry" },
  { value: "fridge", label: "Fridge" },
  { value: "freezer", label: "Freezer" },
];

export function ItemsCatalog({ items: initial }: { items: CatalogItem[] }) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<CatalogItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = [item.name, item.brand ?? "", item.barcode ?? "", item.canonical_name ?? ""]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  function upsert(next: CatalogItem) {
    setItems((prev) => prev.map((it) => (it.id === next.id ? next : it)).sort((a, b) => a.name.localeCompare(b.name)));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" render={<Link href="/inventory" />} aria-label="Back to inventory">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Items</h1>
          <p className="text-sm text-muted-foreground">Items you scanned, stocked, or added to your list.</p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, brand, barcode…"
          className="pl-9 pr-9"
        />
        {query ? (
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            onClick={() => setQuery("")}
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">{filtered.length} item{filtered.length === 1 ? "" : "s"}</p>

      <div className="space-y-2">
        {filtered.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setEditing(item)}
            className="flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-accent/40"
          >
            <div className="mt-0.5 rounded-md bg-muted p-2 text-muted-foreground">
              {item.barcode ? <Barcode className="h-4 w-4" /> : <Package className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.brand ? item.brand : "No brand"}
                    {item.barcode ? ` · ${item.barcode}` : " · No barcode"}
                  </p>
                </div>
                <Pencil className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {item.canonical_name ? (
                  <span className="text-xs text-muted-foreground">Matches: <span className="font-medium text-foreground/80">{item.canonical_name}</span></span>
                ) : (
                  <span className="text-xs text-muted-foreground">No recipe match</span>
                )}
                {item.batch_count > 0 ? (
                  <Badge className="border-emerald-200 bg-emerald-50 font-normal text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                    {formatStockLabel(item.total_quantity, item.stock_unit)} in stock
                  </Badge>
                ) : (
                  <Badge variant="outline" className="font-normal text-muted-foreground">Not in stock</Badge>
                )}
                {item.batch_count > 0 ? (
                  <span className="text-xs text-muted-foreground">{item.batch_count} batch{item.batch_count === 1 ? "" : "es"}</span>
                ) : null}
              </div>
            </div>
          </button>
        ))}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            No items found.
          </div>
        ) : null}
      </div>

      {editing ? (
        <EditItemDialog
          key={editing.id}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            upsert(next);
            setEditing(next);
          }}
        />
      ) : null}
    </div>
  );
}

function EditItemDialog({
  item,
  onClose,
  onSaved,
}: {
  item: CatalogItem;
  onClose: () => void;
  onSaved: (item: CatalogItem) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(item.name);
  const [brand, setBrand] = useState(item.brand ?? "");
  const [barcode, setBarcode] = useState(item.barcode ?? "");
  const [canonicalName, setCanonicalName] = useState(item.canonical_name ?? "");
  const [defaultLocation, setDefaultLocation] = useState<Location>(item.default_location);
  const [unit, setUnit] = useState(item.unit ?? "");
  const [packSize, setPackSize] = useState(item.pack_size ? String(item.pack_size) : "");
  const [packUnit, setPackUnit] = useState(item.pack_unit ?? "");
  const [lowThreshold, setLowThreshold] = useState(item.low_threshold != null ? String(item.low_threshold) : "");
  const [autoRestock, setAutoRestock] = useState(item.auto_restock);
  const [moveOpen, setMoveOpen] = useState(false);
  const [conflictName, setConflictName] = useState<string | null>(null);

  function save(moveBarcode = false) {
    startTransition(async () => {
      if (moveBarcode && barcode.trim()) {
        const moved = await moveBarcodeToItem({ barcode: barcode.trim(), targetItemId: item.id });
        if (!moved.ok) {
          toast.error(moved.error);
          return;
        }
      }
      const result = await updateCatalogItem({
        itemId: item.id,
        name,
        brand: brand || null,
        barcode: barcode.trim() || null,
        canonicalName: canonicalName || null,
        defaultLocation,
        unit: unit || null,
        packSize: packSize ? Number(packSize) : null,
        packUnit: packUnit || null,
        lowThreshold: lowThreshold ? Number(lowThreshold) : null,
        autoRestock,
      });
      if (!result.ok) {
        const m = result.error.match(/already linked to "(.+)"/);
        if (m && barcode.trim()) {
          setConflictName(m[1] ?? "another item");
          setMoveOpen(true);
          return;
        }
        toast.error(result.error);
        return;
      }
      toast.success("Item saved");
      onSaved({ ...item, ...result.data.item, canonical_name: canonicalName.trim() || null });
      onClose();
    });
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit item</DialogTitle>
            <DialogDescription>Changes here update this saved item. Nothing is deleted.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="item-name">Name</Label>
              <Input id="item-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-brand">Brand</Label>
              <Input id="item-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-barcode">Barcode</Label>
              <Input id="item-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="item-canonical">Matches recipes as</Label>
              <Input id="item-canonical" value={canonicalName} onChange={(e) => setCanonicalName(e.target.value)} placeholder="e.g. pop, ground beef" />
              <p className="text-xs text-muted-foreground">The generic name recipes use. Leave blank to keep it separate.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default location</Label>
                <Select value={defaultLocation} onValueChange={(v) => setDefaultLocation(v as Location)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LOCATIONS.map((loc) => <SelectItem key={loc.value} value={loc.value}>{loc.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="item-unit">Unit</Label>
                <Input id="item-unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="cans, oz, lb" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="item-pack-size">Pieces per pack</Label>
                <Input id="item-pack-size" type="number" min={2} step={1} value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="Optional" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="item-pack-unit">Piece name</Label>
                <Input id="item-pack-unit" value={packUnit} onChange={(e) => setPackUnit(e.target.value)} placeholder="cans, eggs" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="item-low">Low-stock threshold</Label>
                <Input id="item-low" type="number" min={0} step="any" value={lowThreshold} onChange={(e) => setLowThreshold(e.target.value)} placeholder="Optional" />
              </div>
              <div className="flex items-end gap-2 pb-2">
                <Checkbox id="item-restock" checked={autoRestock} onCheckedChange={(v) => setAutoRestock(v === true)} />
                <Label htmlFor="item-restock" className="font-normal">Auto-add to grocery when low</Label>
              </div>
            </div>

            {item.batch_count > 0 ? (
              <p className="text-xs text-muted-foreground">
                Currently in stock: {item.batch_count} batch{item.batch_count === 1 ? "" : "es"}. <Link className="underline underline-offset-2" href={`/inventory/${item.id}`}>Open stock detail</Link>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Not currently in stock.</p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>Cancel</Button>
            <Button type="button" onClick={() => save(false)} disabled={isPending || !name.trim()}>
              {isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        title="Move barcode?"
        description={`This barcode is already linked to "${conflictName ?? "another item"}". If you move it, that other item will no longer have this barcode. This item will get it instead.`}
        confirmLabel="Move barcode"
        onConfirm={() => save(true)}
      />
    </>
  );
}
