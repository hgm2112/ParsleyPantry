"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Minus, Plus, Search, Tag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addGroceryItem,
  addManyGroceryItems,
  assignAisle,
  setGroceryItemStores,
  setItemStoreAisle,
} from "@/app/(app)/grocery/actions";
import type { AddGroceryInput } from "@/app/(app)/grocery/actions";
import { parseQuantityText } from "@/lib/stock";
import { groupByItem } from "@/lib/batches";
import { cn } from "@/lib/utils";
import type { CategoryRow, InventoryEntry, StoreAisleRow, StoreRow } from "@/lib/types";
import type { GroceryRecipe } from "@/components/grocery/grocery-view";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inventory: InventoryEntry[];
  recipes: GroceryRecipe[];
  categories: CategoryRow[];
  stores: StoreRow[];
  aisles: StoreAisleRow[];
  /** When opened from the search box, prefill the manual name. */
  initialName?: string | null;
  /** Which tab to show when opened. Defaults to manual. */
  initialTab?: "manual" | "inventory" | "recipe";
  onAdded: () => void;
};

export function AddGrocerySheet({
  open,
  onOpenChange,
  inventory,
  recipes,
  categories,
  stores,
  aisles,
  initialName,
  initialTab = "manual",
  onAdded,
}: Props) {
  const [tab, setTab] = useState<"manual" | "inventory" | "recipe">(initialTab);
  const [search, setSearch] = useState("");
  const [manualName, setManualName] = useState(initialName ?? "");
  const [manualQuantity, setManualQuantity] = useState(1);
  const [manualUnit, setManualUnit] = useState("");
  const [manualCategory, setManualCategory] = useState("__none");
  const [saleOnly, setSaleOnly] = useState(false);
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [aisleByStore, setAisleByStore] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [recipeBusy, setRecipeBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setManualName(initialName ?? "");
    setManualQuantity(1);
    setManualUnit("");
    setManualCategory("__none");
    setSaleOnly(false);
    setStoreIds([]);
    setAisleByStore({});
    setSearch("");
  }, [open, initialName, initialTab]);

  const storeAisles = (storeId: string) =>
    aisles
      .filter((aisle) => aisle.store_id === storeId)
      .sort((a, b) => a.sort_order - b.sort_order);

  function toggleStore(storeId: string) {
    setStoreIds((current) =>
      current.includes(storeId)
        ? current.filter((id) => id !== storeId)
        : [...current, storeId],
    );
  }

  function reset() {
    setTab("manual");
    setSearch("");
    setManualName("");
    setManualQuantity(1);
    setManualUnit("");
    setManualCategory("__none");
    setSaleOnly(false);
    setStoreIds([]);
    setAisleByStore({});
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  const filteredInventory = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const groups = groupByItem(inventory).filter((group) => {
      if (!needle) return true;
      return (
        group.item.name.toLowerCase().includes(needle) ||
        (group.item.barcode ?? "").includes(needle)
      );
    });
    return groups.sort((a, b) => a.item.name.localeCompare(b.item.name));
  }, [inventory, search]);

  async function addFromInventory(group: import("@/lib/batches").ItemGroup) {
    const result = await addGroceryItem({
      itemId: group.item.id,
      name: group.item.name,
      quantity: 1,
      unit: group.item.unit,
      source: "manual",
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      result.data.created
        ? `${result.data.name} added to list`
        : `${result.data.name} is already on the list`,
    );
    setSearch("");
    onAdded();
  }

  async function addFromRecipe(recipe: GroceryRecipe) {
    setRecipeBusy(recipe.id);
    const inputs: AddGroceryInput[] = recipe.recipe_ingredients
      .filter((ingredient) => ingredient.on_shopping_list)
      .map((ingredient) => {
        const parsed = parseQuantityText(ingredient.quantity_text);
        return {
          itemId: ingredient.item_id,
          name: ingredient.name,
          quantity: parsed.quantity,
          unit: parsed.unit,
          source: "recipe",
        };
      });

    const result = await addManyGroceryItems(inputs);
    setRecipeBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const { added, skipped } = result.data;
    toast.success(
      added === 0 && skipped > 0
        ? "Everything from that recipe is already on the list"
        : `${added} ingredient${added === 1 ? "" : "s"} from ${recipe.name} added${skipped ? ` · ${skipped} already listed` : ""}`,
    );
    onAdded();
  }

  async function addManual(event?: React.FormEvent) {
    event?.preventDefault();
    const name = manualName.trim();
    if (!name) return;
    setBusy(true);
    const result = await addGroceryItem({
      name,
      quantity: manualQuantity || 1,
      unit: manualUnit.trim() || null,
      categoryId: manualCategory === "__none" ? null : manualCategory,
      saleOnly,
      source: "manual",
    });
    if (!result.ok) {
      setBusy(false);
      toast.error(result.error);
      return;
    }

    if (storeIds.length > 0) {
      const storeResult = await setGroceryItemStores(result.data.id, storeIds);
      if (!storeResult.ok) {
        setBusy(false);
        toast.error(storeResult.error);
        return;
      }
      for (const storeId of storeIds) {
        const aisleId = aisleByStore[storeId];
        if (!aisleId) continue;
        const aisleResult = result.data.itemId
          ? await setItemStoreAisle(result.data.itemId, storeId, aisleId)
          : await assignAisle(result.data.id, storeId, aisleId);
        if (!aisleResult.ok) {
          setBusy(false);
          toast.error(aisleResult.error);
          return;
        }
      }
    }

    setBusy(false);
    toast.success(result.data.created ? `${name} added` : `${name} is already on the list`);
    reset();
    onOpenChange(false);
    onAdded();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto gap-3">
        <DialogHeader>
          <DialogTitle>Add item</DialogTitle>
          <DialogDescription className="sr-only">
            Add an item to your shopping list.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab((value as "manual" | "inventory" | "recipe") ?? "manual")}
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="manual">Manual</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="recipe">Recipe</TabsTrigger>
          </TabsList>

          <TabsContent value="manual" className="space-y-3 pt-3">
            <form onSubmit={addManual} className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="add-item-name">Item name</Label>
                <Input
                  id="add-item-name"
                  aria-label="Item name"
                  value={manualName}
                  onChange={(event) => setManualName(event.target.value)}
                  placeholder="Item name"
                  className="h-10 w-full"
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <div className="flex w-full items-center gap-2">
                  <div className="flex w-full items-center gap-1 sm:w-auto sm:shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Decrease quantity"
                      onClick={() => setManualQuantity((value) => Math.max(0, value - 1))}
                      className="h-9 flex-1 !border-primary !bg-primary/10 !text-primary !transition-none hover:!bg-primary hover:!text-primary-foreground active:!bg-primary active:!text-primary-foreground sm:h-8 sm:w-11 sm:flex-none"
                    >
                      <Minus />
                    </Button>
                    <span className="min-w-10 text-center text-base font-extrabold tabular-nums">
                      {manualQuantity}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Increase quantity"
                      onClick={() => setManualQuantity((value) => value + 1)}
                      className="h-9 flex-1 !border-primary !bg-primary/10 !text-primary !transition-none hover:!bg-primary hover:!text-primary-foreground active:!bg-primary active:!text-primary-foreground sm:h-8 sm:w-11 sm:flex-none"
                    >
                      <Plus />
                    </Button>
                  </div>
                  <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
                    <Label htmlFor="add-item-unit-desktop" className="shrink-0 text-muted-foreground">
                      Unit
                    </Label>
                    <Input
                      id="add-item-unit-desktop"
                      aria-label="Unit"
                      value={manualUnit}
                      onChange={(event) => setManualUnit(event.target.value)}
                      placeholder="lb"
                      className="h-9 min-w-0 w-full px-2 text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label="Only buy if on sale"
                    aria-pressed={saleOnly}
                    onClick={() => setSaleOnly((value) => !value)}
                    className={cn(
                      "hidden h-9 shrink-0 gap-1.5 px-3 sm:inline-flex",
                      saleOnly &&
                        "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900",
                    )}
                  >
                    <Tag className="h-4 w-4" />
                    Sale only
                  </Button>
                </div>

                <div className="flex w-full items-center gap-2 sm:hidden">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Label htmlFor="add-item-unit-mobile" className="shrink-0 text-muted-foreground">
                      Unit
                    </Label>
                    <Input
                      id="add-item-unit-mobile"
                      aria-label="Unit"
                      value={manualUnit}
                      onChange={(event) => setManualUnit(event.target.value)}
                      placeholder="lb"
                      className="h-9 min-w-0 w-full px-2 text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label="Only buy if on sale"
                    aria-pressed={saleOnly}
                    onClick={() => setSaleOnly((value) => !value)}
                    className={cn(
                      "h-9 shrink-0 gap-1.5 px-3",
                      saleOnly &&
                        "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900",
                    )}
                  >
                    <Tag className="h-4 w-4" />
                    Sale only
                  </Button>
                </div>
              </div>

              {stores.length > 0 ? (
                <div className="space-y-2">
                  <Label>Buy at</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {stores.map((store) => {
                      const on = storeIds.includes(store.id);
                      return (
                        <button
                          key={store.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleStore(store.id)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-sm font-semibold transition-colors",
                            on
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-background text-muted-foreground hover:bg-accent",
                          )}
                        >
                          {store.name}
                        </button>
                      );
                    })}
                  </div>
                  {storeIds.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Not filed to a store yet — it will show under &quot;Any store&quot;.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {storeIds.map((storeId) => {
                const store = stores.find((entry) => entry.id === storeId);
                const options = storeAisles(storeId);
                if (!store || !store.use_aisles || options.length === 0) return null;
                return (
                  <div key={storeId} className="space-y-2">
                    <Label>Aisle at {store.name}</Label>
                    <Select
                      value={aisleByStore[storeId] ?? "__none"}
                      items={[
                        { value: "__none", label: "No aisle" },
                        ...options.map((aisle) => ({ value: aisle.id, label: aisle.name })),
                      ]}
                      onValueChange={(next) =>
                        setAisleByStore((current) => ({
                          ...current,
                          [storeId]: !next || next === "__none" ? null : next,
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="No aisle" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">No aisle</SelectItem>
                        {options.map((aisle) => (
                          <SelectItem key={aisle.id} value={aisle.id}>
                            {aisle.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}

              <div className="space-y-2">
                <Label>Category</Label>
                <Select
                  value={manualCategory}
                  items={[
                    { value: "__none", label: "None" },
                    ...categories.map((category) => ({ value: category.id, label: category.name })),
                  ]}
                  onValueChange={(value) => setManualCategory(value ?? "__none")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">None</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <DialogFooter>
                <Button type="submit" className="h-11 w-full sm:h-9" disabled={busy || !manualName.trim()}>
                  {busy ? <Loader2 className="animate-spin" /> : <Plus />}
                  Add to list
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="inventory" className="space-y-2 pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your pantry"
                className="pl-8"
              />
            </div>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
              {filteredInventory.length === 0 ? (
                <li className="px-3 py-4 text-center text-sm text-muted-foreground">No pantry items match.</li>
              ) : (
                filteredInventory.map((group) => (
                  <li key={group.item.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{group.item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {group.totalQuantity} left · {group.locations.join(", ")}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => void addFromInventory(group)}>
                      <Plus /> Add
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </TabsContent>

          <TabsContent value="recipe" className="space-y-2 pt-3">
            <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
              {recipes.length === 0 ? (
                <li className="px-3 py-4 text-center text-sm text-muted-foreground">No recipes yet — create one first.</li>
              ) : (
                recipes.map((recipe) => (
                  <li key={recipe.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{recipe.name}</p>
                      <p className="text-xs text-muted-foreground">{recipe.recipe_ingredients.length} ingredients</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={recipeBusy === recipe.id}
                      onClick={() => void addFromRecipe(recipe)}
                    >
                      {recipeBusy === recipe.id ? <Loader2 className="animate-spin" /> : <Plus />}
                      Add all
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
