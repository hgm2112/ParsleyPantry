"use client";

import { useEffect, useMemo, useRef, useState, use } from "react";
import { io } from "next/cache";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Plus,
  ScanBarcode,
  Search,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { ScanSheet } from "@/components/scan-sheet";
import {
  ExpirationEntries,
  FreezerFields,
  LocationPicker,
  defaultFreezeValue,
  entriesToBatches,
  freezeInputFor,
  newExpirationEntry,
  type ExpirationEntryValue,
  type FreezeValue,
} from "@/components/inventory/entry-fields";
import type { OffProduct } from "@/lib/off";
import {
  addToInventory,
  listCanonicalCandidates,
  resolveBarcode,
  searchCatalog,
  type CanonicalCandidateView,
} from "@/app/(app)/inventory/actions";
import {
  brandTokenList,
  matchCanonical,
  type CanonicalCandidate,
} from "@/lib/canonical";
import {
  FREEZER_UNKNOWN_KEY,
  foodTypeByKey,
  guessFreezerFoodType,
} from "@/lib/freezer";
import { formatPackageInfo, isFixedSizeUnit, normalizeUnitText, parsePackCountText, parseWeightOnlyUnit, suggestQtyUnitFix } from "@/lib/stock";
import { cn } from "@/lib/utils";
import type { ItemRow, Location, SubcategoryRow } from "@/lib/types";

type Props = {
  subcategories: SubcategoryRow[];
  defaultLocation: Location;
  initialBarcode: string | null;
  /**
   * Existing catalog item to prefill when opening the form from search. This
   * reuses the existing item record instead of a barcode lookup.
   */
  initialItem?: ItemRow | null;
  /**
   * Changes when a *new* scan should re-run the lookup even if this route
   * instance survived navigation (Next keeps ~3 routes in <Activity>).
   */
  lookupKey?: string | null;
  returnTo?: string | null;
  onSaved?: (() => void) | null;
  onCancel?: (() => void) | null;
  onScanAgain?: (() => void) | null;
};

export function AddForm({
  subcategories,
  defaultLocation,
  initialBarcode,
  initialItem = null,
  lookupKey = null,
  returnTo = "/inventory",
  onSaved = null,
  onCancel = null,
  onScanAgain = null,
}: Props) {
  use(io());
  const router = useRouter();
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "/inventory";
  const [barcode, setBarcode] = useState(initialBarcode ?? "");
  const [selectedItem, setSelectedItem] = useState<ItemRow | null>(null);
  const [name, setName] = useState("");
  const [matches, setMatches] = useState<ItemRow[]>([]);
  const [quantity, setQuantity] = useState("1");
  const [entries, setEntries] = useState<ExpirationEntryValue[]>(() => [
    newExpirationEntry(null, "1"),
  ]);
  const [unit, setUnit] = useState("");
  const [packageQty, setPackageQty] = useState("");
  const [packageUnit, setPackageUnit] = useState("");
  const [prefillSource, setPrefillSource] = useState<
    { kind: "rule" | "history"; label: string } | { kind: "first" } | null
  >(null);
  const [packSize, setPackSize] = useState("");
  const [packUnit, setPackUnit] = useState("");
  const [packRuleEditing, setPackRuleEditing] = useState(false);
  const [location, setLocation] = useState<Location>(defaultLocation);
  const [freeze, setFreeze] = useState<FreezeValue>(defaultFreezeValue);
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [lowThreshold, setLowThreshold] = useState("");
  const [autoRestock, setAutoRestock] = useState(false);
  const [off, setOff] = useState<OffProduct | null>(null);
  const [scannedBrand, setScannedBrand] = useState<string | null>(null);
  const [canonicalName, setCanonicalName] = useState("");
  const [candidatePool, setCandidatePool] = useState<{
    items: CanonicalCandidateView[];
    recipeNames: string[];
  } | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [barcodeConflictName, setBarcodeConflictName] = useState<string | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  const busyRef = useRef(false);
  const lastLookupRef = useRef<string | null>(null);
  const canonicalTouchedRef = useRef(false);
  const foodTypeTouchedRef = useRef(false);
  // Async lookups resume after a re-render, so "did the user type this?" must
  // live in refs rather than the values captured by the current render.
  const nameDirtyRef = useRef(false);
  const unitDirtyRef = useRef(false);
  const packDirtyRef = useRef(false);

  const parsedPackSize = Math.round(Number(packSize));
  const packActive =
    Number.isFinite(parsedPackSize) &&
    parsedPackSize >= 2 &&
    packSize.trim() !== "";
  const packageInfoPreview = formatPackageInfo(
    packageQty.trim() === "" ? null : Number(packageQty),
    packageUnit,
    unit,
  );

  const initialItemId = initialItem?.id ?? null;

  // Prefill from an existing household catalog item (e.g. opened from search),
  // so it can be re-added without a barcode scan. applyItem() preserves the
  // saved name/unit/pack/category/brand and merge into the selected batch on save.
  useEffect(() => {
    if (initialItem) applyItem(initialItem);
    // Only prefill once per selected item; cleanup is harmless.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialItemId]);

  const lookupToken = initialBarcode ? `${initialBarcode}|${lookupKey ?? ""}` : null;

  useEffect(() => {
    if (!lookupToken || lastLookupRef.current === lookupToken) return;
    lastLookupRef.current = lookupToken;
    // A fresh scan — clear leftovers from any previous lookup so the form
    // only reflects what this barcode resolves to.
    setName("");
    setMatches([]);
    setSelectedItem(null);
    setOff(null); setScannedBrand(null);
    setCanonicalName("");
    canonicalTouchedRef.current = false;
    nameDirtyRef.current = false;
    setQuantity("1");
    setEntries([newExpirationEntry(null, "1")]);
    setPackageQty("");
    setPackageUnit("");
    setPrefillSource(null);
    setPackSize("");
    setPackUnit("");
    setPackRuleEditing(false);
    void lookupBarcode(initialBarcode ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupToken, initialBarcode]);

  // Prefill the freezer food type until the user picks one (or clears it).
  useEffect(() => {
    if (foodTypeTouchedRef.current) return;
    const saved = foodTypeByKey(selectedItem?.freezer_food_type);
    const guess = guessFreezerFoodType(name);
    setFreeze((current) => ({
      ...current,
      foodType: saved?.key ?? guess ?? FREEZER_UNKNOWN_KEY,
    }));
  }, [name, selectedItem]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const result = await listCanonicalCandidates();
      if (alive && result.ok) setCandidatePool(result.data);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Live detection: if a barcode is present but its owning item has a different name
  // than the one the user is typing, surface the conflict so they know to clear it.
  useEffect(() => {
    const code = barcode.trim();
    const current = name.trim();
    if (!code || !current || selectedItem) {
      setBarcodeConflictName(null);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const res = await resolveBarcode(code);
        if (res.ok && res.data.item) {
          const bcN = res.data.item.name.trim();
          if (bcN.toLowerCase() !== current.toLowerCase()) {
            setBarcodeConflictName(bcN);
          } else {
            setBarcodeConflictName(null);
          }
        } else {
          setBarcodeConflictName(null);
        }
      } catch {
        setBarcodeConflictName(null);
      }
    }, 250);
    return () => {
      window.clearTimeout(t);
    };
  }, [barcode, name, selectedItem]);

  const canonicalCandidates: CanonicalCandidate[] = useMemo(() => {
    if (!candidatePool) return [];
    return [
      ...candidatePool.items.map((item) => ({
        id: item.id,
        name: item.name,
        categoryId: item.categoryId,
        canonicalSafe: item.canonicalItemId == null,
      })),
      ...candidatePool.recipeNames.map((recipeName) => ({
        id: `recipe:${recipeName}`,
        name: recipeName,
        categoryId: null,
        canonicalSafe: true,
        virtual: true,
      })),
    ];
  }, [candidatePool]);

  const canonicalMatch = useMemo(() => {
    if (selectedItem || !candidatePool || name.trim().length < 2) return null;
    return matchCanonical(name, canonicalCandidates, {
      brandTokens: brandTokenList(off?.brands ?? null),
      categoryId: categoryId || null,
    });
  }, [selectedItem, candidatePool, canonicalCandidates, name, off, categoryId]);

  // Keep the suggested generic identity in sync until the user edits it.
  useEffect(() => {
    if (canonicalTouchedRef.current) return;
    const first =
      canonicalMatch?.status === "high" || canonicalMatch?.status === "suggested"
        ? canonicalMatch.candidates[0]
        : undefined;
    setCanonicalName(first?.name ?? "");
  }, [canonicalMatch]);

  const canonicalOptions = useMemo(() => {
    const matched = canonicalMatch?.candidates ?? [];
    const matchedIds = new Set(matched.map((entry) => entry.id));
    return [
      ...matched,
      ...canonicalCandidates
        .filter((entry) => !matchedIds.has(entry.id) && entry.canonicalSafe)
        .slice(0, 60),
    ].slice(0, 80);
  }, [canonicalMatch, canonicalCandidates]);

  const canonicalHint = (() => {
    if (selectedItem) return null;
    if (canonicalMatch?.status === "high") {
      return "Suggested match — confirm or change it.";
    }
    if (canonicalMatch?.status === "suggested") {
      return "Possible match — confirm or change it.";
    }
    if (canonicalMatch?.status === "ambiguous") {
      const names = canonicalMatch.candidates
        .slice(0, 3)
        .map((entry) => entry.name)
        .join(", ");
      return `Several possible matches (${names}) — pick one, or leave blank to keep it separate.`;
    }
    return "Optional — the generic ingredient recipes should match on.";
  })();

  function latestInventory(rows: { created_at: string; unit: string | null; package_quantity: number | null; package_unit: string | null }[]) {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))[0] ?? null;
  }

  function applyItem(item: ItemRow, scannedCode?: string) {
    setSelectedItem(item);
    setName(item.name);
    nameDirtyRef.current = false;
    setMatches([]);
    setCanonicalName("");
    canonicalTouchedRef.current = false;
    foodTypeTouchedRef.current = false;
    setBarcode(item.barcode ?? scannedCode?.trim() ?? "");
    setUnit(item.unit ?? "");
    unitDirtyRef.current = false;
    setPackSize(
      item.pack_size != null && item.pack_size > 1
        ? String(item.pack_size)
        : ""
    );
    setPackUnit(item.pack_unit ?? "");
    packDirtyRef.current = false;
    setCategoryId(item.category_id ?? "");
    setSubcategoryId(item.subcategory_id ?? "");
    setLowThreshold(item.low_threshold != null ? String(item.low_threshold) : "");
    setAutoRestock(item.auto_restock);
    setLocation(item.default_location);
    setOff(null); setScannedBrand(null);
  }

  function simplePieceName(value: string | null | undefined): string | null {
    const v = (value ?? "").trim();
    if (!v) return null;
    if (/\d/.test(v)) return null; // "16 oz can", "12 oz" etc.
    const lower = v.toLowerCase();
    const blocked = new Set(["oz","fl oz","lb","kg","g","ml","l","cl","pack","piece","pieces","each","ea","ct","count"]);
    if (blocked.has(lower)) return null;
    return v;
  }

  function prefillFromItem(
    item: ItemRow,
    inventory: { created_at: string; unit: string | null; package_quantity: number | null; package_unit: string | null }[],
    scannedCode?: string,
  ) {
    applyItem(item, scannedCode);
    setQuantity("1");
    setEntries([newExpirationEntry(null, "1")]);

    const last = latestInventory(inventory);
    const rawUnit = (last?.unit ?? item.unit ?? "").trim();
    const legacy = parseWeightOnlyUnit(rawUnit);
    const descriptor = legacy ? "" : normalizeUnitText(rawUnit);

    const pkgQty =
      last?.package_quantity != null && Number.isFinite(last.package_quantity)
        ? last.package_quantity
        : legacy?.quantity ?? null;
    const pkgUnit = (last?.package_unit ?? legacy?.unit ?? "").trim() || null;

    const hasRule = item.pack_size != null && item.pack_size > 1;
    const rulePieceName = hasRule
      ? (item.pack_unit?.trim() || simplePieceName(descriptor) || "")
      : "";
    const isGenericPiece = /^(pieces?|ea|each|pack|packs|count|ct)$/i.test(descriptor.trim());
    const finalDescriptor =
      hasRule && rulePieceName && (!descriptor || isGenericPiece)
        ? rulePieceName
        : descriptor;

    setUnit(finalDescriptor);
    unitDirtyRef.current = false;
    setPackageQty(pkgQty != null ? String(pkgQty) : "");
    setPackageUnit(pkgUnit ?? "");

    if (hasRule && !item.pack_unit?.trim()) {
      const inferred = simplePieceName(finalDescriptor) || simplePieceName(descriptor);
      if (inferred) setPackUnit(inferred);
    }
    if (last) {
      const detail =
        pkgQty != null && pkgUnit
          ? `${pkgQty} ${pkgUnit}${descriptor ? ` / ${descriptor}` : ""}`
          : descriptor || "previous entry";
      setPrefillSource({ kind: "history", label: `From your last batch: ${detail}` });
    } else if (hasRule) {
      const rule = `${item.pack_size} ${(item.pack_unit?.trim() || simplePieceName(descriptor) || "per pack")}`;
      setPrefillSource({ kind: "rule", label: `From item rule: ${rule}` });
      if (!descriptor) setUnit("pack");
    } else {
      setPrefillSource({ kind: "first" });
    }
    setPackRuleEditing(false);
  }

  async function lookupBarcode(code: string) {
    const clean = code.trim();
    // Short codes are almost always accidental input, not barcodes.
    if (clean.length < 4) return;
    setLookupBusy(true);
    let result;
    try {
      result = await resolveBarcode(clean);
    } catch {
      setLookupBusy(false);
      toast.error("Lookup failed — check your connection and try again.");
      return;
    }
    setLookupBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const { item, off: product, inventory } = result.data;
    if (item) {
      const currentName = name.trim();
      if (
        currentName &&
        currentName.toLowerCase() !== item.name.trim().toLowerCase()
      ) {
        // Do not auto-switch the name away from what the user typed.
        // This prevents a stale/wrong barcode from clobbering a manual entry.
        setBarcodeConflictName(item.name);
        setLookupBusy(false);
        toast.message(`Barcode is for ${item.name}`, {
          description:
            "Clear the barcode field (or match the name) to use this item.",
        });
        return;
      }
      prefillFromItem(item, inventory, clean);
      setBarcode(item.barcode ?? clean);
      if (product) {
        setOff(product); setScannedBrand(product.brands?.trim() || null);
        const pack = parsePackCountText(product.quantity ?? "");
        if (pack && !(item.pack_size != null && item.pack_size > 1)) {
          setPackSize(String(pack.packCount));
          setPackUnit((v) => v || "cans");
          setPackRuleEditing(false);
          setUnit((v) => v || "cans");
          if (pack.eachSize) {
            const eachLegacy = parseWeightOnlyUnit(pack.eachSize);
            if (eachLegacy) {
              setPackageQty(String(eachLegacy.quantity));
              setPackageUnit(eachLegacy.unit);
            } else {
              const normalized = normalizeUnitText(pack.eachSize);
              const sizeLegacy = parseWeightOnlyUnit(normalized);
              if (sizeLegacy) {
                setPackageQty(String(sizeLegacy.quantity));
                setPackageUnit(sizeLegacy.unit);
              }
            }
          }
        } else if (pack && item.pack_size != null && item.pack_size > 1 && !item.pack_unit?.trim()) {
          // Saved pack count exists but piece name is missing; fill it from scan.
          setPackUnit("cans");
          setUnit((v) => v || "cans");
        } else if (!inventory.length && !(item.pack_size != null && item.pack_size > 1) && !item.unit && product.quantity && !unitDirtyRef.current) {
          const offUnit = normalizeUnitText(product.quantity);
          const legacy = parseWeightOnlyUnit(offUnit);
          if (legacy) {
            setPackageQty((v) => v || String(legacy.quantity));
            setPackageUnit((v) => v || legacy.unit);
          } else if (offUnit) {
            setUnit(offUnit);
          }
          setPrefillSource({ kind: "first" });
        }
      }
      toast.success(`Found ${item.name}`);
      return;
    }
    if (product) {
      setOff(product); setScannedBrand(product.brands?.trim() || null);
      setSelectedItem(null);
      canonicalTouchedRef.current = false;
      if (!nameDirtyRef.current && product.name) setName(product.name);
      if (product.quantity && !unitDirtyRef.current) {
        const pack = parsePackCountText(product.quantity);
        if (pack) {
          setPackSize(String(pack.packCount));
          setPackUnit((v) => v || "cans");
          setPackRuleEditing(false);
          setUnit((v) => v || "cans");
          if (pack.eachSize) {
            const eachLegacy = parseWeightOnlyUnit(pack.eachSize);
            if (eachLegacy) {
              setPackageQty((v) => v || String(eachLegacy.quantity));
              setPackageUnit((v) => v || eachLegacy.unit);
            } else {
              // keep eachSize as reference if possible
              const normalized = normalizeUnitText(pack.eachSize);
              const sizeLegacy = parseWeightOnlyUnit(normalized);
              if (sizeLegacy) {
                setPackageQty((v) => v || String(sizeLegacy.quantity));
                setPackageUnit((v) => v || sizeLegacy.unit);
              }
            }
          }
        } else {
          const offUnit = normalizeUnitText(product.quantity);
          const legacy = parseWeightOnlyUnit(offUnit);
          if (legacy) {
            setPackageQty((v) => v || String(legacy.quantity));
            setPackageUnit((v) => v || legacy.unit);
            setUnit("");
          } else {
            setUnit(offUnit);
          }
        }
      } else {
        setPackRuleEditing(false);
      }
      setPrefillSource({ kind: "first" });
      toast.success(`Product found: ${product.name ?? clean}`);
      return;
    }
    setSelectedItem(null);
    setPrefillSource({ kind: "first" });
    toast.message(`Barcode ${clean} not found`, {
      description:
        "Not in your pantry or Open Food Facts — enter the name and details yourself.",
    });
  }

  function onNameChange(value: string) {
    setName(value);
    nameDirtyRef.current = true;
    canonicalTouchedRef.current = false;
    if (selectedItem && value !== selectedItem.name) {
      setSelectedItem(null);
      setOff(null); setScannedBrand(null);
    }
    window.clearTimeout(searchTimer.current);
    if (value.trim().length < 2 || selectedItem) {
      setMatches([]);
      return;
    }
    searchTimer.current = window.setTimeout(async () => {
      const result = await searchCatalog(value.trim());
      if (result.ok) {
        setMatches(
          result.data.items.filter((item) => item.name !== value.trim()),
        );
      }
    }, 250);
  }

  function applySmartMultiply(source: string = unit, baseQty: string = quantity) {
    const fix = suggestQtyUnitFix(source);
    if (!fix) return null;
    const base = Number(baseQty);
    const multiplier = Number.isFinite(base) && base > 0 ? base : 1;
    const nextQuantity = String(multiplier * fix.quantity);
    setQuantity(nextQuantity);
    setUnit(fix.unit);
    unitDirtyRef.current = true;
    return { quantity: nextQuantity, unit: fix.unit };
  }

  async function saveCurrent(mode: "navigate" | "scan-again" | "stay" = "stay") {
    // Ref guard: a double click / double Enter can fire before the disabled
    // button re-renders, and one submit must mean one addition.
    if (busyRef.current) return;
    const trimmedName = name.trim();
    if (!trimmedName && !selectedItem) {
      toast.error("Give the item a name");
      return;
    }
    if (barcodeConflictName) {
      toast.error(`Barcode belongs to ${barcodeConflictName} — clear it to add a new item.`);
      return;
    }
    const unitFixOnSave = suggestQtyUnitFix(unit);
    const effectiveQty = unitFixOnSave
      ? (Number.isFinite(Number(quantity)) && Number(quantity) > 0 ? Number(quantity) : 1) * unitFixOnSave.quantity
      : Number(quantity);
    const effectiveUnit = unitFixOnSave ? unitFixOnSave.unit : unit;
    if (unitFixOnSave) {
      setQuantity(String(effectiveQty));
      setUnit(effectiveUnit);
    }

    if (entries.length <= 1) {
      if (!Number.isFinite(effectiveQty) || effectiveQty <= 0) {
        toast.error("Enter a quantity");
        return;
      }
    }
    const batches =
      entries.length <= 1
        ? [{ quantity: effectiveQty, expirationDate: entries[0]?.date ?? null, expirationMonthOnly: entries[0]?.monthOnly === true }]
        : entriesToBatches(entries);
    if (batches.length === 0) {
      toast.error("Enter a quantity for at least one date");
      return;
    }
    const legacyWeight = parseWeightOnlyUnit(effectiveUnit);
    let finalUnit = effectiveUnit;
    let finalPackageQty = packageQty.trim() !== "" ? Number(packageQty) : null;
    let finalPackageUnit = packageUnit.trim() || null;
    if (legacyWeight) {
      if (finalPackageQty == null) finalPackageQty = legacyWeight.quantity;
      if (!finalPackageUnit) finalPackageUnit = legacyWeight.unit;
      finalUnit = "";
    }
    const fixedSize = isFixedSizeUnit(finalUnit);
    const packageQuantityValue =
      !fixedSize && finalPackageQty != null && Number.isFinite(finalPackageQty) && finalPackageQty >= 0
        ? finalPackageQty
        : null;
    const packageUnitValue = !fixedSize ? finalPackageUnit : null;
    if (packageQuantityValue != null && (!Number.isFinite(packageQuantityValue) || packageQuantityValue < 0)) {
      toast.error("Package amount must be a number");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    let result: Awaited<ReturnType<typeof addToInventory>>;
    try {
      result = await addToInventory({
        itemId: selectedItem?.id ?? null,
        name: trimmedName || (selectedItem?.name ?? ""),
        barcode: barcode.trim() || null,
        categoryId: categoryId || null,
        subcategoryId: subcategoryId || null,
        location,
        batches,
        unit: finalUnit.trim() || null,
        packageQuantity: packageQuantityValue,
        packageUnit: packageUnitValue,
        packSize: packActive ? parsedPackSize : null,
        packUnit: packActive ? (packUnit.trim() || null) : null,
        lowThreshold: lowThreshold ? Number(lowThreshold) : null,
        autoRestock,
        canonicalName: canonicalName.trim() || null,
        brand: scannedBrand?.trim() || off?.brands?.trim() || null,
        ...freezeInputFor(freeze, location),
      });
    } catch {
      toast.error("Could not add item — check your connection and try again.");
      return;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(
      `${result.data.inventory.item?.name ?? trimmedName} added to ${location}`,
    );

    // Keep location for rapid entry of a shopping trip.
    setBarcode("");
    setBarcodeConflictName(null);
    setSelectedItem(null);
    setName("");
    setMatches([]);
    setQuantity("1");
    setEntries([newExpirationEntry(null, "1")]);
    setUnit("");
    setPackageQty("");
    setPackageUnit("");
    setPrefillSource(null);
    setPackSize("");
    setPackUnit("");
    setPackRuleEditing(false);
    setSubcategoryId("");
    setCategoryId("");
    setLowThreshold("");
    setAutoRestock(false);
    setOff(null); setScannedBrand(null);
    setCanonicalName("");
    setFreeze(defaultFreezeValue());
    canonicalTouchedRef.current = false;
    foodTypeTouchedRef.current = false;
    nameDirtyRef.current = false;
    packDirtyRef.current = false;
    if (mode === "navigate") {
      if (onSaved) onSaved();
      else router.push(safeReturnTo);
    } else if (mode === "scan-again") {
      if (onScanAgain) onScanAgain();
      else setScanOpen(true);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            render={<Link href="/inventory" />}
            aria-label="Back to inventory"
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-lg font-extrabold">Add to inventory</h1>
            <p className="text-xs text-muted-foreground">
              Full control — quantity, expiry, location, and freezer state.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          render={<Link href="/inventory/shop" />}
        >
          Live scan
        </Button>
      </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveCurrent("navigate");
          }}
          className="space-y-4"
        >
        <section className="space-y-3 rounded-xl border bg-background p-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="name"
                placeholder={selectedItem ? selectedItem.name : "Milk, black beans…"}
                className="pl-8"
                value={name}
                onChange={(event) => onNameChange(event.target.value)}
                autoComplete="off"
              />
              {matches.length > 0 ? (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-md">
                  {matches.slice(0, 8).map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent"
                        onClick={() => applyItem(item)}
                      >
                        <span>{item.name}</span>
                        {item.barcode ? (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {item.barcode}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="barcode">Barcode</Label>
            <div className="flex gap-2">
              <Input
                id="barcode"
                placeholder="Scan or type a barcode"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                onBlur={() => void lookupBarcode(barcode)}
              />
              <Button
                type="button"
                className="px-4"
                onClick={() => setScanOpen(true)}
                disabled={lookupBusy}
              >
                {lookupBusy ? <Loader2 className="animate-spin" /> : <ScanBarcode />}
                Scan
              </Button>
            </div>
            {barcodeConflictName ? (
              <p className="text-xs text-destructive">
                Barcode belongs to {barcodeConflictName} — clear it to add a new item.
              </p>
            ) : null}
            {off ? (
              <p className="text-xs text-muted-foreground">
                {off.name}
                {off.brands ? ` · ${off.brands}` : ""}
                {" · "}
                <a
                  href={`https://world.openfoodfacts.org/product/${barcode}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  via Open Food Facts (ODbL)
                </a>
              </p>
            ) : null}
          </div>

          {!selectedItem ? (
            <div className="space-y-2">
              <Label htmlFor="canonical">Matches recipes as</Label>
              <Input
                id="canonical"
                list="canonical-options"
                placeholder={
                  canonicalMatch?.status === "ambiguous"
                    ? "Pick the generic ingredient"
                    : "Generic ingredient (e.g. Ground Beef)"
                }
                value={canonicalName}
                onChange={(event) => {
                  canonicalTouchedRef.current = true;
                  setCanonicalName(event.target.value);
                }}
                autoComplete="off"
              />
              <datalist id="canonical-options">
                {canonicalOptions.map((candidate) => (
                  <option key={candidate.id} value={candidate.name} />
                ))}
              </datalist>
              {canonicalHint ? (
                <p className="text-xs text-muted-foreground">{canonicalHint}</p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="space-y-3 rounded-xl border bg-background p-4">
          <div className="space-y-2">
            <Label>Location</Label>
            <LocationPicker value={location} onChange={setLocation} />
          </div>

          <FreezerFields
            location={location}
            name={selectedItem?.name ?? name}
            value={freeze}
            onChange={setFreeze}
          />

          <div className="border-t pt-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold">How much do you have?</p>
              <p className="text-xs text-muted-foreground">
                Enter the number of packages, and what each package contains (e.g., 2 boxes, 16 oz can).
              </p>
            </div>
            <div className={cn("mt-3 grid gap-3", entries.length > 1 ? "grid-cols-1" : "grid-cols-[1fr_2fr]")}>
              {entries.length <= 1 ? (
                <div className="space-y-2">
                  <Label htmlFor="quantity">Quantity</Label>
                  <Input
                    id="quantity"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    onBlur={() => {
                      if (suggestQtyUnitFix(unit)) applySmartMultiply();
                    }}
                    className="h-11 text-center text-2xl font-extrabold"
                  />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="unit">Unit</Label>
                <Input
                  id="unit"
                  placeholder="ea, 16 oz can, 6 oz tub…"
                  value={unit}
                  onChange={(event) => {
                    const next = event.target.value;
                    setUnit(next);
                    unitDirtyRef.current = true;
                    if (!packageUnit.trim() && next.trim()) setPackageUnit(next.trim());
                  }}
                  onBlur={() => {
                    applySmartMultiply();
                  }}
                  className="h-11"
                />
              </div>
            </div>
            {entries.length > 1 ? (
              <p className="mt-2 text-xs text-muted-foreground">Set the quantity for each date below.</p>
            ) : null}
          </div>

          <div className="space-y-2 border-t pt-3">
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
              {packageInfoPreview ? ` Will show as “${packageInfoPreview}”.` : ""}
            </p>
          </div>

          {prefillSource ? (
            <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground">
              <span>
                {prefillSource.kind === "first"
                  ? "↳ First time — enter what you have"
                  : `↳ ${prefillSource.label}`}
              </span>
              {prefillSource.kind !== "first" ? (
                <button
                  type="button"
                  className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline"
                  onClick={() => {
                    setQuantity("1");
                    setUnit("");
                    setPackageQty("");
                    setPackageUnit("");
                    setPrefillSource({ kind: "first" });
                  }}
                >
                  Change
                </button>
              ) : null}
            </div>
          ) : null}

          {(() => {
            const hasSavedRule = selectedItem?.pack_size != null && selectedItem.pack_size > 1;
            const editable = !hasSavedRule || packRuleEditing;
            const savedPieceName = selectedItem?.pack_unit?.trim() || packUnit.trim() || simplePieceName(unit) || "pieces";
            return (
              <div className="space-y-2 border-t pt-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Pack rule</p>
                    <p className="text-xs text-muted-foreground">
                      {hasSavedRule && !packRuleEditing
                        ? "Saved rule for this item."
                        : "Set this if it comes in a same-size pack (like 24 cans per pack)."}
                    </p>
                  </div>
                  {hasSavedRule && !packRuleEditing ? (
                    <Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 px-2 text-xs" onClick={() => setPackRuleEditing(true)}>
                      Edit
                    </Button>
                  ) : hasSavedRule && packRuleEditing ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 shrink-0 px-2 text-xs"
                      onClick={() => {
                        setPackSize(selectedItem?.pack_size != null && selectedItem.pack_size > 1 ? String(selectedItem.pack_size) : "");
                        setPackUnit(selectedItem?.pack_unit ?? "");
                        setPackRuleEditing(false);
                      }}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
                {editable ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="pack-size" className="text-xs text-muted-foreground">Pieces per pack</Label>
                      <Input id="pack-size" type="number" min={2} step={1} inputMode="numeric" placeholder="24" value={packSize} onChange={(e) => { setPackSize(e.target.value); packDirtyRef.current = true; }} className="h-11" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="pack-unit" className="text-xs text-muted-foreground">Piece name</Label>
                      <Input id="pack-unit" placeholder="cans, eggs…" value={packUnit} onChange={(e) => {
                        const next = e.target.value;
                        setPackUnit(next);
                        if (!unit.trim() && next.trim()) setUnit(next.trim());
                      }} className="h-11" />
                    </div>
                  </div>
                ) : (
                  <p className="text-sm">
                    <span className="font-semibold">{selectedItem?.pack_size}</span> {savedPieceName} per pack
                  </p>
                )}
              </div>
            );
          })()}
        </section>

        <section className="space-y-3 rounded-xl border bg-background p-4">
          <ExpirationEntries
            label="Expiration Date"
            entries={entries}
            onChange={(next) => {
              // A-mode: when going from 1 date to multiple, seed the first row
              // with the top-level quantity so per-date quantities make sense.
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
            hideQtyWhenSingle
            showTotal={entries.length > 1}
          />
        </section>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="h-12 flex-1 sm:h-10"
            disabled={busy || !!barcodeConflictName}
            onClick={() => void saveCurrent("navigate")}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            Add to Inventory
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 flex-1 sm:h-10"
            disabled={busy || !!barcodeConflictName}
            onClick={() => void saveCurrent("scan-again")}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            Add &amp; Scan Again
          </Button>
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              render={<Link href={safeReturnTo} />}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>

      <ScanSheet
        open={scanOpen}
        onOpenChange={setScanOpen}
        onBarcode={(code) => {
          setScanOpen(false);
          setBarcode(code);
          void lookupBarcode(code);
        }}
        title="Scan product barcode"
        description="We'll fill in what we know about the product."
      />
    </div>
  );
}
