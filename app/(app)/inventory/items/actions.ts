"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireDal } from "@/lib/auth";
import { resolveCanonicalRoot } from "@/lib/canonical-db";
import type { ActionResult } from "@/app/(app)/inventory/actions";
import type { ItemRow, Location } from "@/lib/types";

const updateSchema = z.object({
  itemId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().max(160).nullish(),
  barcode: z
    .string()
    .trim()
    .max(64)
    .nullish()
    .transform((v) => (v ? v : null)),
  canonicalName: z.string().trim().max(160).nullish(),
  defaultLocation: z.enum(["pantry", "fridge", "freezer"]),
  unit: z.string().trim().max(32).nullish(),
  packSize: z.number().int().min(2).max(9999).nullish(),
  packUnit: z.string().trim().max(32).nullish(),
  lowThreshold: z.number().min(0).max(9999).nullish(),
  autoRestock: z.boolean(),
});

export type CatalogItem = ItemRow & {
  canonical_name: string | null;
  batch_count: number;
  total_quantity: number;
  stock_unit: string | null;
};

export async function listCatalogItems(): Promise<CatalogItem[]> {
  const { supabase, householdId } = await requireDal();
  const [{ data: items }, { data: canonicals }, { data: rows }, { data: groceryRows }] = await Promise.all([
    supabase
      .from("items")
      .select("*")
      .eq("household_id", householdId)
      .order("name", { ascending: true }),
    supabase
      .from("items")
      .select("id,name")
      .eq("household_id", householdId)
      .is("canonical_item_id", null),
    supabase
      .from("inventory")
      .select("item_id, quantity")
      .eq("household_id", householdId)
      .gt("quantity", 0),
    supabase
      .from("grocery_items")
      .select("item_id")
      .eq("household_id", householdId)
      .not("item_id", "is", null),
  ]);

  const canonicalNameById = new Map<string, string>();
  for (const c of (canonicals ?? []) as { id: string; name: string }[]) {
    canonicalNameById.set(c.id, c.name);
  }

  const counts = new Map<string, { batch_count: number; total_quantity: number }>();
  for (const row of (rows ?? []) as { item_id: string; quantity: number }[]) {
    const prev = counts.get(row.item_id) ?? { batch_count: 0, total_quantity: 0 };
    prev.batch_count += 1;
    prev.total_quantity += Number(row.quantity) || 0;
    counts.set(row.item_id, prev);
  }

  const onGrocery = new Set<string>();
  for (const row of (groceryRows ?? []) as { item_id: string | null }[]) {
    if (row.item_id) onGrocery.add(row.item_id);
  }

  return ((items ?? []) as ItemRow[])
    .map((item) => {
      const c = counts.get(item.id);
      const canonicalId = item.canonical_item_id ?? item.id;
      const stockUnit = item.pack_size != null && item.pack_size > 1
        ? (item.pack_unit?.trim() || "pieces")
        : (item.unit?.trim() || null);
      return {
        ...item,
        canonical_name: canonicalNameById.get(canonicalId) ?? null,
        batch_count: c?.batch_count ?? 0,
        total_quantity: c?.total_quantity ?? 0,
        stock_unit: stockUnit,
      };
    })
    .filter((item) => Boolean(item.barcode) || item.batch_count > 0 || onGrocery.has(item.id) || onGrocery.has(item.canonical_item_id ?? item.id));
}

export async function updateCatalogItem(
  raw: z.input<typeof updateSchema>,
): Promise<ActionResult<{ item: ItemRow }>> {
  try {
    const parsed = updateSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
    const input = parsed.data;
    const { supabase, householdId, user } = await requireDal();

    const { data: existing } = await supabase
      .from("items")
      .select("*")
      .eq("household_id", householdId)
      .eq("id", input.itemId)
      .maybeSingle();
    const item = existing as ItemRow | null;
    if (!item) return { ok: false, error: "Item not found" };

    if (input.barcode) {
      const { data: owner } = await supabase
        .from("items")
        .select("id,name")
        .eq("household_id", householdId)
        .eq("barcode", input.barcode)
        .maybeSingle();
      const ownerRow = owner as { id: string; name: string } | null;
      if (ownerRow && ownerRow.id !== item.id) {
        return { ok: false, error: `Barcode is already linked to "${ownerRow.name}". Use "Move barcode" to reassign it.` };
      }
    }

    const canonicalName = input.canonicalName?.trim() || null;
    const canonicalRoot = canonicalName
      ? await resolveCanonicalRoot(supabase, householdId, canonicalName, {
          location: input.defaultLocation as Location,
          createdBy: user.id,
        })
      : null;

    const finalPatch: Record<string, unknown> = {
      name: input.name.trim(),
      brand: input.brand?.trim() || null,
      barcode: input.barcode,
      default_location: input.defaultLocation as Location,
      unit: input.unit?.trim() || null,
      pack_size: input.packSize ?? null,
      pack_unit: input.packSize ? (input.packUnit?.trim() || "pieces") : null,
      low_threshold: input.lowThreshold ?? null,
      auto_restock: input.autoRestock,
    };

    // Canonical mapping: empty = clear mapping (item becomes its own root).
    if (input.canonicalName !== undefined) {
      finalPatch.canonical_item_id =
        canonicalRoot && canonicalRoot.id !== item.id ? canonicalRoot.id : null;
    }

    const { data: updated, error } = await supabase
      .from("items")
      .update(finalPatch)
      .eq("id", item.id)
      .eq("household_id", householdId)
      .select("*")
      .single();
    if (error || !updated) return { ok: false, error: error?.message ?? "Could not save item" };

    revalidatePath("/inventory");
    revalidatePath("/inventory/items");
    revalidatePath(`/inventory/${item.id}`);
    return { ok: true, data: { item: updated as ItemRow } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not save item" };
  }
}

export async function moveBarcodeToItem(input: {
  barcode: string;
  targetItemId: string;
}): Promise<ActionResult<{ movedFrom: string | null }>> {
  try {
    const barcode = input.barcode.trim();
    if (!barcode) return { ok: false, error: "Barcode is required" };
    const { supabase, householdId } = await requireDal();

    const { data: target } = await supabase
      .from("items")
      .select("id")
      .eq("household_id", householdId)
      .eq("id", input.targetItemId)
      .maybeSingle();
    if (!target) return { ok: false, error: "Item not found" };

    const { data: owner } = await supabase
      .from("items")
      .select("id,name")
      .eq("household_id", householdId)
      .eq("barcode", barcode)
      .maybeSingle();
    const ownerRow = owner as { id: string; name: string } | null;

    if (ownerRow && ownerRow.id !== input.targetItemId) {
      await supabase
        .from("items")
        .update({ barcode: null })
        .eq("id", ownerRow.id)
        .eq("household_id", householdId);
    }

    const { error } = await supabase
      .from("items")
      .update({ barcode })
      .eq("id", input.targetItemId)
      .eq("household_id", householdId);
    if (error) return { ok: false, error: error.message };

    revalidatePath("/inventory");
    revalidatePath("/inventory/items");
    revalidatePath(`/inventory/${input.targetItemId}`);
    if (ownerRow) revalidatePath(`/inventory/${ownerRow.id}`);
    return { ok: true, data: { movedFrom: ownerRow?.name ?? null } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not move barcode" };
  }
}
