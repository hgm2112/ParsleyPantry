"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Copy,
  ListChecks,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Store,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { normalizeUnitText } from "@/lib/stock";
import { useFullscreen, useToggleFullscreen } from "@/lib/fullscreen";
import {
  adoptCategoryAisles,
  addGroceryItem,
  clearCheckedGrocery,
  deleteGroceryItem,
  restoreGroceryItems,
  setGrocerySettings,
  updateGroceryItem,
} from "@/app/(app)/grocery/actions";
import {
  ANY_STORE_KEY,
  UNASSIGNED_GROUP_KEY,
  buildItemStores,
  buildStoreSections,
  missingAislesForStore,
  visibleForStores,
} from "@/lib/grocery-groups";
import { tintFor } from "@/lib/tints";
import { aisleEmoji } from "@/lib/tiles";
import type {
  CategoryRow,
  GroceryItemRow,
  GroceryViewMode,
  HouseholdSettingsRow,
  InventoryEntry,
  StoreAisleRow,
  StoreRow,
} from "@/lib/types";
import { AddGrocerySheet } from "@/components/grocery/add-sheet";
import { ItemDialog } from "@/components/grocery/item-dialog";

export type GroceryListItem = GroceryItemRow & {
  item: {
    id: string;
    name: string;
    category_id: string | null;
    unit: string | null;
    barcode: string | null;
    default_location: string;
  } | null;
};

export type CatalogEntry = {
  id: string;
  name: string;
  unit: string | null;
  category_id: string | null;
  barcode: string | null;
  canonical_item_id: string | null;
  grocery_add_count?: number | null;
  grocery_last_added_at?: string | null;
};

/**
 * Household-supply rows, separate from the food `catalog`. Used only to
 * resolve UPCs for copy lines — never for quick-add search.
 */
export type HouseholdCatalogEntry = {
  id: string;
  name: string;
  barcode: string | null;
  canonical_household_item_id: string | null;
};

export type GroceryRecipe = {
  id: string;
  name: string;
  recipe_ingredients: {
    id: string;
    item_id: string | null;
    name: string;
    quantity_text: string;
    optional: boolean;
    on_shopping_list: boolean;
  }[];
};

type Props = {
  initialItems: GroceryListItem[];
  stores: StoreRow[];
  aisles: StoreAisleRow[];
  assignments: { grocery_item_id: string; store_id: string; aisle_id: string }[];
  categories: CategoryRow[];
  itemStores: { grocery_item_id: string; store_id: string }[];
  settings: HouseholdSettingsRow;
  inventory: InventoryEntry[];
  recipes: GroceryRecipe[];
  rememberedAisles: { item_id: string; store_id: string; aisle_id: string }[];
  catalog: CatalogEntry[];
  householdCatalog: HouseholdCatalogEntry[];
};

type Group = {
  key: string;
  title: string;
  hint?: string;
  adopt?: boolean;
  items: GroceryListItem[];
};

type Section = {
  key: string;
  title: string;
  groups: Group[];
};

export function GroceryView({
  initialItems,
  stores,
  aisles,
  assignments,
  categories,
  itemStores,
  settings,
  inventory,
  recipes,
  rememberedAisles,
  catalog,
  householdCatalog,
}: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<GroceryViewMode>(settings.grocery_view_mode);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const live = (settings.selected_store_ids ?? []).filter((id) =>
      stores.some((entry) => entry.id === id),
    );
    if (live.length > 0) return live;
    return stores[0] ? [stores[0].id] : [];
  });
  const [overrides, setOverrides] = useState<Record<string, Partial<GroceryListItem>>>({});
  const [deletedIds, setDeletedIds] = useState<Record<string, true>>({});
  const [editing, setEditing] = useState<GroceryListItem | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addInitialName, setAddInitialName] = useState<string | null>(null);
  const [addInitialTab, setAddInitialTab] = useState<"manual" | "inventory" | "recipe">("manual");
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addingFreeText, setAddingFreeText] = useState<"quick" | "details" | null>(null);
  const [adoptBusy, setAdoptBusy] = useState(false);
  const fullscreen = useFullscreen();
  const toggleFullscreen = useToggleFullscreen();

  // Categories that are acting as store aisles are not item categories —
  // keep them out of the add/edit pickers.
  const pickerCategories = useMemo(() => {
    const aisleLinked = new Set(
      aisles
        .map((aisle) => aisle.category_id)
        .filter((id): id is string => id !== null),
    );
    return categories.filter((category) => !aisleLinked.has(category.id));
  }, [aisles, categories]);

  const items = useMemo(
    () =>
      initialItems
        .filter((item) => !deletedIds[item.id])
        .map((item) =>
          overrides[item.id] ? { ...item, ...overrides[item.id] } : item,
        ),
    [initialItems, overrides, deletedIds],
  );

  // Stores in view. An empty selection can't come from the UI (the last pill
  // stays on); if it does anyway, read it as "every store" so the list never
  // goes blank.
  const sectionStores = useMemo(() => {
    const active = stores.filter((entry) => selectedIds.includes(entry.id));
    return active.length > 0 ? active : stores;
  }, [stores, selectedIds]);

  const saleOnlyItems = useMemo(
    () => items.filter((item) => item.sale_only),
    [items]
  );
  const saleOnlyCount = saleOnlyItems.length;
  const storeName = sectionStores.length > 0 ? sectionStores[0].name : "Meijer";
  const primaryStore = sectionStores.length > 0 ? sectionStores[0] : null;

  const hasAisleCapableStore = useMemo(
    () => sectionStores.some((s) => s.use_aisles),
    [sectionStores],
  );

  const itemStoreMap = useMemo(() => buildItemStores(itemStores), [itemStores]);

  const visibleItems = useMemo(
    () =>
      visibleForStores(
        items,
        itemStoreMap,
        sectionStores.map((entry) => entry.id),
      ),
    [items, itemStoreMap, sectionStores],
  );
  const allItemsCount = visibleItems.length;

  // Would-seed categories without an aisle yet, per store. Drives each
  // store's "Use my categories as aisles" rescue button. Non-aisle stores
  // get 0 so the adopt hint never appears for them.
  const missingByStore = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of stores) {
      map.set(
        entry.id,
        entry.use_aisles ? missingAislesForStore(entry.id, aisles, categories) : 0,
      );
    }
    return map;
  }, [stores, aisles, categories]);

  // Unchecked lines per store, for the store pills.
  const toBuyByStore = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.checked) continue;
      for (const storeId of itemStoreMap.get(item.id) ?? []) {
        map.set(storeId, (map.get(storeId) ?? 0) + 1);
      }
    }
    return map;
  }, [items, itemStoreMap]);

  /** Canonical root per item — stock and list membership pool by identity. */
  const rootOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of inventory) {
      map.set(entry.item.id, entry.item.canonical_item_id ?? entry.item.id);
    }
    for (const entry of catalog) {
      map.set(entry.id, entry.canonical_item_id ?? entry.id);
    }
    return (id: string) => {
      let current = id;
      for (let hop = 0; hop < 8; hop += 1) {
        const next = map.get(current);
        if (!next || next === current) break;
        current = next;
      }
      return current;
    };
  }, [inventory, catalog]);

  const stockByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of inventory) {
      const key = rootOf(entry.item_id);
      map.set(key, (map.get(key) ?? 0) + entry.quantity);
    }
    return map;
  }, [inventory, rootOf]);

  const onListSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.item_id) set.add(rootOf(item.item_id));
    }
    return set;
  }, [items, rootOf]);

  const searchResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const scored: {
      entry: CatalogEntry;
      startsWith: number;
      count: number;
    }[] = [];
    for (const entry of catalog) {
      const name = entry.name.toLowerCase();
      const barcode = entry.barcode ?? "";
      if (!name.includes(needle) && !barcode.includes(needle)) continue;
      scored.push({
        entry,
        startsWith: name.startsWith(needle) ? 0 : 1,
        count: entry.grocery_add_count ?? 0,
      });
    }
    // Starts-with beats contains; within that, frequently-added items float
    // up, then most-recently-added, then alphabetical. Keeps matches you
    // actually buy above one-off catalog entries.
    scored.sort((a, b) => {
      if (a.startsWith !== b.startsWith) return a.startsWith - b.startsWith;
      if (a.count !== b.count) return b.count - a.count;
      const aRecency = a.entry.grocery_last_added_at ?? "";
      const bRecency = b.entry.grocery_last_added_at ?? "";
      if (aRecency !== bRecency) return aRecency < bRecency ? 1 : -1;
      return a.entry.name.localeCompare(b.entry.name);
    });
    return scored.slice(0, 8).map((entry) => entry.entry);
  }, [catalog, query]);

  const totalLeft = visibleItems.filter((item) => !item.checked).length;
  const totalChecked = visibleItems.length - totalLeft;
  const progressPct = visibleItems.length === 0 ? 0 : Math.round((totalChecked / visibleItems.length) * 100);

  const sections = useMemo<Section[]>(() => {
    const built = buildStoreSections<GroceryListItem>({
      items: visibleItems,
      mode,
      stores: sectionStores,
      aisles,
      itemStores: itemStoreMap,
      assignments,
      rememberedAisles,
      categories,
    });

    if (mode !== "aisle") {
      return built.map((section) => ({
        key: section.key,
        title: section.title,
        groups: section.groups,
      }));
    }

    return built.map((section) => {
      const missing =
        section.key === ANY_STORE_KEY
          ? 0
          : missingByStore.get(section.key) ?? 0;
      return {
        key: section.key,
        title: section.title,
        groups: section.groups.map(
          (group): Group =>
            section.key === ANY_STORE_KEY
              ? {
                  ...group,
                  hint: "Tap an item to choose where you buy it",
                }
              : group.key.endsWith(UNASSIGNED_GROUP_KEY)
                ? {
                    ...group,
                    hint: "Tap an item to file it under an aisle",
                    adopt: missing > 0,
                  }
                : group,
        ),
      };
    });
  }, [
    visibleItems,
    mode,
    sectionStores,
    aisles,
    itemStoreMap,
    assignments,
    rememberedAisles,
    categories,
    missingByStore,
  ]);

  const showStoreHeaders = sections.length > 1;

  async function quickAdd(entry: CatalogEntry) {
    if (onListSet.has(rootOf(entry.id))) {
      toast.message(`${entry.name} is already on the list`);
      return;
    }
    setAddingId(entry.id);
    const result = await addGroceryItem({
      name: entry.name,
      itemId: entry.id,
      categoryId: entry.category_id,
      quantity: 1,
      unit: entry.unit,
      source: "manual",
    });
    setAddingId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setQuery("");
    toast.success(`${result.data.name} added to the list`);
    router.refresh();
  }

  function toEditableItem(result: {
    id: string;
    name: string;
    itemId: string | null;
  }): GroceryListItem {
    return {
      id: result.id,
      household_id: "",
      item_id: result.itemId,
      household_item_id: null,
      name: result.name,
      specific_name: result.name,
      quantity: 1,
      unit: null,
      category_id: null,
      checked: false,
      sale_only: false,
      source: "manual",
      created_by: null,
      item: result.itemId
        ? {
            id: result.itemId,
            name: result.name,
            category_id: null,
            unit: null,
            barcode: null,
            default_location: "pantry",
          }
        : null,
    };
  }

  async function quickAddFreeText() {
    const name = query.trim();
    if (!name) return;
    setAddingFreeText("quick");
    const result = await addGroceryItem({
      name,
      quantity: 1,
      source: "manual",
    });
    setAddingFreeText(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setQuery("");
    setSearchFocused(false);
    toast.success(
      result.data.created
        ? `${result.data.name} added to the list`
        : `${result.data.name} is already on the list`,
    );
    router.refresh();
  }

  async function quickAddFreeTextAndEdit() {
    const name = query.trim();
    if (!name) return;
    setAddingFreeText("details");
    const result = await addGroceryItem({
      name,
      quantity: 1,
      source: "manual",
    });
    setAddingFreeText(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setQuery("");
    setSearchFocused(false);
    toast.success(
      result.data.created
        ? `${result.data.name} added — choose store and aisle`
        : `${result.data.name} is already on the list`,
    );
    setEditing(toEditableItem(result.data));
    router.refresh();
  }

  function patchLocal(id: string, patch: Partial<GroceryListItem>) {
    setOverrides((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function toggleChecked(item: GroceryListItem) {
    const next = !item.checked;
    patchLocal(item.id, { checked: next });
    const result = await updateGroceryItem({ id: item.id, checked: next });
    if (!result.ok) {
      patchLocal(item.id, { checked: item.checked });
      toast.error(result.error);
    }
  }

  async function changeMode(next: GroceryViewMode) {
    setMode(next);
    const result = await setGrocerySettings({ groceryViewMode: next });
    if (!result.ok) toast.error(result.error);
  }

  /** Turns one store on or off. The last store always stays in view. */
  async function toggleStore(storeId: string) {
    const next = selectedIds.includes(storeId)
      ? selectedIds.filter((id) => id !== storeId)
      : stores
          .filter((entry) => selectedIds.includes(entry.id) || entry.id === storeId)
          .map((entry) => entry.id);
    if (next.length === 0) return;

    setSelectedIds(next);
    const result = await setGrocerySettings({ selectedStoreIds: next });
    if (!result.ok) {
      setSelectedIds(selectedIds);
      toast.error(result.error);
    }
  }

  async function showAllStores() {
    const next = stores.map((entry) => entry.id);
    if (next.length === 0) return;
    setSelectedIds(next);
    const result = await setGrocerySettings({ selectedStoreIds: next });
    if (!result.ok) {
      setSelectedIds(selectedIds);
      toast.error(result.error);
    }
  }

  async function adoptAisles(storeId: string) {
    setAdoptBusy(true);
    const result = await adoptCategoryAisles(storeId);
    setAdoptBusy(false);    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      result.data.created > 0
        ? `Added ${result.data.created} aisles from your categories`
        : "Nothing to add — every seed category already has an aisle here",
    );
    router.refresh();
  }

  async function restoreCleared(removed: GroceryListItem[]) {
    const result = await restoreGroceryItems(
      removed.map((item) => ({
        id: item.id,
        item_id: item.item_id,
        name: item.name,
        specific_name: item.specific_name ?? null,
        quantity: item.quantity,
        unit: item.unit,
        category_id: item.category_id,
        sale_only: item.sale_only,
        source: item.source,
      })),
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Restored");
    router.refresh();
  }

  async function clearChecked() {
    // Only the stores in view get emptied — never a store you aren't seeing.
    const removed = visibleItems.filter((item) => item.checked);
    if (removed.length === 0) return;
    setOverrides((current) => {
      const copy = { ...current };
      for (const item of removed) delete copy[item.id];
      return copy;
    });
    const result = await clearCheckedGrocery(removed.map((item) => item.id));
    if (!result.ok) {
      toast.error(result.error);
      router.refresh();
      return;
    }
    toast.success(
      `Cleared ${removed.length} item${removed.length === 1 ? "" : "s"}`,
      {
        duration: 10000,
        action: {
          label: "Undo",
          onClick: () => void restoreCleared(removed),
        },
      },
    );
    router.refresh();
  }

  function getCopyName(item: GroceryListItem) {
    return item.specific_name && item.specific_name !== item.name
      ? `${item.specific_name} (${item.name})`
      : item.name;
  }

  const barcodeByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of catalog) {
      if (entry.barcode) {
        map.set(entry.name.toLowerCase(), entry.barcode);
      }
    }
    return map;
  }, [catalog]);

  // Household counterparts of the above. Grocery rows for household items
  // have item_id null, so the food maps never resolve their barcodes.
  const householdBarcodeById = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of householdCatalog) {
      if (entry.barcode) {
        map.set(entry.id, entry.barcode);
      }
    }
    return map;
  }, [householdCatalog]);

  const householdBarcodeByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of householdCatalog) {
      if (entry.barcode) {
        map.set(entry.name.toLowerCase(), entry.barcode);
      }
    }
    return map;
  }, [householdCatalog]);

  function formatItemLine(item: GroceryListItem) {
    const namePart = getCopyName(item);
    const parts: string[] = [namePart];

    if (item.unit) {
      const unitTrimmed = item.unit.trim();
      // Units in this app can already be quantities ("15 oz", "1 lb", "130 sq ft").
      // If the grocery line is qty 1 and the unit starts with digits, show the
      // unit as-is instead of producing "1 15 oz".
      const unitIsSized = /^\d/.test(unitTrimmed);
      if (item.quantity === 1 && unitIsSized) {
        parts.push(unitTrimmed);
      } else {
        parts.push(`${item.quantity} ${unitTrimmed}`);
      }
    }

    // Use whatever barcode is already stored for the specific (pantry) item.
    // Priority: name lookup in the household catalog (covers pantry items
    // whose barcodes live on the leaf entry, not the canonical root).
    const lookupName = (item.specific_name ?? item.name).toLowerCase();
    const byName = barcodeByName.get(lookupName);
    let barcode = byName ?? item.item?.barcode ?? undefined;

    // Household rows have item_id null, so the food lookup above misses.
    // The typed barcode lives on the variant (leaf) row — look up by the
    // specific name first, then the canonical root via household_item_id,
    // then by the generic name as a last resort.
    if (!barcode && item.household_item_id) {
      barcode =
        householdBarcodeByName.get(lookupName) ??
        householdBarcodeById.get(item.household_item_id) ??
        householdBarcodeByName.get(item.name.toLowerCase());
    }

    if (barcode) {
      // Only call it a UPC when it's a real GTIN length; store/CODE_128 scans
      // are labeled "Code" so the AI doesn't try a UPC lookup on them.
      const isGtin = /^(\d{8}|\d{12,13,14})$/.test(barcode);
      parts.push(`${isGtin ? "UPC" : "Code"}: ${barcode}`);
    }

    return parts.join(" | ");
  }

  function getCopyLine(item: GroceryListItem) {
    const line = formatItemLine(item);
    return item.sale_only ? `${line} [sale only]` : line;
  }

  async function copyAllItems() {
    if (allItemsCount === 0) return;

    const storeSections = buildStoreSections<GroceryListItem>({
      items: visibleItems,
      mode,
      stores: sectionStores,
      aisles,
      itemStores: itemStoreMap,
      assignments,
      rememberedAisles,
      categories,
    });

    const blocks: string[] = [];
    for (const sec of storeSections) {
      const storeItems = sec.groups.flatMap((g) => g.items);
      if (storeItems.length === 0) continue;

      let header = sec.title;
      if (sec.key !== ANY_STORE_KEY) {
        const s = sectionStores.find((st) => st.id === sec.key);
        const zip = s?.zipcode?.trim();
        if (zip) header = `${sec.title} (ZIP ${zip})`;
      }

      const regular = storeItems.filter((item) => !item.sale_only);
      const saleOnly = storeItems.filter((item) => item.sale_only);
      const lines = [...regular.map(getCopyLine), ...saleOnly.map(getCopyLine)];

      const itemText = lines.map((n) => `- ${n}`).join("\n");
      const block = `${header}\n\nItems:\n${itemText}`;
      blocks.push(block);
    }

    if (blocks.length === 0) return;

    const prompt = `For each store above, check current weekly sales, advertised promotions, and digital coupons (only if verified or supplied). Use one markdown table per store with exactly these columns:

<Store name>
| Item | Current | Deal | Recommend |
|---|---|---|---|
| <Item name> | <regular/listed price> | <sale price or "none"> | Yes/No/Maybe — <brief reason> |

Rules:
- "Current" = the regular/listed price. "Deal" = the sale or promotional price if one exists; otherwise write "none".
- "Recommend: Yes" = buy now. "No" = don't buy. "Maybe" = explain briefly why neither.
- Unmarked items are planned purchases: recommend Yes unless there is a clear reason not to.
- Items marked [sale only] are waiting for a sale: recommend Yes only if there is a real sale or a significantly better deal.
- Use the store headings from the list above. One table per store; do not repeat the store heading on every row.
- Keep each Recommend reason to a few words. No sourcing notes, disclaimers, or market-variation caveats.
- Match by product name and size/weight first. Use the UPC only to confirm identity when multiple listings could fit.
- Never report "UPC not matched" as a reason. If you cannot find a listing, write "no listing found".
- Only flag a UPC as invalid if it is not a valid GTIN (not 8, 12, 13, or 14 digits).
- Do not add extra tables, charts, comparison sections, or per-store summaries.
- Do not mention digital coupons at all unless you found a verified one or the user supplied one; then add one short line per item with the coupon.

Finish with exactly these sections (include a section only if it has items; each section is a bullet list of item names):

What I'd buy or wait on
- Buy now:
  - <Item name>
- Buy as planned:
  - <Item name>
- Keep waiting:
  - <Item name>
- Couldn't match: (only for items with no reliable store match)
  - <Item name> — <reason>`;

    const text = `${blocks.join("\n\n")}\n\n${prompt}`;

    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Failed to copy");
    }
  }

  async function copySaleOnly() {
    if (saleOnlyCount === 0) return;
    const lines = saleOnlyItems.map(formatItemLine);
    const zip = primaryStore?.zipcode?.trim();
    const storeLabel = zip ? `${storeName} (ZIP ${zip})` : storeName;
    const text = `${storeLabel} Sale-Only Grocery List\n\nStore: ${storeLabel}\n\nItems:\n${lines.map((n) => `- ${n}`).join("\n")}\n\nFor the store above, check current weekly sales, advertised promotions, and digital coupons (only if verified or supplied). Use one markdown table with exactly these columns:

| Item | Current | Deal | Recommend |
|---|---|---|---|
| <Item name> | <regular/listed price> | <sale price or "none"> | Yes/No/Maybe — <brief reason> |

Rules:
- These items are all marked [sale only] and are waiting for a sale. Recommend Yes only if there is a real sale or a significantly better deal; otherwise No.
- "Current" = regular/listed price. "Deal" = sale price if one exists; otherwise "none".
- Keep each Recommend reason to a few words. No sourcing notes, disclaimers, or market-variation caveats.
- Match by product name and size/weight first. Use the UPC only to confirm identity when multiple listings could fit.
- Never report "UPC not matched" as a reason. If you cannot find a listing, write "no listing found".
- Only flag a UPC as invalid if it is not a valid GTIN (not 8, 12, 13, or 14 digits).
- Do not add extra tables, charts, comparison sections, or store summaries.
- Do not mention digital coupons at all unless you found a verified one or the user supplied one; then add one short line per item.

Finish with exactly these sections (include a section only if it has items; each section is a bullet list of item names):

What I'd buy or wait on
- Buy now:
  - <Item name>
- Keep waiting:
  - <Item name>
- Couldn't match: (only for items with no reliable store match)
  - <Item name> — <reason>`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Failed to copy");
    }
  }

  // Shared Aisles|Categories segmented control; visibility differs per breakpoint
  // (beside the title on md+, in the button cluster on mobile).
  function modeToggle(extra: string) {
    return (
      <div className={cn("flex overflow-hidden rounded-md border", extra)}>
        <button
          type="button"
          disabled={stores.length === 0 || !hasAisleCapableStore}
          onClick={() => void changeMode("aisle")}
          className={cn(
            "px-2 py-1 text-xs font-semibold disabled:opacity-40",
            mode === "aisle"
              ? "bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:bg-accent",
          )}
        >
          Aisles
        </button>
        <button
          type="button"
          onClick={() => void changeMode("category")}
          className={cn(
            "px-2 py-1 text-xs font-semibold",
            mode === "category"
              ? "bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:bg-accent",
          )}
        >
          Categories
        </button>
      </div>
    );
  }

  const trimmedQuery = query.trim();
  const exactMatch = trimmedQuery
    ? searchResults.some(
        (entry) => entry.name.toLowerCase() === trimmedQuery.toLowerCase(),
      )
    : false;
  const showFreeTextAdd = trimmedQuery.length > 0 && !exactMatch;


  function openDetailsForTypedName() {
    void quickAddFreeTextAndEdit();
  }

  const searchDropdown = searchFocused && trimmedQuery ? (
    <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-auto rounded-xl border bg-background shadow-md">
      {searchResults.length === 0 ? (
        <div className="px-3 py-2 text-sm text-muted-foreground">
          No matching item found.
        </div>
      ) : null}
      {searchResults.map((entry) => (
        <button
          type="button"
          key={entry.id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void quickAdd(entry)}
          disabled={addingId === entry.id}
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-60"
        >
          {addingId === entry.id ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : null}
          <span className="min-w-0 flex-1 truncate">
            {entry.name}
            {normalizeUnitText(entry.unit) ? <span className="text-muted-foreground"> · {normalizeUnitText(entry.unit)}</span> : null}
          </span>
          {stockByItem.get(rootOf(entry.id)) ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              ×{stockByItem.get(rootOf(entry.id))} in pantry
            </span>
          ) : null}
          {onListSet.has(rootOf(entry.id)) ? (
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              on list
            </span>
          ) : null}
        </button>
      ))}
      {showFreeTextAdd ? (
        <div className={cn("border-t p-1.5", searchResults.length === 0 && "border-t-0 pt-0")}>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void quickAddFreeText()}
            disabled={addingFreeText === "quick"}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-primary hover:bg-accent disabled:opacity-60"
          >
            {addingFreeText === "quick" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="min-w-0 truncate">Add “{trimmedQuery}”</span>
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openDetailsForTypedName}
            disabled={addingFreeText === "details"}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60"
          >
            {addingFreeText === "details" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Store className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="min-w-0 truncate">Add “{trimmedQuery}” & choose store/aisle…</span>
          </button>
        </div>
      ) : null}
    </div>
  ) : null;

  const quickAddInput = (className?: string, inputClassName?: string) => (
    <div
      className={cn("relative flex-1", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setSearchFocused(false);
        }
      }}
    >
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setSearchFocused(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            const first = searchResults[0];
            if (first) {
              void quickAdd(first);
            } else if (showFreeTextAdd) {
              void quickAddFreeText();
            }
          } else if (event.key === "Escape") {
            setQuery("");
            setSearchFocused(false);
          }
        }}
        placeholder="Type to add an item..."
        className={cn("h-10 pl-8 pr-3", inputClassName)}
        aria-label="Search catalog to add to grocery list"
      />
      {searchDropdown}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Mobile header (spec) */}
      <div className="sticky top-0 z-30 -mx-3 border-b bg-background/95 px-3 pt-3 pb-2.5 backdrop-blur md:hidden">
        <div className="space-y-3">
          {/* 1. Title row */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight">Shopping list</h1>
              <p className="text-xs text-muted-foreground">{totalLeft} to buy</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {fullscreen ? (
                <Button
                  size="icon-sm"
                  variant="default"
                  onClick={toggleFullscreen}
                  aria-label="Exit fullscreen"
                  aria-pressed={fullscreen}
                >
                  <Minimize2 />
                </Button>
              ) : (
                <>
                  <Button size="sm" className="bg-primary text-primary-foreground" onClick={() => setAddOpen(true)}>
                    <Plus /> Add
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button size="icon-sm" variant="outline" aria-label="More options" />
                      }
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={6} className="w-56">
                      <DropdownMenuItem onClick={() => void copyAllItems()} disabled={allItemsCount === 0}>
                        <Copy className="h-4 w-4" /> Copy all items{allItemsCount > 0 ? ` (${allItemsCount})` : ""}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void copySaleOnly()} disabled={saleOnlyCount === 0}>
                        <Tag className="h-4 w-4" /> Copy sale-only{saleOnlyCount > 0 ? ` (${saleOnlyCount})` : ""}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem render={<Link href="/grocery/stores" />}>
                        <Store className="h-4 w-4" /> Manage stores
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => void changeMode(mode === "aisle" ? "category" : "aisle")}
                        disabled={stores.length === 0 || (!hasAisleCapableStore && mode === "category")}
                      >
                        {mode === "aisle" ? "Group by category" : "Group by aisle"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
            </div>
          </div>

          {/* 2. Progress */}
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {totalChecked} of {visibleItems.length}
            </span>
          </div>

          {/* 3. Store filter chips */}
          {fullscreen || stores.length === 0 ? null : (
            <div className="-mx-3">
              <div className="relative">
                <div className="flex gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  {stores.map((entry) => {
                    const on = selectedIds.includes(entry.id);
                    const count = toBuyByStore.get(entry.id) ?? 0;
                    const dimEmpty = !on && count === 0;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => void toggleStore(entry.id)}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors",
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input bg-background text-muted-foreground hover:bg-accent",
                          dimEmpty && "opacity-60",
                        )}
                      >
                        {entry.name}
                        {count > 0 ? <span className="text-xs font-bold tabular-nums opacity-80">{count}</span> : null}
                      </button>
                    );
                  })}
                </div>
                <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent" />
              </div>
            </div>
          )}

          {/* 4. Add box and fullscreen */}
          {fullscreen ? null : (
            <div className="flex items-center gap-2">
              {quickAddInput(undefined, "h-10")}
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={toggleFullscreen}
                aria-label="Enter fullscreen"
                aria-pressed={fullscreen}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop header (kept) */}
      <div className="sticky top-0 z-30 -mx-3 hidden border-b bg-background/95 px-3 pt-3 pb-2.5 backdrop-blur md:top-14 md:-mx-6 md:block md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div>
              <h1 className="text-lg font-extrabold">Shopping list</h1>
              <p className="text-xs text-muted-foreground">
                {totalLeft} to buy
                {totalChecked > 0 ? ` · ${totalChecked} in cart` : ""}
              </p>
            </div>
            {modeToggle("flex")}
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus /> Add
            </Button>
            <Button size="sm" onClick={() => void copyAllItems()} disabled={allItemsCount === 0}>
              <Copy /> {allItemsCount > 0 ? `Copy All Items (${allItemsCount})` : "Copy All Items"}
            </Button>
            <Button size="sm" onClick={() => void copySaleOnly()} disabled={saleOnlyCount === 0}>
              <Copy /> {saleOnlyCount > 0 ? `Copy Sale-Only (${saleOnlyCount})` : "Copy Sale-Only"}
            </Button>
            <Button size="sm" render={<Link href="/grocery/stores" />}>
              <Store /> Stores
            </Button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="whitespace-nowrap text-xs font-semibold text-muted-foreground">
            {totalChecked} of {visibleItems.length} · {progressPct}%
          </span>
        </div>

        {stores.length === 0 ? null : (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {stores.map((entry) => {
              const on = selectedIds.includes(entry.id);
              const count = toBuyByStore.get(entry.id) ?? 0;
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => void toggleStore(entry.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition-colors",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background text-muted-foreground hover:bg-accent",
                  )}
                >
                  {entry.name}
                  {count > 0 ? <span className="text-xs font-bold tabular-nums opacity-80">{count}</span> : null}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-2">
          {quickAddInput(undefined, "h-9")}
        </div>

        {mode !== "aisle" || stores.length > 0 ? null : (
          <p className="mt-2 text-xs text-muted-foreground">
            Showing your categories —{" "}
            <Link href="/grocery/stores" className="underline">
              create a store
            </Link>{" "}
            to arrange by a store&apos;s own aisles.
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
          <p className="text-sm font-semibold">Nothing on the list</p>
          <p className="text-xs text-muted-foreground max-w-xs">
            Add items manually, pull them from inventory, or push a recipe&apos;s
            ingredients.
          </p>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus /> Add the first item
          </Button>
        </div>
      ) : sections.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          Nothing on the list for{" "}
          {sectionStores.map((entry) => entry.name).join(" or ")}.{" "}
          <button type="button" className="underline" onClick={showAllStores}>
            Show every store
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map((section) => (
            <Fragment key={section.key}>
              {showStoreHeaders ? (
                <div className="flex items-center gap-2 sm:col-span-2 xl:col-span-3">
                  <h2 className="min-w-0 truncate text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
                    {section.title}
                  </h2>
                  <span className="h-px min-w-4 flex-1 bg-border" />
                  <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-muted-foreground">
                    {section.groups.reduce(
                      (total, group) =>
                        total + group.items.filter((item) => !item.checked).length,
                      0,
                    )}{" "}
                    left
                  </span>
                </div>
              ) : null}
              {section.groups.map((group) => {
                const tint = tintFor(group.title);
                const emoji = aisleEmoji(group.title);
                const leftCount = group.items.filter((item) => !item.checked).length;
                return (
                  <section
                    key={group.key}
                    className={cn(
                      "flex flex-col overflow-hidden rounded-xl border",
                      tint.header,
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2 px-3 py-2">
                      <h2 className="min-w-0 break-words text-sm font-extrabold">
                        {emoji ? (
                          <span className="mr-1.5" aria-hidden>
                            {emoji}
                          </span>
                        ) : null}
                        {group.title}
                      </h2>
                      <span className="shrink-0 whitespace-nowrap text-xs opacity-70">
                        {leftCount} left
                      </span>
                    </div>
                    {group.hint ? (
                      <p className="px-3 pb-2 text-xs opacity-80">
                        {group.hint}
                        {group.adopt ? (
                          <>
                            {" "}
                            <button
                              type="button"
                              className="underline disabled:no-underline"
                              disabled={adoptBusy}
                              onClick={() => void adoptAisles(section.key)}
                            >
                              {adoptBusy ? "Adding aisles…" : "Use my categories as aisles"}
                            </button>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    <ul className="flex-1 divide-y divide-border bg-background">
                      {group.items.map((item) => (
                        <li key={item.id} className="flex items-center gap-3 px-3 py-2">
                          <Checkbox
                            checked={item.checked}
                            onCheckedChange={() => void toggleChecked(item)}
                            aria-label={
                              item.checked
                                ? `Put ${item.name} back on the list`
                                : `Mark ${item.name} as bought`
                            }
                          />
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => setEditing(item)}
                          >
                            <span className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "truncate text-sm font-semibold",
                                  item.checked && "text-muted-foreground line-through",
                                )}
                              >
                                {item.name}
                              </span>
                              {item.sale_only ? (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                  <Tag className="h-2.5 w-2.5" />
                                  Sale only
                                </span>
                              ) : null}
                            </span>
                            {item.source !== "manual" ? (
                              <span className="text-xs text-muted-foreground">
                                from {item.source}
                              </span>
                            ) : null}
                          </button>
                          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                            {item.quantity}
                            {normalizeUnitText(item.unit) ? ` · ${normalizeUnitText(item.unit)}` : ""}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${item.name}`}
                            onClick={() => setEditing(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </Fragment>
          ))}
        </div>
      )}

      {totalChecked > 0 ? (
        <div
          className={cn(
            "sticky z-30 -mx-3 border-t bg-background/95 px-3 py-2.5 backdrop-blur md:bottom-0 md:-mx-6 md:px-6",
            fullscreen ? "bottom-0" : "bottom-16",
          )}
          style={
            fullscreen
              ? { paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }
              : undefined
          }
        >
          <Button size="lg" className="w-full" onClick={clearChecked}>
            <ListChecks /> Finish shopping · {totalChecked}
          </Button>
        </div>
      ) : null}

      <AddGrocerySheet
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) {
            setAddInitialName(null);
            setAddInitialTab("manual");
          }
        }}
        inventory={inventory}
        recipes={recipes}
        categories={pickerCategories}
        stores={stores}
        aisles={aisles}
        initialName={addInitialName}
        initialTab={addInitialTab}
        onAdded={() => {
          setQuery("");
          router.refresh();
        }}
      />

      {editing ? (
        <ItemDialog
          key={editing.id}
          item={editing}
          stores={stores}
          membership={Array.from(itemStoreMap.get(editing.id) ?? [])}
          aisles={aisles}
          assignments={assignments}
          rememberedAisles={rememberedAisles}
          categories={pickerCategories}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onChanged={(patch) => patchLocal(editing.id, patch)}
          onDeleted={() => {
            const removed = editing;
            if (!removed) return;
            setDeletedIds((current) => ({ ...current, [removed.id]: true }));
            setEditing(null);
            void (async () => {
              const result = await deleteGroceryItem(removed.id);
              if (!result.ok) {
                setDeletedIds((current) => {
                  const copy = { ...current };
                  delete copy[removed.id];
                  return copy;
                });
                toast.error(result.error);
                return;
              }
              toast.success(`${removed.name} removed`);
              router.refresh();
            })();
          }}
        />
      ) : null}
    </div>
  );
}
