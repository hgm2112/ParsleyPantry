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
import { mergeCatalogItems, moveBarcodeToItem, updateCatalogItem, type CatalogItem } from "@/app/(app)/inventory/items/actions";
import type { Location } from "@/lib/types";

const LOCATIONS: { value: Location; label: string }[] = [
  { value: "pantry", label: "Pantry" },
  { value: "fridge", label: "Fridge" },
  { value: "freezer", label: "Freezer" },
];

function formatStockLabel(total: number, unit: string | null): string {
  const n = Number(total);
  const rounded = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
  const u = unit?.trim();
  return u ? `${rounded} ${u}` : rounded;
}

export function ItemsCatalog({ items: initial }: { items: CatalogItem[] }) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<CatalogItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const hay = [item.name, item.brand ?? "", item.barcode ?? "", item.canonical_name ?? ""].join(" ").toLowerCase();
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
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, brand, barcode…" className="pl-9 pr-9" />
        {query ? (
          <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setQuery("")} aria-label="Clear search">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">{filtered.length} item{filtered.length === 1 ? "" : "s"}</p>

      <div className="space-y-2">
        {filtered.map((item) => (
          <button key={item.id} type="button" onClick={() => setEditing(item)} className="flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-accent/40">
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
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No items found.</div>
        ) : null}
      </div>

      {editing ? (
        <EditItemDialog
          key={editing.id}
          item={editing}
          allItems={items}
          onClose={() => setEditing(null)}
          onSaved={(next) => { upsert(next); setEditing(next); }}
          onMerged={(keptId, mergedId) => {
            setItems((prev) => prev.filter((it) => it.id !== mergedId));
            setEditing(null);
            toast.success("Items merged");
          }}
        />
      ) : null}
    </div>
  );
}

function EditItemDialog({
  item,
  allItems,
  onClose,
  onSaved,
  onMerged,
}: {
  item: CatalogItem;
  allItems: CatalogItem[];
  onClose: () => void;
  onSaved: (item: CatalogItem) => void;
  onMerged: (keptId: string, mergedId: string) => void;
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
  const [mergeOpen, setMergeOpen] = useState(false);

  function save(moveBarcode = false) {
    startTransition(async () => {
      if (moveBarcode && barcode.trim()) {
        const moved = await moveBarcodeToItem({ barcode: barcode.trim(), targetItemId: item.id });
        if (!moved.ok) { toast.error(moved.error); return; }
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
        if (m && barcode.trim()) { setConflictName(m[1] ?? "another item"); setMoveOpen(true); return; }
        toast.error(result.error); return;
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
                <Select value={defaultLocation} onValueChange={(v) => { if (v) setDefaultLocation(v as Location); }}>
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
                Currently in stock: {formatStockLabel(item.total_quantity, item.stock_unit)} · {item.batch_count} batch{item.batch_count === 1 ? "" : "es"}. <Link className="underline underline-offset-2" href={`/inventory/${item.id}`}>Open stock detail</Link>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Not currently in stock.</p>
            )}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="outline" onClick={() => setMergeOpen(true)} disabled={isPending}>Merge duplicate…</Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>Cancel</Button>
              <Button type="button" onClick={() => save(false)} disabled={isPending || !name.trim()}>{isPending ? "Saving..." : "Save"}</Button>
            </div>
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

      {mergeOpen ? (
        <MergeDialog
          item={item}
          allItems={allItems}
          onClose={() => setMergeOpen(false)}
          onMerged={onMerged}
        />
      ) : null}
    </>
  );
}

function MergeDialog({
  item,
  allItems,
  onClose,
  onMerged,
}: {
  item: CatalogItem;
  allItems: CatalogItem[];
  onClose: () => void;
  onMerged: (keptId: string, mergedId: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [otherId, setOtherId] = useState<string>("");
  const [keepId, setKeepId] = useState<string>(item.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const others = allItems.filter((it) => it.id !== item.id);
  const other = others.find((it) => it.id === otherId) ?? null;
  const kept = keepId === item.id ? item : other;
  const dupe = keepId === item.id ? other : item;

  const [finalName, setFinalName] = useState(item.name);
  const [finalBrand, setFinalBrand] = useState(item.brand ?? "");
  const [finalBarcode, setFinalBarcode] = useState(item.barcode ?? "");
  const [finalCanonicalName, setFinalCanonicalName] = useState(item.canonical_name ?? "");
  const [finalLocation, setFinalLocation] = useState<Location>(item.default_location);
  const [finalUnit, setFinalUnit] = useState(item.unit ?? "");
  const [finalPackSize, setFinalPackSize] = useState(item.pack_size ? String(item.pack_size) : "");
  const [finalPackUnit, setFinalPackUnit] = useState(item.pack_unit ?? "");
  const [finalLowThreshold, setFinalLowThreshold] = useState(item.low_threshold != null ? String(item.low_threshold) : "");
  const [finalAutoRestock, setFinalAutoRestock] = useState(item.auto_restock);

  function pickOther(id: string) {
    setOtherId(id);
    const o = others.find((it) => it.id === id);
    if (!o) return;
    // Default: keep the one with stock/batches.
    const keep = (o.batch_count > item.batch_count) ? o.id : item.id;
    setKeepId(keep);
    const k = keep === item.id ? item : o;
    const d = keep === item.id ? o : item;
    setFinalName(k.name);
    setFinalBrand(k.brand ?? d.brand ?? "");
    setFinalBarcode(k.barcode ?? d.barcode ?? "");
    setFinalCanonicalName(k.canonical_name ?? d.canonical_name ?? "");
    setFinalLocation(k.default_location);
    setFinalUnit(k.unit ?? d.unit ?? "");
    setFinalPackSize((k.pack_size ?? d.pack_size) ? String(k.pack_size ?? d.pack_size) : "");
    setFinalPackUnit(k.pack_unit ?? d.pack_unit ?? "");
    setFinalLowThreshold(k.low_threshold != null ? String(k.low_threshold) : d.low_threshold != null ? String(d.low_threshold) : "");
    setFinalAutoRestock(k.auto_restock || d.auto_restock);
  }

  function swapKeep() {
    if (!other) return;
    const nextKeep = keepId === item.id ? other.id : item.id;
    setKeepId(nextKeep);
    const k = nextKeep === item.id ? item : other;
    const d = nextKeep === item.id ? other : item;
    setFinalName(k.name);
    setFinalBrand(k.brand ?? d.brand ?? "");
    setFinalBarcode(k.barcode ?? d.barcode ?? "");
    setFinalCanonicalName(k.canonical_name ?? d.canonical_name ?? "");
    setFinalLocation(k.default_location);
    setFinalUnit(k.unit ?? d.unit ?? "");
    setFinalPackSize((k.pack_size ?? d.pack_size) ? String(k.pack_size ?? d.pack_size) : "");
    setFinalPackUnit(k.pack_unit ?? d.pack_unit ?? "");
    setFinalLowThreshold(k.low_threshold != null ? String(k.low_threshold) : d.low_threshold != null ? String(d.low_threshold) : "");
    setFinalAutoRestock(k.auto_restock || d.auto_restock);
  }

  async function doMerge() {
    if (!other || !kept || !dupe) return;
    const result = await mergeCatalogItems({
      sourceItemId: dupe.id,
      targetItemId: kept.id,
      finalName,
      finalBrand: finalBrand || null,
      finalBarcode: finalBarcode || null,
      finalCanonicalName: finalCanonicalName || null,
      finalDefaultLocation: finalLocation,
      finalUnit: finalUnit || null,
      finalPackSize: finalPackSize ? Number(finalPackSize) : null,
      finalPackUnit: finalPackUnit || null,
      finalLowThreshold: finalLowThreshold ? Number(finalLowThreshold) : null,
      finalAutoRestock,
    });
    if (!result.ok) { toast.error(result.error); return; }
    onMerged(result.data.keptId, result.data.mergedId);
    onClose();
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Merge duplicate items</DialogTitle>
            <DialogDescription>
              This combines two items into one. The duplicate will be hidden (soft-merged), not permanently deleted. You’ll review and confirm before anything changes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Duplicate to merge with</Label>
              <select
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={otherId}
                onChange={(e) => pickOther(e.target.value)}
              >
                <option value="">Select an item…</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.barcode ? ` (${o.barcode})` : ""}{o.batch_count > 0 ? ` — ${o.batch_count} batch(es)` : ""}
                  </option>
                ))}
              </select>
            </div>

            {other && kept && dupe ? (
              <>
                <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                  <p><span className="font-medium">Keep:</span> {kept.name}{kept.barcode ? ` · ${kept.barcode}` : ""}</p>
                  <p><span className="font-medium">Merge/hide duplicate:</span> {dupe.name}{dupe.barcode ? ` · ${dupe.barcode}` : ""}</p>
                  <Button type="button" variant="ghost" size="sm" className="mt-2 h-7 px-2 text-xs" onClick={swapKeep}>Swap kept/duplicate</Button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>Final name</Label><Input value={finalName} onChange={(e) => setFinalName(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Final brand</Label><Input value={finalBrand} onChange={(e) => setFinalBrand(e.target.value)} placeholder="Optional" /></div>
                  <div className="space-y-1.5"><Label>Final barcode</Label><Input value={finalBarcode} onChange={(e) => setFinalBarcode(e.target.value)} placeholder="Optional" /></div>
                  <div className="space-y-1.5"><Label>Matches recipes as</Label><Input value={finalCanonicalName} onChange={(e) => setFinalCanonicalName(e.target.value)} placeholder="Optional" /></div>
                  <div className="space-y-1.5">
                    <Label>Default location</Label>
                    <Select value={finalLocation} onValueChange={(v) => { if (v) setFinalLocation(v as Location); }}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{LOCATIONS.map((loc) => <SelectItem key={loc.value} value={loc.value}>{loc.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Unit</Label><Input value={finalUnit} onChange={(e) => setFinalUnit(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Pieces per pack</Label><Input type="number" min={2} step={1} value={finalPackSize} onChange={(e) => setFinalPackSize(e.target.value)} placeholder="Optional" /></div>
                  <div className="space-y-1.5"><Label>Piece name</Label><Input value={finalPackUnit} onChange={(e) => setFinalPackUnit(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Low-stock threshold</Label><Input type="number" min={0} step="any" value={finalLowThreshold} onChange={(e) => setFinalLowThreshold(e.target.value)} placeholder="Optional" /></div>
                  <div className="flex items-end gap-2 pb-2"><Checkbox checked={finalAutoRestock} onCheckedChange={(v) => setFinalAutoRestock(v === true)} /><Label className="font-normal">Auto-add to grocery when low</Label></div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="font-medium">What will happen</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>Stock/batches, shopping-list links, stock holds, store memory, and product preferences will be moved to the kept item.</li>
                    <li>The duplicate item will be hidden as merged (soft-merged, not permanently deleted).</li>
                    <li>No other items will be changed except references pointing to the duplicate.</li>
                    <li><span className="font-medium">Only merge true duplicates.</span> Don’t merge different pack sizes/SKUs (like a 12-pack and a 24-pack). Those should stay separate items and can share the same “Matches recipes as” name.</li>
                  </ul>
                </div>
              </>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>Cancel</Button>
            <Button type="button" onClick={() => setConfirmOpen(true)} disabled={isPending || !other || !finalName.trim()}>
              Review merge…
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm merge?"
        description={kept && dupe ? `Keep "${finalName.trim() || kept.name}" and merge/hide "${dupe.name}". Stock, shopping links, store memory, and preferences will be moved to the kept item. The duplicate will be hidden (soft-merged).` : "Select two items first."}
        confirmLabel={isPending ? "Merging..." : "Yes, merge these items"}
        onConfirm={doMerge}
      />
    </>
  );
}
