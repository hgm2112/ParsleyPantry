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

  return ((items ?? []) as (ItemRow & { merged_into_item_id?: string | null })[])
    .filter((item) => !item.merged_into_item_id)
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
    if (canonicalName && !canonicalRoot) {
      return { ok: false, error: "Could not save the recipe-match name. Try again." };
    }
    if (canonicalRoot && canonicalName && canonicalRoot.name !== canonicalName) {
      await supabase
        .from("items")
        .update({ name: canonicalName })
        .eq("id", canonicalRoot.id)
        .eq("household_id", householdId);
    }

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

const mergeSchema = z.object({
  sourceItemId: z.string().uuid(),
  targetItemId: z.string().uuid(),
  finalName: z.string().trim().min(1).max(160),
  finalBrand: z.string().trim().max(160).nullish(),
  finalBarcode: z.string().trim().max(64).nullish().transform((v) => (v ? v : null)),
  finalCanonicalName: z.string().trim().max(160).nullish(),
  finalSubcategoryId: z.string().uuid().nullish(),
  finalDefaultLocation: z.enum(["pantry", "fridge", "freezer"]),
  finalUnit: z.string().trim().max(32).nullish(),
  finalPackSize: z.number().int().min(2).max(9999).nullish(),
  finalPackUnit: z.string().trim().max(32).nullish(),
  finalLowThreshold: z.number().min(0).max(9999).nullish(),
  finalAutoRestock: z.boolean(),
});

export async function mergeCatalogItems(
  raw: z.input<typeof mergeSchema>,
): Promise<ActionResult<{ keptId: string; mergedId: string }>> {
  try {
    const parsed = mergeSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
    const input = parsed.data;
    if (input.sourceItemId === input.targetItemId) return { ok: false, error: "Pick two different items" };

    const { supabase, householdId, user } = await requireDal();
    const [{ data: sourceData }, { data: targetData }] = await Promise.all([
      supabase.from("items").select("*").eq("household_id", householdId).eq("id", input.sourceItemId).maybeSingle(),
      supabase.from("items").select("*").eq("household_id", householdId).eq("id", input.targetItemId).maybeSingle(),
    ]);
    const source = sourceData as (ItemRow & { merged_into_item_id?: string | null }) | null;
    const target = targetData as (ItemRow & { merged_into_item_id?: string | null }) | null;
    if (!source || !target) return { ok: false, error: "Item not found" };
    if (source.merged_into_item_id || target.merged_into_item_id) {
      return { ok: false, error: "One of these items was already merged" };
    }

    // Barcode conflict: final barcode must not belong to a third item.
    if (input.finalBarcode) {
      const { data: owner } = await supabase
        .from("items")
        .select("id,name")
        .eq("household_id", householdId)
        .eq("barcode", input.finalBarcode)
        .maybeSingle();
      const ownerRow = owner as { id: string; name: string } | null;
      if (ownerRow && ownerRow.id !== source.id && ownerRow.id !== target.id) {
        return { ok: false, error: `Barcode is already linked to "${ownerRow.name}".` };
      }
    }

    const canonicalName = input.finalCanonicalName?.trim() || null;
    const canonicalRoot = canonicalName
      ? await resolveCanonicalRoot(supabase, householdId, canonicalName, {
          location: input.finalDefaultLocation as Location,
          createdBy: user.id,
        })
      : null;
    if (canonicalRoot && canonicalName && canonicalRoot.name !== canonicalName) {
      await supabase
        .from("items")
        .update({ name: canonicalName })
        .eq("id", canonicalRoot.id)
        .eq("household_id", householdId);
    }

    // Move inventory rows. On batch-key conflict, merge quantities into existing target row.
    const { data: sourceRows } = await supabase
      .from("inventory")
      .select("*")
      .eq("household_id", householdId)
      .eq("item_id", source.id);
    for (const row of (sourceRows ?? []) as any[]) {
      const { error: moveError } = await supabase
        .from("inventory")
        .update({ item_id: target.id })
        .eq("id", row.id)
        .eq("household_id", householdId);
      if (!moveError) continue;
      if (moveError.code !== "23505") return { ok: false, error: moveError.message };

      // Conflict: find matching target batch row and merge.
      let q = supabase
        .from("inventory")
        .select("*")
        .eq("household_id", householdId)
        .eq("item_id", target.id)
        .eq("location", row.location);
      q = row.expiration_date == null ? q.is("expiration_date", null) : q.eq("expiration_date", row.expiration_date);
      q = row.frozen_at == null ? q.is("frozen_at", null) : q.eq("frozen_at", row.frozen_at);
      q = row.freezer_duration_months == null ? q.is("freezer_duration_months", null) : q.eq("freezer_duration_months", row.freezer_duration_months);
      q = row.purchased_frozen == null ? q.is("purchased_frozen", null) : q.eq("purchased_frozen", row.purchased_frozen);
      q = q.eq("expiration_month_only", !!row.expiration_month_only);
      const { data: matches } = await q.limit(1);
      const match = (matches ?? [])[0] as any | undefined;
      if (!match) return { ok: false, error: "Could not merge a conflicting batch. No changes were completed safely." };
      await supabase
        .from("inventory")
        .update({ quantity: Number(match.quantity || 0) + Number(row.quantity || 0) })
        .eq("id", match.id)
        .eq("household_id", householdId);
      await supabase.from("inventory").delete().eq("id", row.id).eq("household_id", householdId);
    }

    // Repoint references.
    await supabase.from("grocery_items").update({ item_id: target.id }).eq("household_id", householdId).eq("item_id", source.id);
    await supabase.from("stock_holds").update({ item_id: target.id }).eq("household_id", householdId).eq("item_id", source.id);
    await supabase.from("product_preferences").update({ preferred_item_id: target.id }).eq("household_id", householdId).eq("preferred_item_id", source.id);
    await supabase.from("product_preferences").update({ canonical_item_id: target.id }).eq("household_id", householdId).eq("canonical_item_id", source.id);
    await supabase.from("items").update({ canonical_item_id: target.id }).eq("household_id", householdId).eq("canonical_item_id", source.id);

    // item_stores has unique (item_id, store_id) so merge carefully.
    const { data: sourceStores } = await supabase
      .from("item_stores")
      .select("store_id")
      .eq("household_id", householdId)
      .eq("item_id", source.id);
    for (const s of (sourceStores ?? []) as { store_id: string }[]) {
      const { error: upErr } = await supabase
        .from("item_stores")
        .upsert({ household_id: householdId, item_id: target.id, store_id: s.store_id }, { onConflict: "item_id,store_id" });
      if (upErr) {
        // ignore individual conflicts
      }
    }
    await supabase.from("item_stores").delete().eq("household_id", householdId).eq("item_id", source.id);

    // Apply final fields to target.
    const targetPatch: Record<string, unknown> = {
      name: input.finalName.trim(),
      brand: input.finalBrand?.trim() || null,
      barcode: input.finalBarcode,
      subcategory_id: input.finalSubcategoryId ?? null,
      default_location: input.finalDefaultLocation as Location,
      unit: input.finalUnit?.trim() || null,
      pack_size: input.finalPackSize ?? null,
      pack_unit: input.finalPackSize ? (input.finalPackUnit?.trim() || "pieces") : null,
      low_threshold: input.finalLowThreshold ?? null,
      auto_restock: input.finalAutoRestock,
    };
    if (input.finalCanonicalName !== undefined) {
      targetPatch.canonical_item_id = canonicalRoot && canonicalRoot.id !== target.id ? canonicalRoot.id : null;
    }
    await supabase.from("items").update(targetPatch).eq("id", target.id).eq("household_id", householdId);

    // Clear barcode on source so unique index doesn't block; then soft-merge mark it.
    await supabase.from("items").update({ barcode: null }).eq("id", source.id).eq("household_id", householdId);
    const { error: mergeMarkErr } = await supabase
      .from("items")
      .update({ merged_into_item_id: target.id, merged_at: new Date().toISOString() })
      .eq("id", source.id)
      .eq("household_id", householdId);

    // If migration not applied, fallback: hide by renaming? No. Return clear error.
    if (mergeMarkErr) {
      return { ok: false, error: `Merged references, but could not mark duplicate as merged (${mergeMarkErr.message}). Apply the local migration 20261223120000_item_merge_soft.sql.` };
    }

    revalidatePath("/inventory");
    revalidatePath("/inventory/items");
    revalidatePath(`/inventory/${target.id}`);
    return { ok: true, data: { keptId: target.id, mergedId: source.id } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not merge items" };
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
