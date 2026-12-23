import type { InventoryRow, ItemRow } from "@/lib/types";

export function isLowStock(
  inventory: Pick<InventoryRow, "quantity" | "is_low">,
  item: Pick<ItemRow, "low_threshold"> | null | undefined,
): boolean {
  if (inventory.is_low) return true;
  if (item?.low_threshold != null) return inventory.quantity <= item.low_threshold;
  return false;
}

/** Expiration of merged stock should always show the earliest date. */
export function earliest(
  a: string | null | undefined,
  b: string | null | undefined,
): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a <= b ? a : b;
}

/** Stock pool key: reservations and stock buckets are per item+unit. */
export function stockPoolKey(itemId: string, unit: string | null): string {
  return `${itemId}__${(unit ?? "").toLowerCase()}`;
}

/** Pieces one purchased pack adds (1 = the item is not a pack item). */
export function packMultiplier(
  item: Pick<ItemRow, "pack_size"> | null | undefined,
): number {
  return item?.pack_size != null && item.pack_size > 1 ? item.pack_size : 1;
}

/** The name one piece inside a pack is stored under ("eggs", "packets"). */
export function packUnitLabel(
  item: Pick<ItemRow, "pack_unit"> | null | undefined,
): string {
  return item?.pack_unit?.trim() || "pieces";
}

/** True when the item is a pack item and the piece count is a whole pack. */
export function packCount(
  quantity: number,
  item: Pick<ItemRow, "pack_size"> | null | undefined,
): number | null {
  const size = item?.pack_size;
  if (size == null || size <= 1 || quantity <= 0) return null;
  const packs = quantity / size;
  return Number.isInteger(packs) ? packs : null;
}

/** "(1 box)" → keep to the generic pack wording in UI. */
export function packHintText(
  quantity: number,
  item: Pick<ItemRow, "pack_size"> | null | undefined,
): string | null {
  const packs = packCount(quantity, item);
  return packs ? `${packs} pack${packs === 1 ? "" : "s"}` : null;
}

const WEIGHT_TO_IMPERIAL: Record<string, { unit: string; factor: number }> = {
  g: { unit: "oz", factor: 1 / 28.3495 },
  gr: { unit: "oz", factor: 1 / 28.3495 },
  gram: { unit: "oz", factor: 1 / 28.3495 },
  grams: { unit: "oz", factor: 1 / 28.3495 },
  kg: { unit: "lb", factor: 2.20462 },
};

export function trimDecimal(value: number): string {
  return value % 1 === 0 ? String(value) : value.toFixed(1);
}

/** True for sized units like "3 oz" / "16 fl oz" where package-info would be redundant. */
export function isFixedSizeUnit(unit: string | null | undefined): boolean {
  if (!unit) return false;
  const match = unit.trim().match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
  if (!match) return false;
  const rest = match[2]!.trim().toLowerCase().replace(/\.$/, "");
  // Plain counts (6 ea, 12 ct) are confusing input, not a fixed-size container.
  return !/^(ea|each|ct|count|piece|pieces|pc|pcs|item|items)$/.test(rest);
}

export function formatPackageInfo(
  packageQuantity: number | null | undefined,
  packageUnit: string | null | undefined,
  mathUnit: string | null | undefined,
): string | null {
  if (packageQuantity == null || !Number.isFinite(packageQuantity) || packageQuantity <= 0) return null;
  const unit = (packageUnit ?? "").trim();
  if (!unit) return null;
  const qty = trimDecimal(packageQuantity);
  const mathIsWeight = weightFactorOf(mathUnit ?? null) != null;
  const pkgIsWeight = weightFactorOf(unit) != null;
  if (mathIsWeight && !pkgIsWeight) return `approx. ${qty} ${unit}`;
  return `${qty} ${unit}`;
}

const WEIGHT_TO_OZ: Record<string, number> = {
  oz: 1,
  ounce: 1,
  ounces: 1,
  lb: 16,
  lbs: 16,
  pound: 16,
  pounds: 16,
};

/**
 * One row's unit is a *container*, and it often carries that container's size
 * ("6 oz" can, "1.44 lbs" pack, "4 ea" sleeve) because the scan prefill copies
 * the product size into Unit. This is the size of one container.
 */
export function unitPackSize(unit: string | null): number {
  if (!unit) return 1;
  const match = unit.trim().match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
  if (!match) return 1;
  const size = Number(match[1]);
  return Number.isFinite(size) && size > 0 ? size : 1;
}

/** Weight factor of a unit that names a weight ("8oz", "1.44 lbs", "oz"). */
function weightFactorOf(unit: string | null): number | null {
  if (!unit) return null;
  const tokens = unit
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .split(/[\s/]+/);
  for (const token of tokens) {
    const factor = WEIGHT_TO_OZ[token];
    if (factor != null) return factor;
  }
  return null;
}

const SIZE_TOKENS = new Set([
  "oz",
  "ounce",
  "ounces",
  "lb",
  "lbs",
  "pound",
  "pounds",
  "g",
  "gr",
  "gram",
  "grams",
  "kg",
  "kgs",
  "ml",
  "l",
  "liter",
  "liters",
  "litre",
  "litres",
  "gal",
  "gallon",
  "gallons",
  "qt",
  "quart",
  "quarts",
  "pt",
  "pint",
  "pints",
  "fl",
]);

function trimUnitNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Parses pack-count patterns like "24 x 12 oz" / "12x355 ml".
 */
export function parsePackCountText(
  value: string | null | undefined,
): { packCount: number; eachSize: string | null } | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const m = raw.match(/^(\d+)\s*[x×]\s*(.+)$/i);
  if (!m) return null;
  const packCount = Number(m[1]);
  if (!Number.isFinite(packCount) || packCount <= 1) return null;
  const eachSize = m[2]?.trim() || null;
  return { packCount, eachSize };
}

/**
 * Legacy guard: weight/volume-only units like "3 lb" or "500 g" should not live
 * in the descriptor Unit field. Returns parsed package amount/unit when the whole
 * string is just a measurement (no descriptor word like "can"/"bag").
 */
export function parseWeightOnlyUnit(
  unit: string | null | undefined,
): { quantity: number; unit: string } | null {
  const raw = (unit ?? "").trim().replace(/\.$/, "");
  if (!raw) return null;
  const m = raw.match(
    /^(\d+(?:[.,]\d+)?)\s*(fl\s*oz|oz|ounce|ounces|lb|lbs|pound|pounds|kg|kgs|kilogram|kilograms|g|gr|gram|grams|ml|cl|l|liter|liters|litre|litres)\s*$/i,
  );
  if (!m) return null;
  const quantity = Number(m[1]!.replace(",", "."));
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const token = m[2]!.toLowerCase().replace(/\s+/g, " ");
  const normalized =
    token === "ounce" || token === "ounces"
      ? "oz"
      : token === "pound" || token === "pounds" || token === "lbs"
        ? "lb"
        : token === "kilogram" || token === "kilograms" || token === "kgs"
          ? "kg"
          : token === "gram" || token === "grams" || token === "gr"
            ? "g"
            : token === "liter" || token === "liters" || token === "litre" || token === "litres"
              ? "l"
              : token;
  return { quantity, unit: normalized };
}

/**
 * Display-side unit normalization. No DB change, no canonical base units.
 * - Strips metric parens from mixed strings ("12 oz (340 g)" -> "12 oz")
 * - Converts lone metric strings OFF returns ("340 g" -> "12 oz", "500 ml" -> "16.9 fl oz")
 * - Leaves non-metric/count/container units alone ("16 oz can", "18 potatoes")
 * - Returns "" for unknown/guessy values ("various")
 */
export function normalizeUnitText(unit: string | null | undefined): string {
  const raw = (unit ?? "").trim();
  if (!raw) return "";
  if (/^(various|unknown|n\/a|na|-+)$/i.test(raw)) return "";

  // Strip a metric parenthetical from mixed strings like "12 oz (340 g)".
  const withoutParen = raw
    .replace(/\s*\(([^)]*(?:\b(?:g|gr|gram|grams|kg|kgs|kilogram|kilograms|ml|l|liter|liters|litre|litres|cl)\b)[^)]*)\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = withoutParen || raw;

  // Convert lone metric weight/volume values.
  const m = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilogram|kilograms|g|gr|gram|grams|ml|cl|l|liter|liters|litre|litres)\.?$/i);
  if (!m) return cleaned;

  const amount = Number(m[1]!.replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return cleaned;
  const token = m[2]!.toLowerCase();

  if (token === "kg" || token === "kgs" || token === "kilogram" || token === "kilograms") {
    const lb = amount * 2.20462;
    return `${trimUnitNumber(lb)} lb`;
  }

  if (token === "g" || token === "gr" || token === "gram" || token === "grams") {
    const oz = amount / 28.3495;
    if (oz >= 16) return `${trimUnitNumber(oz / 16)} lb`;
    return `${trimUnitNumber(oz)} oz`;
  }

  if (token === "ml") {
    const floz = amount / 29.5735;
    return `${trimUnitNumber(floz)} fl oz`;
  }

  if (token === "cl") {
    const floz = (amount * 10) / 29.5735;
    return `${trimUnitNumber(floz)} fl oz`;
  }

  if (token === "l" || token === "liter" || token === "liters" || token === "litre" || token === "litres") {
    const floz = (amount * 1000) / 29.5735;
    return `${trimUnitNumber(floz)} fl oz`;
  }

  return cleaned;
}

/**
 * Detects the common "count typed into the unit" mistake, e.g. "6ea" / "12 buns"
 * / "2 cups" (quantity 1, unit "6ea"). Returns the suggested split so the UI can
 * offer a one-click fix. Real weight/size units like "16 oz", "2 lb", "500 g"
 * return null and are left alone.
 */
export function suggestQtyUnitFix(
  unit: string | null | undefined,
): { quantity: number; unit: string } | null {
  const trimmed = (unit ?? "").trim();
  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(.+)$/);
  if (!match) return null;
  const quantity = Number(match[1]);
  const rest = match[2].trim();
  if (!Number.isFinite(quantity) || quantity <= 0 || !rest) return null;
  if (weightFactorOf(trimmed) != null) return null;
  const restTokens = rest
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .split(/[\s/]+/)
    .filter(Boolean);
  if (restTokens.some((t) => SIZE_TOKENS.has(t))) return null;
  return { quantity, unit: rest };
}

/**
 * Ounces of stock in `quantity` containers of `unit`. A sized unit multiplies:
 * 3 × "6 oz" is 18 oz, not 3 oz.
 */
export function toOunces(quantity: number, unit: string | null): number | null {
  const factor = weightFactorOf(unit);
  if (factor == null) return null;
  return quantity * unitPackSize(unit) * factor;
}

/** Inverse of toOunces: how many containers of `targetUnit` hold `ounces`. */
export function fromOunces(ounces: number, targetUnit: string | null): number | null {
  const factor = weightFactorOf(targetUnit);
  if (factor == null) return null;
  return ounces / (factor * unitPackSize(targetUnit));
}

/**
 * Pill texts for an inventory quantity: quantity text and unit text.
 * Metric/gram units are normalized for display (no DB change).
 */
export function displayQtyUnit(
  quantity: number,
  unit: string | null,
): { qtyText: string; unitText: string | null } {
  if (!unit) return { qtyText: trimDecimal(quantity), unitText: null };
  const cleaned = normalizeUnitText(unit);
  if (!cleaned) return { qtyText: trimDecimal(quantity), unitText: null };

  const normalized = cleaned.trim().toLowerCase();
  const bare = WEIGHT_TO_IMPERIAL[normalized];
  if (bare) {
    return {
      qtyText: trimDecimal(Math.round(quantity * bare.factor * 10) / 10),
      unitText: bare.unit.toUpperCase(),
    };
  }

  const pack = normalized.match(/^(\d+(?:\.\d+)?)\s*(g|gr|grams?|kg)\.?$/);
  if (pack && pack[1]) {
    const factor =
      pack[2] === "kg" ? WEIGHT_TO_IMPERIAL.kg! : WEIGHT_TO_IMPERIAL.g!;
    const amount = Math.round(Number(pack[1]) * factor.factor * 10) / 10;
    return {
      qtyText: trimDecimal(quantity),
      unitText: `${trimDecimal(amount)} ${factor.unit.toUpperCase()}`,
    };
  }

  return { qtyText: trimDecimal(quantity), unitText: cleaned.trim().toUpperCase() };
}

/**
 * Write-time counterpart of displayQtyUnit: metric weights are stored in
 * imperial. Bare g/gr/gram(s)/kg convert the quantity; pack-size text
 * ("206 g") converts the unit text; anything else passes through trimmed.
 */
export function toImperialStock(
  quantity: number,
  unit: string | null,
): { quantity: number; unit: string | null } {
  if (!unit) return { quantity, unit };
  const normalized = unit.trim().toLowerCase();

  const bare = WEIGHT_TO_IMPERIAL[normalized];
  if (bare) {
    return {
      quantity: Math.round(quantity * bare.factor * 10) / 10,
      unit: bare.unit,
    };
  }

  const pack = normalized.match(/^(\d+(?:\.\d+)?)\s*(g|gr|grams?|kg)\.?$/);
  if (pack && pack[1]) {
    const factor =
      pack[2] === "kg" ? WEIGHT_TO_IMPERIAL.kg! : WEIGHT_TO_IMPERIAL.g!;
    const amount = Math.round(Number(pack[1]) * factor.factor * 10) / 10;
    return { quantity, unit: `${trimDecimal(amount)} ${factor.unit}` };
  }

  return { quantity, unit: unit.trim() };
}

/** Multiplication factor to imperial for bare metric units (g/kg), else null. */
export function imperialFactor(unit: string | null): number | null {
  if (!unit) return null;
  const bare = WEIGHT_TO_IMPERIAL[unit.trim().toLowerCase()];
  return bare ? bare.factor : null;
}

/** Normalizes a "num unit" text to imperial ("206 g" -> "7.3 oz"). */
export function toImperialText(text: string): string {
  const trimmed = text.trim();
  const parsed = parseQuantityText(trimmed);
  const bare = WEIGHT_TO_IMPERIAL[(parsed.unit ?? "").toLowerCase()];
  if (!/^\d/.test(trimmed) || !parsed.unit || !bare) return trimmed;
  const converted = Math.round(parsed.quantity * bare.factor * 10) / 10;
  return `${trimDecimal(converted)} ${bare.unit}`;
}

/** "6 oz" -> { quantity: 6, unit: "oz" } */
export function parseQuantityText(text: string): {
  quantity: number;
  unit: string | null;
} {
  const trimmed = text.trim();
  if (!trimmed) return { quantity: 1, unit: null };

  const match = trimmed.match(/^([\d\s\/\-\.]+)\s*(.*)$/);
  if (!match) return { quantity: 1, unit: trimmed || null };

  const numStr = match[1].trim();
  const unit = match[2]?.trim() || null;

  let quantity = 1;

  // mixed number: "1 1/2", "1-1/2", "1 1/2"
  const mixed = numStr.match(/^(\d+)[ \s\-]+(\d+)\/(\d+)$/);
  if (mixed) {
    quantity = parseInt(mixed[1], 10) + parseInt(mixed[2], 10) / parseInt(mixed[3], 10);
  } else {
    // simple fraction "3/4"
    const frac = numStr.match(/^(\d+)\/(\d+)$/);
    if (frac) {
      quantity = parseInt(frac[1], 10) / parseInt(frac[2], 10);
    } else {
      // decimal / int
      quantity = parseFloat(numStr) || 1;
    }
  }

  return { quantity: quantity || 1, unit };
}

export function splitNameAndQuantity(full: string): { name: string; quantity: string } {
  const trimmed = full.trim();
  const match = trimmed.match(/^(.*?)\s+([\d\/][\d\/\.\s]*(?:[a-zA-Z]+)?)$/i);
  if (match) {
    const potentialQty = match[2];
    const p = parseQuantityText(potentialQty);
    if (p.quantity > 0 && p.unit) {
      return { name: match[1].trim(), quantity: potentialQty };
    }
  }
  return { name: trimmed, quantity: "" };
}
