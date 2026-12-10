# Sessions

Rolling journal of dev sessions — newest at top. Append an entry when wrapping
up and commit it with the session's work; git history is the source of truth
for "what changed", this is for "what's true now / what's next".

## 2026-12-10 — Stats redesign, plan-change tracking, Phase 2 achievements

**Shipped and pushed**
- **Stats page redesign** (`cb34e4b`): redesigned `components/stats/stats-view.tsx` + `lib/stats.ts` around current goals/summary (cooking habits, meal planning, pantry snapshot) in app theme. Added **Plan changes** tracking (future only) via `plan_change_events` + `supabase/migrations/20261209130000_plan_change_events.sql` (user ran migration); plan edits/swaps/clears are counted, mark made/unmade are not. Added **Eating out** box to Meal planning.
- **Phase 2 achievements + pantry tracking** (`8ecb8ed`): added rescue/clean-pantry-week tracking (future only) via `supabase/migrations/20261209133000_pantry_achievement_events.sql` (user ran migration). Rescue logged when consuming/marking-made deducts inventory expiring within 0–3 days. Stats page upserts a weekly pantry check (`pantry_week_checks`) for the current week (`expired_count` now). Achievements section shows rank + next-goal progress (meals/streak/variety/planning reliability/perfect weeks/rescues) and clean-pantry-week status.
- **Achievements redesign** (`888d34a`): replaced 3-tier/goal-bar UI with 5-rank journey (Sprout → Prep Cook → Home Chef → Sous Chef → Master Chef) + 6 milestone-ladder “Your paths” tracks + pantry stewardship banner + tracking footnote. Master Chef badge = star + Lucide `ChefHat`; Prep Cook badge uses knife/fork shapes from `public/knifefork2.svg` (plate excluded). Progress bars use visible unfilled track.

**Verified**: `npx tsc --noEmit` passed after edits; pre-push TypeScript hook passed on pushes.

**Durable notes**
- Plan-change/rescue/clean-pantry-week tracking are future-only (no backfill). Rescue rule: use/consume an inventory row with `expiration_date` within 0–3 days (`daysUntil >= 0 && <= 3`) before expiry.
- Clean Pantry Week is recorded when a week is checked and has 0 expired items (Stats upsert for current week).
- `app/(app)/inventory/actions.ts` has unrelated local uncommitted expiration-month-only/batch work; Phase 2 commit included only the rescue-tracking hunks for that file.

**Open / next**
- Unrelated local changes still uncommitted: inventory/expiry/freezer/type files + `supabase/migrations/20261125120000_inventory_expiration_month_only.sql`, and mockup PNG/HTML files (`batches-mockup.png`, `pantry-stats-redesign.html`, `pantry-achievements-redesign.html`).
- Carry-overs from prior sessions: wire/remove `components/home/batch-actions-sheet.tsx`; Quick Bites cook/undo end-to-end; `/recipes` counts/redirects on fresh deploy; optional brand/barcode + duplicates warning.

## 2026-12-01 — Meal plan: one-time meal name + preserve planned meals when recipe is deleted

- **Day dialog (`components/plan/day-dialog.tsx`)**: added “Meal name (one-time)” input. If filled on **Done**, the day is set via `setCustomMealDay` with `customMealId: null`, `classification: "no_cook"`, and the current note (overrides other same-save choices). This creates a day-only meal title (not added to reusable “Other meals”). Prefills from existing `custom_meal_name` when present.
- **Recipe delete (`app/(app)/recipes/actions.ts`)**: `deleteRecipe` now loads the recipe, converts any `meal_plan_days` rows referencing it into a one-time custom meal (`custom_meal_name` = recipe name, `custom_meal_classification` from `recipe_type`), clears recipe/kind/custom id, then deletes the recipe. Preserves `made_at`/`shopped_at` so deleting a recipe doesn't erase that a planned meal was already cooked or shopped for.
- **Committed and pushed**: `feat(plan): one-time meal name in day dialog and preserve meal on recipe delete` (rebased/pushed on main during the session).
- **Verified**: `npx tsc --noEmit` and `npm run build` were run earlier in this work; pre-push hooks passed on the feature commit.

## 2026-11-25 — Month+year-only expiration dates (manual input)

- Added manual month+year-only expiration entry for inventory batches. Month-only dates are treated as good through the end of the selected month (expired starting the first day of the next month).
- Storage: `inventory.expiration_month_only boolean not null default false`; when true, `expiration_date` stores that month’s last day. Existing day-specific behavior unchanged.
- Migration: `supabase/migrations/20261125120000_inventory_expiration_month_only.sql` adds the column and recreates `inventory_batch_key` to include `expiration_month_only`. User confirmed the migration was run.
- UI: `ExpirationEntries`/`DateSelect` now support a “Month & year only” checkbox; quick +7/+14/+21 day chips remain day-specific. Batch dialog, add form, and shop session pass/read month-only precision.
- Display: `formatExpiry`/`ExpiryChip`/`expiryChipProps` show month-only dates as “Best by Nov 2026” (or “Expired Nov 2026”). Freezer quality dates remain full dates; OFF/assistant month-only parsing left out of scope.
- Verification: `npm run -s typecheck`, `npm run -s lint` (no new errors in touched files; pre-existing repo lint issues remain), `npm run -s build` passed.

## 2026-11-16 — Recipe editor redesign + mobile compaction, mark-as-made polish

**Goal**: rebuild the recipe edit screen around pantry status; polish the "Mark dinner as made" dialog; plan→recipe navigation; Next.js security upgrade; move session notes into this file.

**Shipped and pushed**
- **Next.js 16.4.3 → 16.4.6** (`852b04d`).
- **Mark-as-made dialog** (`components/plan/made-confirm.tsx`): grouped "From your pantry / Not in pantry" with Needs/Using column headers, amber "Need X" badges, 40px mobile steppers, centered Needs/Using columns, header padding aligned with the rows (`06cab34` → `7422a92`).
- **`/plan` day tiles**: a small "Recipe" link after the time/coverage → `/recipes/<id>?returnTo=/plan?week=<weekStart>`, so the recipe page's back returns to the plan (`1a4db64`).
- **Recipe editor redesign** (`7c2ed31`): Name → Cooking/No-cook toggle → Ingredients → collapsible Details; pantry summary "x of y in pantry · z to buy" + progress bar; green/amber status chips; missing-first grouping; "Add N missing to list" + "Choose items…"; "+ Add ingredient" and "Paste a list"; 880px single column; real design tokens (mockup colors were approximations).
- **Mockup alignment** (`5523905`): optional-not-in-pantry band; fixed columns (name flexible / 130 / 150 / optional / delete); column header row; full-width shaded group bands; `Recipes / Edit recipe` breadcrumb; Details row layout; quieter field labels.
- **Mobile compaction** (`f79d4a5`): card-less divider rows, 40px inputs, name + 90px amount on line 1, colored status text + Optional + delete on line 2; grocery buttons moved into the ingredients header (sticky bar removed); only the bottom Save on phones; pantry/optional groups collapse by default on phones; assistant sparkle moved onto the nav edge.
- **Source link button** moved next to the Name field (`13faa8d`).

**Verified**: `npx tsc --noEmit`, `npm run build`, ESLint clean on each change; pre-push TypeScript hook green on every push.

**Durable choices**
- Recipe rows are one flat list with explicit grid placement and an `sm:contents` controls wrapper, so typing a name that moves a row between groups keeps the input focused.
- Status groups: missing / pantry / optional-not-in-pantry bands; the last two collapse on phones via the same `useSyncExternalStore` breakpoint as Details.
- Pantry status = presence (>0 stock) at the canonical root; optional rows never count as missing.
- Paste parser: leading number (+ optional unit word) → amount, rest → name; unit list lives in `recipe-editor.tsx`.
- Assistant sparkle is now `bottom-[calc(3.5rem+env(safe-area-inset-bottom))]` on phones (nav edge), app-wide.
- Session notes for prior days moved here from `AGENTS.md`.

**Open / next**
- (carry-overs) Wire or remove `components/home/batch-actions-sheet.tsx`; Quick Bites cook/undo end-to-end; `/recipes` counts/redirects on a fresh deploy; optional brand/barcode + duplicates warning.
- Deferred: read-only recipe rows with an edit bottom sheet (option 2).

## 2026-11-15 — Mobile header parity: grocery header, inventory/household headers

**Shipped and pushed**
- **Grocery mobile header + batch edit info** (`3462b7f`): trimmed mobile `/grocery` header (title + count, green Add, ⋮ menu for copy/manage stores/grouping), thin progress, single scrolling store chips, quick-add bar with fullscreen control (exit reachable in fullscreen), groups shown expanded. Batch edit supports unit editing and shows Unit/Expiration (freezer-note) help as info icons.
- **Mobile header parity** (`103dc3d`): `/inventory` mobile header redesigned with centered wide `[ Pantry | Household ]` toggle (Pantry selected), centered item/batch count below, and equal-width Name Matching + `[+ Add | Barcode]` row with equal Add/Barcode halves (desktop unchanged). `/household` mobile header matched (Household selected, centered count, full-width equal-split `[+ Add | Barcode]`). Removed the Pantry/Household bar on mobile `/household/add`.
- **Verified**: `npx tsc --noEmit` clean; pre-push hook passed.

**Durable notes**
- `batches-mockup.png` remains untracked (reference only).

## 2026-11-11 — 2-Week Ingredient Summary on /plan

**Shipped and pushed (38e131d → 7a073e4)**
- **2-Week Ingredient Summary** (`lib/plan-ingredients.ts`, `components/plan/plan-ingredient-summary.tsx`): new section rendered after week 2 on `/plan`.
  - Groups by `canonical_item_id` (name fallback); optional ingredients excluded.
  - `original` = all scheduled recipe days (cooked included); `remaining` = `made_at IS NULL` only.
  - Pantry stock read fresh from `inventory` (cooking already deducted via `markMealMade`).
  - Strict unit bucketing: weights → ounces; known packaging (cup/can/jar/…) keep own buckets; unknown piece nouns ("eggs", "cookies", "fillets") normalize to an `each` bucket while preserving the original noun for display.
  - Bare numeric units (e.g. "10.75" with no unit word) are `unknown` — never expanded to phantom piece counts, never satisfy quantified or presence-only needs ("Can't compare" / "unit unknown").
  - Verdicts: Enough (green, `presenceOnly` variant), Need/Buy X (amber/red), Can't compare, All cooked, — (unquantified, no stock).
  - UI: All/Need more/Can't compare filter pills, expandable per-meal list (date · recipe · amount · Cooked/To cook), responsive desktop grid / mobile cards, stable counts.
- **`/plan` page**: widened the existing `recipe_ingredients` fetch to cover all planned days for the summary; weekly tiles + coverage kept their prior logic; no new queries.
- **Inventory actions**: added `revalidatePath("/plan")` to add/consume/restore/update/delete so pantry edits live-update the summary.

**Verified**: `npx tsc --noEmit` clean; pre-push hook green; ad-hoc aggregation cases (mixed units, presenceOnly, bare numbers, piece nouns, incompatible packaging) pass.

**Durable notes**
- Recipe `quantity_text` starting with digit/`.` counts as quantified; blank/"to taste" count as meals but never produce shortages.
- `stock_holds` ignored in the summary (compare total remaining demand to total stock).
- No meal-plan scaling (yields display-only); the summary never auto-adds to the grocery list.

## 2026-11-12 — Supabase DB backup workflow (repo-committed encrypted dumps)

**Shipped and pushed (`819faca`)**
- Added `.github/workflows/db-backup.yml` (daily `03:00 UTC` + `workflow_dispatch`, `contents: write`). Dumps with `postgres:17` `pg_dump -Fc`, encrypts with AES-256-CBC/PBKDF2 to `backups/db-YYYY-MM-DD.dump.enc`, prunes to 14, then commits/pushes `chore: database backup YYYY-MM-DD`. `backups/` is created by the workflow (`mkdir -p`), not committed up front.
- **First manual run succeeded** and pushed an encrypted dump to `main` under `backups/`.

**Durable choices / gotchas**
- Secrets are **repository secrets** (not environment secrets): `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE`. The job has no `environment:`.
- `SUPABASE_DB_URL` must be the Supabase **Session pooler** URI (port 5432, user `postgres.<project-ref>`). The direct `db.<ref>.supabase.co` host resolved to IPv6 from the runner and failed (`Network is unreachable`).
- `BACKUP_PASSPHRASE` is the DB password for the pooler URI (the Postgres database password), stored as a repository secret; keep a copy elsewhere to decrypt backups.
- Workflow-generated backup commits are pushed from the runner — local clone only sees them after `git pull` (no auto-fetch).
- Node 20 deprecation warning for `actions/checkout@v4` is non-fatal; optionally bump to `actions/checkout@v6` later.

**Open / next**
- None blocking; optional checkout version bump, and confirm the daily scheduled run (and 14-file pruning) on a later run.

## 2026-11-10 — Pantry/household parity: on-list badges, filter pills, copy prompts, polish

**Shipped and pushed (b850e30 → 38e131d)**
- **On-list badge**: `/inventory` and `/household` show a small emerald cart icon next to an item's name when an unchecked `grocery_items` line exists for its canonical root (variants light up via `canonical_*_id`). Unchecked-only; adding from the list menu refreshes, and list pages are revalidated whenever grocery membership changes.
- **Inventory header parity** (`515de07`): `/inventory` uses the same segmented `[+ Add | barcode]` pill as `/household`. Add links to `/inventory/add`; barcode opens the scan sheet; "Enter Manually" routes to `/inventory/add`. Removed the old dialog overlay and the now-unneeded `household_settings.default_location` query.
- **Shared filter pills** (`6af07b8`, `9ca1a2f`): new `components/filter-pill.tsx` powers `[All (n)] [Location ▾] [Type ▾] [Low stock (n)] … [Sort]` on both pages. Counts are stable facet counts over the full loaded list; Location/Type pills show no number (dropdown options still do). "Use soon" removed from inventory. Inventory item names now hover green like household.
- **Grocery copy prompts** (`84aecae`, `f6181c3`): Copy All and Copy Sale-Only now ask for per-store markdown tables (`Item | Current | Deal | Recommend`), one-line reasons, and final `Buy now / Buy as planned / Keep waiting / Couldn't match` bullet sections. No digital-coupon section unless verified/supplied. Match by name + size first; never blame the UPC. Copy lines label valid GTINs (8/12/13/14 digits) as `UPC:` and everything else as `Code:`.
- **Brand wordmark fix** (`4cfc502`): `pb-[0.2em] -mb-[0.2em]` on the `Wordmark` span stops `truncate` + `leading-none` from clipping the font's `y` descenders (font descent is 0.218em).
- **Stats card** (`38e131d`): "New recipes tried" now shows the count plus the single latest new recipe by first-cooked date in the period, instead of a 6-name list.

**Files of note**
- `components/filter-pill.tsx` (new shared filter control)
- `components/inventory/inventory-view.tsx`, `app/(app)/inventory/page.tsx`
- `components/household/household-view.tsx`, `app/(app)/household/page.tsx`
- `components/grocery/grocery-view.tsx`, `app/(app)/grocery/actions.ts`
- `app/(app)/inventory/actions.ts`, `app/(app)/household/actions.ts`
- `components/brand.tsx`, `components/stats/stats-view.tsx`

**Durable choices**
- Both pantry and household filter rows go through `components/filter-pill.tsx`; keep them identical.
- "On list" = an **unchecked** grocery line only; checked/removed lines clear the badge.
- Copy UPC label: valid GTIN → `UPC:`, otherwise `Code:`.
- `FONTE___.ttf` needs descender room (`leading-none` + `truncate` clips ~0.17em).

**Open / next**
- Wire `components/home/batch-actions-sheet.tsx` into the Home pantry widget (or remove it).
- Verify Quick Bites cook/undo end-to-end and `/recipes` counts/redirects on a fresh deploy.
- Optional: surface brand/barcode on list cards; add a duplicates warning.

**Verified**: `npx tsc --noEmit` clean on every push; pre-push hook green through `38e131d`.

## 2026-11-09 — Household: combined Add/Scan control + fresh add form per visit

- **Combined header control**: `/household` now renders one segmented emerald pill — "+ Add" (link to `/household/add`) + barcode segment that opens the scan sheet — instead of two separate buttons.
- **Add form no longer prefills**: root cause is `cacheComponents: true` (Next 16 Activity) preserving component/form state across navigations. `household-add-form.tsx` now resets every field after a successful save and via a `useLayoutEffect` cleanup when the route is hidden, so each visit starts blank.
- **Detail form**: after saving, local state is synced from the returned row so a preserved (hidden) route can't show stale drafts.
- Removed an unused `eslint-disable` in the detail form.
- Verified `npx tsc --noEmit` + ESLint clean.

## 2026-11-09 — Batch actions sheet committed (not yet wired)

- Committed the previously untracked `components/home/batch-actions-sheet.tsx` (per-batch +/−/remove bottom sheet for the Home pantry widget).
- Still not imported anywhere; left for the upcoming home multi-batch flow.
- `npx tsc --noEmit` clean; pushed as `0b5bff4`.

## 2026-11-09 — Household page fixes: +Add goes to the form, scanner manual entry works

- **`/household` + Add** now links straight to `/household/add` instead of opening the scanner. A separate scan (barcode icon) button keeps scanning one tap away.
- **Scanner "Enter Manually"** on `/household` was a no-op because `ScanSheet` was rendered without `onManualEntry`; it now routes to `/household/add`.
- **Add form scanner** also wires `onManualEntry` to focus the barcode input after the sheet closes.
- Root cause: `ScanSheet.onManualEntry` is optional and the household view omitted it (inventory passes `setAddOverlayOpen`).
- Verified `npx tsc --noEmit` + eslint clean.

## 2026-11-09 — Inventory brand editing, barcode lookup, duplicate name handling, sidebar reorder, grocery badge removal

**Shipped and pushed (c6ffede)**
- **Inventory detail**: Brand now fully editable (optional + Clear). "Lookup" button next to barcode (uses resolveBarcode) shows OFF preview and offers "Use brand". Brand flows through the normal updateInventory path.
- **Duplicate names**: Name editor runs search pre-check before commitName. Clear, actionable error instead of raw DB violation. Guidance points user at the list search.
- **Add form**: Dialog now scrolls to Save. Barcode + different typed name blocks with explicit message ("belongs to X — clear it") rather than mutating the wrong catalog row.
- **Sidebar**: Desktop tabs reordered to Home / Meal plan / Shopping list / Pantry / Household / Recipes / Stats / Settings.
- **Grocery list**: Household badge removed (still deduped server-side via household_item_id).
- **Branded variant example**: Ginger Snaps resolved by user with specific name "Stauffer's Ginger Snaps" + canonical "Ginger Snaps". Brand/lookup fields make this sustainable.
- Verified clean + pre-push green on push.

**Files of note**
- `components/inventory/detail-form.tsx`, `app/(app)/inventory/actions.ts` (brand, lookup, name pre-check)
- `components/inventory/add-form.tsx` (scroll + conflict block)
- `app/(app)/nav.tsx` (reorder)
- `components/inventory/inventory-view.tsx` (search + card updates)
- `app/(app)/grocery/actions.ts`, `lib/types.ts`

**Durable choices**
- Brand is a normal catalog attribute (clearable, independent of name).
- Name duplicates are blocked at the editor + DB level; specific display names + canonicals are the supported pattern for variants.
- Untracked household/ and batch-actions-sheet left as before.

**Open / next**
- Household canonical work (earlier migrations + support) currently untracked in working tree.
- Continue carrying prior open items (recipes, Quick Bites, etc.).

## 2026-11-07 — Roundup: grocery copy + home widgets + leftover + pantry + mobile

**Everything shipped and pushed (6a68e6f → 569af84)**
- **Grocery copy (Copy All + Sale-Only)**: Copy All Items (N) first with per-store headers (`Store (ZIP xxx)`), Items lists, regular → `[sale only]` ordering, `Name (Name) | Weight | UPC: #` line format, `specific_name` capture, ZIP only on `/grocery/stores/[id]`. Details in the next entry.
- **Home widgets**: Pantry & Shopping now `self-start` / height-to-content instead of stretching to the tall meal-planner column.
- **Leftover reminder**: time input is now our lucide Clock + hidden native `<input type="time">` with `showPicker()`, no more native clock affordance (Firefox fix).
- **Home pantry quick actions**: `...` menu — `− Remove 1` (earliest FEFO) when `totalQuantity > 1` + full Remove, destructive red hover, no row navigation, 5s Undo, confirm on last unit + prominent "Finish shopping here" button on the list.
- **Mobile hardening**: `overflow-x: clip` guard on html/body, bottom-nav clipping fix.
- **Verified**: `npx tsc --noEmit` clean + pre-push hook green on every push; commits `6a68e6f` (specific_name + ZIP), `b81ff16` (Copy All + UPC via existing catalog), `569af84` (this write-up).

**Files of note**
- `components/grocery/grocery-view.tsx`, `app/(app)/grocery/actions.ts`, `lib/grocery.ts`, `lib/types.ts`, `components/grocery/add-sheet.tsx`, `supabase/migrations/20261107120000_*`
- `components/home/`, `components/settings/leftover-reminder-section.tsx`, `app/globals.css`

**Durable choices**
- Shopping list display stays canonical/generic-only; `specific_name` + UPC are copy-only.
- UPC comes from the already-loaded catalog name map (pantry items) — no new `specific_barcode` column, no SQL needed (dropped the migration).
- Existing rows with `specific_name = null` keep showing just canonical until re-added.

**Open**
- Untracked `components/home/batch-actions-sheet.tsx` was deliberately not committed.
- Optional: capture `specific_barcode` at add time if catalog name churn ever breaks lookup.

## 2026-11-07 — Grocery copy: Copy All Items, per-store blocks, weight + UPC

**Shipped and pushed (b81ff16, on top of 6a68e6f)**
- **Copy All Items (N)** button (first, before Copy Sale-Only) on `/grocery` — copies all `visibleItems` for selected stores. **Copy Sale-Only (X)** unchanged except for the enriched line format.
- **Per-store blocks** for Copy All: one header per selected store (`Store Name (ZIP xxx)` when set, else `Store Name`) + flat `Items:` list, then **Any store** for unfiled. Uses `buildStoreSections` (same partitioning the UI uses) so stores are separated; multi-store items appear under each relevant store.
- **Item order** inside each store: regular items first, then `[sale only]` items.
- **Item line format** (both buttons): `Name (Name) | Weight | UPC: #########`
  - `Name (Name)` = `specific_name (canonical)` when different, else canonical `name`. Display on the list is still canonical-only; specific is behind-the-scenes for copy.
  - Weight = `quantity unit` (e.g. `3 lb`), omitted when `unit` is null. If qty=1 and unit already sized (`15 oz`, `1 lb`, `130 sq ft`) show unit alone (fixes `1 15 oz` → `15 oz`).
  - UPC = existing catalog barcode. Resolved **client-side** from the already-loaded `catalog` name map + fallback to `item.item.barcode`. Pantry (inventory) items already have UPC on the leaf entry so they resolve; manual `/grocery` adds without a UPC just omit it. Amazon/Gatorade keeps working via the fallback.
  - Copy All appends ` [sale only]`; Copy Sale-Only omits the tag on lines (header says Sale-Only).
- **specific_name capture** (from 6a68e6f, kept): `addGroceryItem` + `ensureGroceryItem` store original `input.name` as `specific_name` before canonical collapse; edit/restore preserve it. Column comment: "only for Copy Sale-Only text".
- **Per-store ZIP** (from 6a68e6f, kept): editable only on `/grocery/stores/[id]` (`aisle-editor`) with label "Used in Copy Sale-Only prompts". Copied as `Store (ZIP xxx)`. Hidden elsewhere.
- Direct copy + toast, no dialogs. No UI/display changes to the shopping list.
- **Specific-barcode column was added then dropped**: reverted — no migration needed. Catalog lookup avoids it and honors "no new SQL" preference.

**Files**
- `components/grocery/grocery-view.tsx` — Copy All / Sale-Only buttons, per-store blocks, `getCopyName`/`formatItemLine`/`getCopyLine`, `barcodeByName` map, weight fix, leaf-id quickAdd
- `app/(app)/grocery/actions.ts` — `specific_name` capture (add + restore)
- `lib/grocery.ts` — `ensureGroceryItem` capture, `findOrCreateCatalogItem` returns barcode
- `lib/types.ts` — `specific_name` on `GroceryItemRow`
- `components/grocery/add-sheet.tsx` — passes leaf `itemId` (was root)
- `supabase/migrations/20261107120000_add_grocery_item_specific_name.sql` + `20261107120000_add_store_zipcode.sql` (apply + `NOTIFY pgrst, 'reload schema';` if not done)

**Verified**
- `npx tsc --noEmit` clean; pre-push hook green; pre-push push included both commits
- Copy output example:
  ```
  Meijer: N. Hamilton (ZIP 43230)

  Items:
  - Sunbeam Giant BREAD (Bread) | 2 lb | UPC: 012… [sale only]
  - Rice Krispies | 18 oz

  Amazon

  Items:
  - Gatorade Powder: Orange | 4 lb | UPC: 052000044966
  ```

**Durable / Next**
- Existing grocery rows added before `specific_name` capture stay `null` → copy shows just canonical (backfill intentionally skipped; re-adding re-captures).
- Upstream canonical collapse is why old rows only showed UPC for non-mapped items (Amazon). Catalog lookup now bridges it without schema change.
- Optional follow-up: capture `specific_barcode` at add time (would need migration) if you want durable UPC for items whose catalog name later changes.

## 2026-11-07 — Leftover reminder time: custom icon, native picker only

**Shipped**
- LeftoverReminderSection time input now uses a fully controlled visible display (our lucide Clock only) + a hidden native `<input type="time">`.
- Clicking the pill (or keyboard Enter/Space) calls `.focus()` + `.showPicker()` on the hidden input.
- No more native clock icon / dropdown affordance on the visible field (big win on Firefox).
- Display uses `toLocaleTimeString` so it respects the user's 12h/24h locale (matches previous "02:00 PM" look).
- Save logic, revert-on-failure, disabled state during persist, and label association all preserved.
- CSS cleanups for appearance resets and indicator hiding (as a belt-and-suspenders).

**Files**
- `components/settings/leftover-reminder-section.tsx`
- `app/globals.css` (appearance + indicator rules)

**Verified**
- `npx tsc --noEmit` clean
- `npm run build` succeeds
- Only our Clock appears; native picker still works via showPicker

## 2026-11-07 — Home widgets: Pantry & Shopping height-to-content

**Shipped**
- PantryPreview and ShoppingWidget on /home now size to their own content (instead of stretching to match the tall meal planner area / right column stack).
- Added `self-start` to their grid cells (`home-view.tsx`) so they remain top-aligned in the row.
- Removed `h-full` from the root `<section>` in both widgets (`pantry-preview.tsx`, `shopping-widget.tsx`).
- Padding (`p-4`), top alignment, and independent heights preserved exactly.
- Widgets now wrap their bottom content naturally; whitespace below them in the grid row is acceptable.

**Verified**
- `npx tsc --noEmit` clean
- `npm run build` succeeds
- No changes to mobile layout, other widgets, or behavior

## 2026-11-07 — Home pantry quick batch actions

**Shipped**
- **Pantry widget dropdown on /home**: `...` opens lightweight menu
  - `− Remove 1` (earliest/FEFO batch only) when item totalQuantity > 1
  - 🗑 Remove (deletes *all* batches for the item)
- Both items use `variant="destructive"` so they share the same red hover background (`bg-destructive/10` / dark `bg-destructive/20`)
- When the earliest batch (or item) has total qty = 1, only the full "Remove" item appears
- Actions never navigate (stretched-link + `absolute z-10` on the trigger slot in `StockRow`)
- 5-second inline "Undo" replaces the `...` (plus fallback line); uses `toBatchSnapshot` + `restoreBatches`
- Full "Remove" on last unit of an item shows the minimal `ConfirmDialog`
- Shopping list also got the prominent "Finish shopping here" button (size=lg, with check icon) matching the Add Item style
- Everything stays on `/home`; uses existing `updateInventory`/`deleteInventory` + `router.refresh()`

**Files**
- `components/home/pantry-preview.tsx` (menu, handlers, conditional on `totalQuantity`, confirm state)
- `components/home/stock-row.tsx` (relative card + `after:absolute after:inset-0` Link + absolute actions slot)
- Supporting tweaks in shopping-widget and a couple action revalidate paths

**Verified**
- `npx tsc --noEmit` clean
- Dropdown now shows correctly for multi-batch items (e.g. 2× sour cream / butter)
- Red hover matches on both menu items
- No navigation on `...` click
- Undo + confirm flow intact

**Open**
- Optional polish: icons on the "− Remove 1" item, or a "Remove all" vs "Remove earliest" distinction if needed later.
- Still pending from earlier: deployed /recipes counts, canonical on scanned adds, etc.

## 2026-11-07 — Mobile overflow + bottom-nav hardening

**Shipped**
- **Horizontal overflow (`app/globals.css`)**: `html, body { max-width:100%;
  overflow-x:hidden; overflow-x:clip }` plus `body { overflow-wrap:break-word }`
  as a safety net. `clip` wins where supported because it doesn't create a
  scroll container (keeps the sticky mobile header sticky on iOS).
- **Real overflow causes removed** — no `w-screen`/`100vw`/`h-screen`/`100vh`
  existed; the offenders were min-content, i.e. things that refuse to shrink:
  - `components/brand.tsx`: the wordmark label is `min-w-0 truncate` and the
    mark is `shrink-0`. The mobile header measured ~325px of the 328px available
    at 360px wide, so any Chrome text-scaling or Samsung screen zoom overflowed
    it on *every* page.
  - `components/home/home-view.tsx`: `min-w-0` on every grid cell. Without it,
    one child whose min-content exceeded the screen stretched the single mobile
    grid column, so *all* home cards ran past the right edge together.
  - `week-meals` (`min-w-44` date range), `shopping-widget` + `grocery-view`
    group/store headers (`min-w-0 truncate` + `shrink-0` counts),
    `stats-summary` cells, `smart-actions` + `plan-view` titles
    (`break-words`), `quick-bites` name, `recipes-view` tag pills
    (`min-w-0`, `max-w-28 truncate`), `inventory-view` header (`flex-wrap`).
- **Bottom nav (`nav.tsx`, `app-main.tsx`)**: solid `bg-background` instead of
  `/95` + backdrop blur; height is content-driven (`py-2.5`, no fixed `h-16`) so
  a larger text setting grows the bar instead of clipping labels; links get
  `min-w-0`, icons `shrink-0`, labels `max-w-full truncate`. `NavFallback`
  mirrors that structure so there's no height jump while the profile streams.
  `AppMain` reserves `pb-[calc(7rem_+_env(safe-area-inset-bottom))]` (identical
  to the old `pb-28` when the inset is 0).
- **Not changed on purpose**: `viewportFit` stays `"auto"` (see `b654fc3` — it
  keeps the green theme-color system bar). `env()` insets are therefore 0, which
  is why the nav keeps its (currently no-op) `env(safe-area-inset-bottom)`
  padding rather than gaining a cover-based layout.

**Why the nav "slid"**: Chrome anchors `position: fixed` to the layout viewport,
so a document wider than the screen lets you pan content while the bar stays
put. Removing the overflow is the fix — no need to move the nav out of the shell
(it was already a sibling of the content wrapper, with no transformed ancestor).

**Verified**
- `npx tsc --noEmit` clean; `npm run build` compiled; built CSS contains
  `overflow-x:clip` and `padding-bottom:calc(7rem + env(safe-area-inset-bottom))`.
- eslint on every touched file: only the pre-existing findings (`nav.tsx`
  set-state-in-effect, `smart-actions` unescaped apostrophe, unused imports).
- Not yet verified in a signed-in browser at 360/412 (no local session).

**Open**
- Signed-in check at 360×640 and 412×915 on every route: run
  `[...document.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth)`
  and expect `[]`. Confirm the sticky mobile header still sticks with
  `overflow-x: clip`.
- On-device check (Samsung, 3-button nav): bar pinned, labels fully visible,
  every page scrolls to the bottom clear of the bar. If it *still* clips and
  `matchMedia("(display-mode: standalone)").matches` is true with
  `getComputedStyle(nav).paddingBottom` = `0px`, the surface is edge-to-edge and
  only `viewportFit: "cover"` + the safe-area padding (already in place) will
  fix it — revisit the `auto` decision then.

## 2026-11-05 — Recipe source links + editable grocery lines in search results

**Shipped**
- **Global search clear button** (`app/(app)/nav.tsx`): the shared `SearchForm`
  input now shows an `X` while it has text. Clicking it clears the field,
  cancels the pending debounce, and `router.replace("/search")`. Works in the
  desktop header and on `/search` because both render the same form.
- **Editable shopping lines in search results**
  (`components/search/search-grocery-controls.tsx`,
  `app/(app)/search/page.tsx`): each "On your shopping list" row gained the
  same `[- X +]` stepper and delete button as the grocery page. Quantity updates
  optimistically and reverts (with a toast) if the server rejects the write;
  delete asks for confirmation. The unit sits next to the stepper so the number
  and unit never disagree, and the old static quantity line was dropped.
- `/grocery` stays in sync: `updateGroceryItem` / `deleteGroceryItem` already
  `revalidatePath("/grocery")`, the search row also calls `router.refresh()`, and
  `RealtimeSync` refreshes a `/grocery` tab that is already open.
- **Recipe source links** (`lib/external-url.ts`,
  `components/recipes/recipes-view.tsx`,
  `components/recipes/recipe-editor.tsx`): `externalHttpUrl()` linkifies only
  sources that parse as absolute `http(s)` URLs, so free text ("Will", a
  cookbook) remains valid.
  - `/recipes` rows show an `ExternalLink` icon right after the recipe name,
    always visible when the source is a URL. It stops the row navigation and
    opens the site in a new tab.
  - The recipe detail Source field shows the same icon to its right, enabled
    only for URLs.
  - Prep / Cook / Yields are fixed at `5.5rem` on `sm+` (comfortable for 3
    digits) and Source expands into the freed space; Source spans the full row
    on mobile.

**Verified**
- `npx tsc --noEmit` clean; `npm run build` compiled; eslint clean on every
  touched file; pre-push TypeScript hook green.
- Commits: `1a4423f` (search clear + grocery controls), `db40fe3` (recipe source
  links + field layout).

**Notes / gotchas**
- `/recipes` rows are one large `<Link>`: nested controls must call both
  `preventDefault()` and `stopPropagation()`. A nested `<a>` would be reparented
  by the HTML parser during SSR, so the icon is a `<button>`.
- `externalHttpUrl` uses `new URL()` and restricts to `http:` / `https:`; relative
  paths and `javascript:` / `mailto:` are intentionally not linkable.
- `SearchGroceryControls` keeps `deleting` separate from `busy` so the trash
  spinner only appears during a delete (not during a quantity save).
- Pre-existing `react-hooks/set-state-in-effect` error in `nav.tsx` remains (the
  path-change reset effect); not introduced by this session.

**Open — next session**
- Signed-in check: adjust quantity / delete from search results, then confirm
  `/grocery` shows the same numbers (including in a second tab).
- Signed-in check: source-link icon navigates correctly from both `/recipes` and
  `/recipes/[id]`, and the narrowed Prep / Cook / Yields fields still fit 3
  digits.
- Still pending from earlier: Quick Bites cook + Undo, canonical label/aisle on
  scanned add, deployed `/recipes` counts/redirects.

## 2026-10-27 — Pack size at add/scan time + durable "Shopped" on plan cards

**Shipped**
- Inventory **add flow** (`components/inventory/add-form.tsx`): "Pieces per pack" + piece name inputs are now present on initial creation (manual entry or barcode scan). Matches `detail-form.tsx` exactly in behavior:
  - State + `packActive` / `parsedPackSize` (only active for values >= 2).
  - Two-column grid (number + piece name input).
  - Help text (slightly tweaked wording for the create context).
  - Pre-fills when selecting an existing catalog item that already has pack data.
  - Wired into the `addToInventory` payload and the post-save reset.
- Quantity inputs (`ExpirationEntries`) now use live `qtyScale` from the *in-progress* pack values while you're defining a new pack item (falls back to `selectedItem` for re-adds).
- Backend (`actions.ts`) already handled pack on new item creation; the change just exposes the UI at the right time.
- `/plan` week view: the durable `shopped_at` stamp is now shown on day cards as a muted "Shopped" pill (small `ShoppingCart` icon) once the live unchecked grocery items are gone. "On list" (primary) still appears while items remain pending. Matches the existing muted "· shopped" hint inside the shop picker.
- Updated `dayOnList` JSDoc and `DayCard` logic. Title-cased label per request.
- Verified: `npx tsc --noEmit` clean, `npm run build` successful, eslint clean. Committed + pushed (`c59fb36` for pack add, `4a72ae3` for Shopped indicator).

**Notes**
- Pack fields are *always shown* in the add form (even when a non-pack catalog item is selected), so you can turn a new item into a pack item on first add.
- "Shopped" is low-prominence history. The grocery list itself remains the source of truth for what still needs to be bought.
- Both the transient "On list" chip and the new durable "Shopped" badge are now visible directly on the main week grid (previously the durable state was only inside the picker).

**Gotchas**
- When re-adding stock to an existing pack item, the form lets you edit the pack fields for the current add session, but the backend only applies a pack update if the item didn't already have one (or on initial creation).
- `shopped_at` is per planned day and advisory only (cleared when the meal on that day changes).

**Open — next session**
- Carry-overs from previous: Quick Bites cook + Undo flows, canonical label/aisle on scanned adds, deployed `/recipes` counts/redirects.
- End-to-end test of new pack-on-add flow (scan a new pack item, manual add with pack size set, confirm scaling in the add form and after save).
- Optional: make the durable "Shopped" badge also appear in other surfaces (home week view, etc.) if desired.

## 2026-10-27 — Plan coverage, "On list" badges, "Take me to recipe", pantry math fix

**Shipped**
- Pantry quantities are now compared correctly when units store the container
  size ("6 oz" rows contribute 6 oz each). `unitPackSize` + updated
  `toOunces`/`fromOunces` in `lib/stock.ts`; `buildPantryPools` now tracks
  separate `ounces` and `packages` bases per canonical root and expands pack
  sizes on every row. Shared by `/plan` shop holds + mark-made preview,
  recipe cook preview + FEFO deduction, Quick Bites, week/recipe ingredient
  dialogs, and stats snapshot.
- "On list" on `/plan` day cards and the shop picker now means *pending*
  (shoppable lines that already have an unchecked grocery entry). The durable
  `shopped_at` stamp shows only as a muted "· shopped" in the picker for days
  whose list items have been cleared. `dayOnList` and `ShopDayOption` updated.
- Per-recipe ingredient lists (both the single-recipe dialog from a day card
  and the week "View list") now surface an "On list" badge (priority over
  In pantry / Partial / Needed) and include the count in the header
  ("Have 7/9 in pantry · 2 on list").
- From the recipe ingredient dialog: **Take me to recipe** button links to
  `/recipes/<id>?returnTo=...`. The recipe editor respects `returnTo` for the
  back chevron and for post-save / post-delete navigation (uses `router.back()`
  when a returnTo was supplied). `create`/`update`/`deleteRecipe` now also
  `revalidatePath("/plan")` and `/home`.
- Verified: `npx tsc --noEmit` clean, `npm run build` successful, touched files
  introduce no new lint errors (pre-existing customMealSchema warning only).

**Notes**
- "6 oz" in inventory unit is treated as a 6-oz container; 3 such = 18 oz.
  A recipe "6 oz" now sees full coverage.
- Mixed pack sizes under one root (e.g. Chicken with 10.75 oz cans + 1.44 lb)
  accumulate correctly instead of collapsing.
- `shopped_at` column is still written/cleared; it is now advisory history only.

**Gotchas**
- Recipe editor and `/recipes` list coverage are still simple presence checks
  (raw container counts). They were not changed in this pass.
- `haveUnit` for partial rows in the plan dialogs is now either "oz" or null
  (count basis); the "Have N unit" note only appears for weight needs.

**Open — next session**
- (carry-over) Signed-in checks for Quick Bites cook/Undo, canonical adds, etc.
- Optional: make the recipe editor and list use the same pack-aware pools.

## 2026-10-27 — Add sheet resets; search cart button, shopped days, home date

**Shipped**
- `/grocery` **Add to grocery list** sheet (`components/grocery/add-sheet.tsx`)
  no longer reopens with stale input:
  - `reset()` clears search, manual name/quantity/unit/category and runs from
    `handleOpenChange(false)`, so X, overlay, Esc and swipe-close all start
    blank next time.
  - Adding a pantry item clears the filter immediately, bringing the full
    pantry back for the next pick.
  - `addManual` reuses `reset()` instead of three ad-hoc setters, which also
    fixes the manually picked **category** sticking around between adds.
- `/search` one-click cart button (`1af4118`,
  `components/search/add-to-list-button.tsx`): calls `addGroceryItem` with the
  canonical root, toasts “added” / “already on your list”, shows a check while
  the item is on the list, and refreshes `/search` so the shopping-list section
  picks the new line up.
- Meal-plan shopped days (`2924e6a`): `meal_plan_days.shopped_at` is stamped by
  `shopDays()` and cleared whenever the day's meal changes;
  `buildRecipeCoverage()` now also consumes the unchecked grocery lines and
  reports `shoppable` / `onList`, so days predating the column still read
  correctly from the live list. Day cards show an “On list” chip and the shop
  picker labels those days. Migration `20261026130000_meal_plan_shopped_at.sql`
  applied to prod; 2 days backfilled from the remaining stock holds.
- `/home` dinners widget (`3d40515`): weekday 13px + 11px nowrap date with a
  tighter gap, so “Mon Oct 26” stays on one line in the 7-column desktop grid.
- Verified: `eslint` clean on the touched file, `npx tsc --noEmit` green,
  `npm run build` successful.

**Notes**
- `reset()` deliberately does not clear `busy` / `recipeBusy`: closing the sheet
  mid-add still lets the request finish and toast instead of vanishing.
- The sheet is only closed through its own `onOpenChange`
  (`grocery-view.tsx` → `setAddOpen`), which is what makes the close-time reset
  reliable; a future caller that flips parent state directly would skip it.
- The active tab is intentionally *not* reset — reopening resumes Inventory,
  Recipe or Manual where you left off.
- `shopped_at` is advisory: it answers “did I already shop this day”, while the
  grocery list itself stays the source of truth for what is left to buy.

**Gotchas**
- `shopped_at` only covers days shopped *after* the column existed, or backfilled
  from `stock_holds`; an older day that was shopped before `stock_holds` were
  introduced relies on the `onList` fallback rather than the stamp.
- Changing a day's meal clears its stamp, but editing the *recipe's* ingredients
  does not — the grocery lines already on the list decide `onList`.

**Open — next session**
- Signed-in check: add from the sheet → close → reopen is blank; manual category
  resets after an add.
- Signed-in check: search cart button twice (“added” → “already on your list”);
  plan a meal, shop the day, confirm the “On list” chip.
- Still pending from 2026-10-26: Quick Bites cook + Undo, canonical label/aisle
  on a scanned add, deployed `/recipes` counts and redirects.

## 2026-10-26 — Grocery lines use the canonical root name

**Shipped**
- `resolveCatalogRoot` in `lib/grocery.ts`: walks `items.canonical_item_id` to
  the generic root (cycle-safe, ≤8 hops) and returns its name/category/unit.
- `addGroceryItem` and `ensureGroceryItem` now collapse catalog-linked adds
  onto the root: line `name` = root name, `item_id` = root id, `category_id`
  = root category (input fallback), `unit` keeps the pack/input unit. Dedupe
  and remembered aisles therefore key identically from every entry point.
- Covers all add paths: `/grocery` Add→Inventory, the type-ahead, inventory
  “Add to grocery list”, consume / low-stock / auto-restock, smart actions,
  recipes and planner.
- Both actions return the canonical name; toasts on the supermarket list,
  inventory list/detail and low-stock card now say the canonical label.
- Migration `20261026120000_grocery_canonical_names.sql` backfilled existing
  linked lines (applied to prod): “6 Cheese Italian Natural Cheese” → Cheese,
  “Original cooking spray” → Pam Spray, “Shortening Sticks” → Shortening,
  “Sunbeam Giant BREAD” → Bread. All 13 linked lines now sit on their root.
- Verified: `npx tsc --noEmit` green, `npm run build` successful. Lint parity
  (pre-existing smart-actions apostrophe error + 2 warnings in touched files).
- Committed `64dd04d`; pushed.

**Notes**
- Pickers still show scanned product names so a specific package stays easy to
  find; only the resulting shopping line is canonical.
- Unlinked/manual lines keep their typed name. The backfill rewrites the copied
  name on linked lines, so a deliberately custom label there would be lost
  (only one line differed at apply time).

**Open — next session**
- Signed-in check: add a scanned product → canonical label + correct aisle;
  add a second product with the same root → “already on the list”.
- Confirm deployed `/recipes` counts and the new redirect flows.
- Optional: Quick Bites coverage alignment (present in recipes list), stray
  file / lint cleanup.

## 2026-10-26 — Quick Bites: deduct ingredients without leaving /home

**Shipped**
- Quick Bites cards on `/home` now open a **Cook `<recipe>`** dialog instead of
  navigating to the recipe editor. An “Open recipe →” link in the dialog keeps
  the old destination one tap away.
- `previewRecipeCook` / `cookRecipe` in `app/(app)/recipes/actions.ts`:
  canonical-root coverage (item_id → root), oz-family unit conversion, a
  per-recipe running budget so two rows on one root can't claim the same stock,
  FEFO deduction across batches, empty batches deleted, and `BatchSnapshot[]`
  returned so the toast can Undo via `restoreBatches`.
- Meal-plan `stock_holds` reduce availability in the preview and are protected
  during deduction (reserved quantities come off the earliest batches).
- `components/home/cook-recipe-dialog.tsx`: required rows pre-checked, optional
  rows off until tapped, unmatched/fully-reserved rows disabled with a reason,
  plus loading/error/retry and empty states.
- Fixed the pre-existing conditional-hook order in `quick-bites-widget.tsx`
  (early `return null` sat between `useMemo`s) — 5 lint errors gone.
- Verified: `npx tsc --noEmit` green, `npm run build` successful, `npm run lint`
  at 8 errors / 16 warnings (down from 12/16, none new).
- Committed `bd0d7e9`; pushed.

**Notes**
- Date Bark later became visible again via **data**: Medjool Dates stock 3 → 24
  and ingredient quantity text “10-12, Naturals Delights” → “10”. The widget
  still uses quantity-based coverage; presence alignment remains optional.

**Gotchas**
- An empty `quantity_text` deducts **1** (same rule as the meal-plan
  confirmation). Free-text amounts (“10-12, Naturals Delights”) parse to the
  leading number, so the dialog can show “short N” while still deducting what
  is there.
- Cooking from Quick Bites does **not** release meal-plan holds for a planned
  day — reserved stock is simply skipped.
- Undo uses the existing snapshot restore: last action only, max 60 batches.
- Not yet manually exercised in a signed-in browser.

**Open — next session**
- Try the dialog against real Quick Bites (Cereal, Grilled Cheese, Date Bark)
  and confirm Undo restores every touched batch.
- Confirm deployed `/recipes` counts and redirect flows (still open from
  2026-10-16).
- Optional: Quick Bites coverage alignment / stray-file / lint cleanup.

## 2026-10-23 — Pack sizes: items bought in boxes/cases but used as individual pieces

**Shipped**
- Migration `20261022120000_item_pack_size.sql`: `items.pack_size` (pieces per purchased pack, e.g. 12) + `items.pack_unit` (what one piece is called, e.g. "packets" or "eggs"). Check constraint requires `pack_size > 1`.
- Stock for pack items is stored in **pieces** (integer). Adding "1 box" multiplies by the pack size on write; consume ("use 1 packet") stays plain integer subtraction — no fractions anywhere.
- Recipes already parse free text like "2 eggs" → `{qty: 2, unit: "eggs"}`. When the ingredient's `pack_unit` matches, coverage compares directly (2 needed vs 12 have). Beef stock concentrate: "1 packet" compares against 12 packets in stock.
- Add/buy flows (`add-form.tsx`, `batch-dialog.tsx`, `shop-session.tsx`) count packs in the UI; stored rows use the piece unit.
- Detail editor gains "Pieces per pack" + "Piece name" fields. Header shows "12 packets (1 pack)" at exact multiples.
- Inventory list & home widget show the same `(1 pack)` hint.
- Low threshold operates on pieces (6 = 6 packets/eggs).
- All existing non-pack items work unchanged.
- Verified: `npx tsc --noEmit` green, `npm run build` successful, `npm run lint` at pre-existing parity (12 errors / 16 warnings).
- Verified in production (2026-10-25): migration applied; Beef Stock Concentrate (pack 12, packets) and Eggs (pack 12, eggs) add/consume correctly end-to-end.

**Gotchas**
- Migration must be applied in Supabase (SQL editor or `supabase db push`) before the UI works.
- Pack name ("box", "carton") is deliberately not stored — UI always says "pack" for consistency. Only the piece name is per-item.
- A pack item added before the migration exists with `pack_size = null`; editing it in the detail form and saving sets it.
- Canonical matching (`lib/canonical.ts` `cleanTokens`) already strips "12 ct" / "pk" from names, so pack text never pollutes recipe matching.

**Open — next session**
- Confirm deployed `/recipes` counts and redirect flows from previous session (still open from 2026-10-16).
- Optional: Quick Bites coverage alignment / stray-file / lint cleanup.

## 2026-10-16 (part 2) — Schema-reset recovery, multi-date expiry, recipes coverage, form polish

**Shipped**
- Restore baseline role grants after a `DROP SCHEMA public CASCADE` reset
  (`b51610e`, migration `20261017140000_restore_schema_privileges.sql`): the
  reset also wipes Supabase's schema-scoped `ALTER DEFAULT PRIVILEGES`, so
  replaying the other migrations leaves `anon`/`authenticated`/`service_role`
  with no public access (PostgREST 42501). Keep this migration LAST on any
  future rebuild; it re-grants then re-applies the init-time
  `is_member`/`is_owner`/`join_household`/`set_current_household` restrictions.
- Recipes editor: drop the duplicate top submit and return to `/recipes` after
  create (`86d4b22`).
- Multi-date expiration with Month/Day/Year pickers (`ebe3951`, 5 files,
  +598/−283): per-date rows with blank defaults and
  `[No expiry] [+7 days] [+14 days] [+21 days]` chips, no top Quantity field,
  read-only `Total Quantity: N`.
- Restore `store_aisles.category_id` (`c3b9e89`, migration
  `20261017150000_store_aisles_category.sql`) — schema drift; the reset lost the
  column and silently broke the per-store "Use my categories as aisles"
  seed/reset.
- Drop stale `inventory_household_id_item_id_location_key` (`3b95e28`, migration
  `20261017160000_drop_inventory_item_location_key.sql`): init's inline
  `unique (household_id, item_id, location)` blocked every second batch with
  23505, so multi-date adds failed. `inventory_batch_key` remains the real
  per-batch uniqueness.
- Stop pre-filling expiration dates on batch entry (`251ab4c`): removed the
  shelf-life suggestion/auto-fill from `add-form.tsx`, `batch-dialog.tsx`,
  `shop-session.tsx`; dates start blank.
- Recipes: required-only pantry counts, optional column, presence-based checks
  (`12ef77e`): `/recipes` Have? counts required ingredients only and treats any
  stock at the canonical root as on hand; optional ingredients get their own
  list column (`4` for Beef & Broccoli, blank when 0) and are excluded from the
  detail header count, per-row ✓, and "Add only the missing ones". Detail header
  now reads `· ✓ 4/6`.
- Inventory detail form (`523c448`): quantity is read-only (no `−`/`+`); stock
  changes go through Add More / Edit batch / Use some; Save details returns to
  `/inventory` on success; "Add batch" → "+ Add More"; removed dead
  `quickUse`/`quickAdd`/`useLastOpen` confirm.
- Recipe editor: "Save changes" returns to `/recipes` on success (`86783fc`).
- Each slice verified: `npx tsc --noEmit` green, `npm run build` successful,
  `npm run lint` at parity (12 errors / 16 warnings, all pre-existing),
  pre-push hook green.

**Gotchas**
- Coverage is presence-based, not quantity-based: a scanned product with a
  mismatched amount/unit ("Skirt Steak" needed `12oz`, stocked `qty 1, unit
  null`) now reads as on hand. Canonical matching was already correct
  (`Beef Flank Steak` → canonical "Skirt Steak"); the old miss was the
  `toOunces(...) ?? raw` comparison.
- Canonical pools stay keyed by `coalesce(canonical_item_id, id)`. The recipes
  list/detail and "add missing" now share one presence rule; the meal plan
  (`app/(app)/plan/actions.ts`) still rationalises amounts, and the home
  Quick Bites widget (`components/home/quick-bites-widget.tsx`) is still
  quantity-based.
- `cacheComponents`/`partialPrefetching`: use `await connection()`, never
  `export const dynamic = "force-dynamic"`.
- DB review access: Supabase ref `okjiautsuzdqtisjzzzv`, live SQL via
  `POST /v1/projects/…/database/query` with `~/.supabase/access-token`;
  test household `cb4ba684-61ac-4c96-9cab-1ab102212a76`.

**Open — next session**
- Confirm the new `/recipes` counts and the inventory/recipe redirect flows in
  a fresh deployed browser.
- Optional: align the home Quick Bites coverage with required-only + presence if
  one consistent rule is wanted.
- Optional: stray-file and the 12 pre-existing lint-error cleanup.

## 2026-10-16 — /stats Other Meals section + /home staleness and widget fixes

**Shipped**
- `/stats` Other Meals (commit `642a814`):
  - `lib/stats.ts`: `cookedDates` excludes every Other Meal (built-in or user
    created, including Leftovers-classified Cooking) so Other Meals never
    extend the active-cooking streak; updated doc comments to match the
    stated rule. `cookedOccurrences` and `planningStats` unchanged.
  - New `otherMealOccurrences(...)` counts consumed Other Meals by
    snapshotted `custom_meal_name` within the active period; returns total,
    cooking count, no-cooking count, and ranked names. Built-ins + user
    meals only — legacy kinds (Eating Out, Meal Kit, No Cooking) stay in
    their existing stats and never double-count.
  - `components/stats/stats-view.tsx`: new "Other Meals" section after
    Meal Planning with `Meals eaten` / `Cooking` / `No Cooking` cards plus a
    top-five ranked list with "last eaten" and "+N more", empty state for no
    made Other Meals.
- `/home` freshness and widget alignment (commit `b83b654`):
  - Root cause identified on user's machine was cached/partial-prerendered
    home data under `cacheComponents`, leaving the No-cook tile at 1 while
    `/stats` showed 2 for two past no-cook days. Fixed by adding
    `await connection()` at the top of `HomeContent` so `meal_plan_days`,
    inventory, and recipe queries run per request instead of baking into
    the partially prerendered shell.
  - Home now also reads `custom_meals` and `recipe_type`, passes them
    through `HomeView` → `WeekMeals`/`CompactDinners` so the dinners widget
    shows the correct custom-meal icon (e.g. Pizza) and the
    `StatsSummary` gets a `recipeTypeById` map matching `/stats`.
  - `StatsSummary` now threads the recipe-type map into `cookedOccurrences`,
    `cookedDates`, and `noCookDates`; relabeled the widget's "No-cook" tile
    to "No-cook days" with subtext clearer.
  - Ran `npx tsc --noEmit`, `npm run build`, and `npm run lint`
    (12 pre-existing unrelated errors; no new errors). pre-push hook passed.
- Diagnostics: added and removed a temporary
  `app/api/debug/no-cook` route; no debug code remains in tree.

**Gotchas**
- Next 16 `cacheComponents` with `partialPrefetching`: do not export
  `dynamic = "force-dynamic"` from a page/route — it is a build error.
  Use `await connection()` or `io()` instead. This was discovered while
  adding the temporary diagnostic route.
- No-cook/Set dimensions: `noCookDates` is distinct *scheduled days*; the
  home widget can therefore legitimately show 1 even when the same is 2 on
  Meal Planning rows if days differ, but with the refreshed home data it now
  includes all rows.
- `recipe_type` is read inside the recipe join and type map but no migration
  logic changed this session.
- `lint` baseline remains 12 errors in unrelated files (`home/page.tsx`,
  `nav.tsx`, `quick-bites-widget`, `smart-actions`, `shop-days-dialog`,
  `settings-view`, `use-local-storage`, `settings/leftover-reminder-section`).

**Open — next session**
- Monitor the user's deployed `/stats` and `/home` after pushing; re-check
  No-cook count and Pizza icon on a fresh browser session.
- Optional cleanup of stray untracked files and the 12 unrelated lint
  errors; consider optional fast tests around custom-meal stats aggregation.

## 2026-10-14 (part 3) — Vercel deploy failures: root cause + pre-push/CI type gates

**Shipped**
- Investigated 4 failed Vercel Production deploys (`aa78e60` → `e748f58` →
  `fb347de` → `ebffee2`, all failing after green `631e37f`): local
  `tsc --noEmit` reproduced exactly one error — `recipe-editor.tsx:99`
  `useState` widened `recipeType` to `string`, colliding with the
  `"cooking" | "no_cook"` union required by `recipe_type`. Introduced by
  `aa78e60`; the later 3 failed deploys inherited it (no new problems —
  verified: a single tsc error at `ebffee2`).
- Fix: explicit generic `useState<"cooking" | "no_cook">(...)` in
  `components/recipes/recipe-editor.tsx` — commit `803164d`, pushed →
  Production **Ready**.
- Deeper pattern (this was the 2nd recurrence): cluster 1 was
  `DropdownMenuTrigger asChild` (Base UI uses `render`) + `subcategory.label`
  (row type has `name`), introduced by `a94650e`/`fb767ac`, fixed together in
  `8354034`. Systemic root cause = no pre-push/CI type gate (no hooks, no
  `.github/workflows`; 22× "no tsc/lint/build per request" in this journal) —
  Vercel's production build was the first type-checker to see the code.
- Safeguards added:
  - `scripts/githooks/pre-push` (versioned, marker `parsleypantry-pre-push-hook`):
    runs `npx tsc --noEmit` only (~seconds), prints errors + abort message,
    exits non-zero on failure; no lint, no build.
  - `scripts/install-hooks.sh`: installs the hook into `.git/hooks/pre-push`,
    preserves any foreign hook as `pre-push.bak.<timestamp>` (never overwrites
    a backup), idempotent for its own managed hook.
  - `.github/workflows/typecheck-build.yml`: **"Typecheck and Production
    Build"** (job `build`) on push/PR → `main`; `permissions: contents: read`
    only, no secrets; Node 22 (repo has no `engines`/`.nvmrc`; supabase-js +
    Vercel default want 22+); `npm ci` → `npx tsc --noEmit` → `npm run build`
    with public `NEXT_PUBLIC_*` placeholders (CI has no `.env.local`).
  - README: "Quality gates" section — hook install command, CI description,
    how to make the check required.
- Verified before commit: hook success path (direct run) + failure path
  (stub `npx` on `PATH` → clear errors + exit 1); installer preservation +
  idempotency in a throwaway `/tmp` repo; workflow YAML parse + content
  assertions (name, triggers, permissions, exact commands, no `secrets.`);
  CI-equivalent `npm ci` → tsc → placeholder `npm run build` all green;
  `npm ls` clean (lockfile in sync).
- Committed `9037df1` (exactly the 4 reviewed files) and pushed with the hook
  running normally (tsc passed); `main` in sync with `origin/main`.

**Gotchas**
- The hook is local-only until each contributor runs
  `bash scripts/install-hooks.sh` (README documents it).
- Next 16 `next build` does NOT run ESLint — the 11 pre-existing lint errors
  cannot fail a deploy; only TypeScript errors block builds (both clusters).
- Any push (including this write-up) triggers a Vercel deploy; docs-only
  commits still burn a build slot.
- Stray untracked assets/logs untouched (user decision pending).

**Open — next session**
- Verify the "Typecheck and Production Build / build" check appears on
  GitHub for `9037df1`, then make it required:
  Settings → Branches → main → Require status checks to pass before merging.
- Carried over: apply `20261017120000_recipe_type.sql` (stats/plan select
  `recipe_type` until then); stray untracked file cleanup; optional cleanup
  of the 11 pre-existing lint errors (non-blocking).

## 2026-10-12 (part 46) — Planner shopping: meal-count grocery lines + pantry coverage fix; picker footer hardening

**Shipped**
- Issue 1 (footer "still floats"): the anchored 3-area layout was already correct in the local tree (part 45) but **uncommitted/undeployed** — the live site still ran the old whole-popup scroller. Hardening added: `overflow-hidden` on the picker's `DialogContent` so the footer can never paint outside the dialog box. No other structural change.
- Issue 2 root cause: `shopDays` pooled stock/holds per `stockPoolKey(root, unit)` (unit-aware buckets) — stock in a different unit than the recipe's parsed unit was invisible ("2 cans" need vs "6 floz" stock → 0 available → full shopped). Same bug part 43 fixed for cooking; shopping was never updated.
- New shared helper `poolStockAndHolds()` in `app/(app)/plan/actions.ts`: blind per-root pools (raw sums across all batches, mixed units collapse common unit to null; holds summed raw minus caller's skip rule). Used by BOTH `shopDays` (skips target days' holds) and `resolveDayIngredients` (skips this day's) — dialog/preview/shopping now share identical math.
- `shopDays` coverage: proper units — `needed = toOunces(q,u) ?? q`, `have = toOunces(rawSum, commonUnit) ?? raw`, `available = max(0, have − held)`, `reserve = min(available, needed)`; holds still written per-day in recipe units (unchanged architecture, oldest-day-first). 16 oz stock does NOT cover a 2 lb need.
- **Grocery lines are meal counts, unitless** (user directive): one line per canonical root (or unmatched bare name); quantity = number of SELECTED MEALS with an uncovered requirement after coverage ("2 Ground Beef", "3 Carrots"), `unit: null`. No weight summing/conversion on the list. Same recipe on two days counts twice; duplicate ingredient rows within one recipe count once per meal (per-meal `countedThisMeal` set). Unmatched names always count (no stock by definition) — same as before, but now aggregated per name.
- Reconciliation unchanged: within a run, one aggregated line per ingredient; across runs, `addGroceryItem`'s existing skip-if-unchecked-row-with-item_id convention (no quantity merging, no deletions of manual rows). Checked-off lines never auto-add to inventory, so counts can't corrupt pantry batches. `on_shopping_list` filter, made-day skip, hold wipe/recompute, toasts, `planWeekToGrocery`/`planDaysToGrocery` all preserved. Dropped the now-unused `stockPoolKey` import from actions.ts.
- Bulk produce vs packaged: no schema added. The count is explicitly a MEAL count (unitless), so it never claims "3 bags" — shopper applies bag judgment. A per-item "bulk → cap at 1" toggle remains a possible future addition, deliberately not built.
- Cooking "Mark as made" dialog untouched (user chose to keep part-43 oz conversion there).

**Verify**
- Manual review only — no tsc/lint/build per request. NOT verified on device or against live data.

**Gotchas**
- Grocery quantity semantics CHANGED from "shortfall amount in recipe units" to "count of uncovered meals, unitless" for planner-sourced lines only (source: "planner"). Manual/recipe/low-stock adds unaffected.
- `addGroceryItem` quantity max is 9999 — meal counts are tiny, fine.
- Holds still store recipe-unit amounts; cooking preview subtracts them raw (established part-43 looseness).

**Open — next session**
- Session wrapped 2026-10-12: parts 42–44 pushed as `f975f89`; parts 45–46 pushed as `71baaf0` (Vercel deploy of the footer + meal-count shopping fixes pending).
- User to verify on live: picker footer anchored + clickable (mobile/desktop); "2 Ground Beef"-style lines; covered meals don't count; 16 oz ≠ enough for 2 lb; Bolognese mark-as-made dialog (parts 43–44); PWA white nav bar (part 41).
- Still open: Vercel env vars for reminder cron, `Date.now` prerender error, stray untracked dev files (jpg/svg/log at repo root — never committed), Android PWA scan overlay, sw.js `/icon-192.png` path.

## 2026-10-12 (part 45) — /plan "Select days to shop": anchored footer + working button

**Shipped**
- Root cause (code-level, not device-verified): `overflow-y-auto max-h-[85vh]` was on the WHOLE `DialogContent` — header, controls, day list, and footer all scrolled together; default `flex-shrink: 1` on every child also squashed header/footer on long (14-day) lists, clipping the footer (full-bleed via `-mx-4 -mb-4`) at the scrollport's bottom edge — on mobile that edge sits in/below the OS nav (stale `vh` vs dynamic toolbar), so taps miss the button. Additionally the button was hard-disabled at 0 days with a silent no-op in `shop()`, and the parent closed the dialog BEFORE the action ran, so the internal busy spinner never showed and an error left no in-place retry.
- `components/plan/shop-days-dialog.tsx`: 3-area layout — `DialogContent` = `flex max-h-[85dvh] flex-col gap-3 sm:max-w-md` (no overflow; `sm:max-w-md` also fixes tailwind-merge letting base `sm:max-w-sm` cap the width); header + Select-all/Clear `shrink-0`; new dedicated scroll region around the weeks list (`min-h-0 flex-1 overflow-y-auto overscroll-contain`); footer `shrink-0` (anchored). Counter shows "Select at least one day" at 0. `shop()` now `await onShop(days)` and recovers `busy` on failure so the Loader2 spinner works and retry is possible. `onShop` prop returns `Promise<boolean>`.
- `components/plan/plan-view.tsx`: `runShop` returns `boolean`; `shopSelectedDays` awaits it and closes the dialog only on success (error toast + dialog stays open for retry). Same `planDaysToGrocery` handler, same toast format, same day-selection semantics.

**Verify**
- Manual review only — no tsc/lint/build per request. NOT yet verified on device.

**Gotchas**
- Dialog close-on-success (was close-immediately): behavior change requested by the spec ("allow retrying" after failure).
- Page-behind scroll remains Base UI's modal scroll-lock; `overscroll-contain` only stops scroll chaining from the day list.

**Open — next session**
- Not committed yet (parts 42–45 uncommitted) — commit + push when user asks.
- User to verify: footer anchored while list scrolls; button tappable mobile + desktop; retry after forced error; 0-day hint text.
- Still open: Vercel env vars for reminder cron, `Date.now` prerender error, stray untracked dev files, Android PWA scan overlay, sw.js `/icon-192.png` path; PWA white-bar device verification (part 41); Bolognese mark-as-made dialog verification (part 44).

## 2026-10-12 (part 44) — Mark-as-made dialog: selectable ingredient deduction

**Shipped**
- Dialog ingredient rows are now full-row toggle buttons (`aria-pressed`, `type="button"`, focus-visible ring, hover/press feedback, disabled while submitting). Selected row = `border-primary/40 bg-primary text-primary-foreground` (parsley tokens, readable both themes); quantity/status/optional spans flip to `primary-foreground/80`-style tints when selected. Names, quantities, status text, rounded corners, spacing unchanged.
- Default selection on preview load: indices where `take > 0` (usable stock, incl. partial) — Bolognese: 6 selected, Carrots off. Retry/reopen re-default from fresh pantry state; selection is local-only (cancel/close changes nothing).
- `app/(app)/plan/actions.ts`: new `madeMealSchema = dayKeySchema.extend({ selected: z.array(int 0-99).optional() })`. `markMealMade` builds `wanted = Set(selected)` (absent → null = legacy all-eligible) and skips non-selected indices in the deduction loop — a filter only; all quantities still recomputed server-side (`takePool`, FEFO, weight-batch conversion, delete-at-zero, optional-never-deducted, idempotency guard, holds release, revalidate all preserved). Zero-selection confirm still records the meal.
- `confirm()` snapshots `[...selected]`; toggles ignored while `busy`; footer button still busy-disabled. Dialog description now says "tap an ingredient to choose what leaves your pantry".
- Untouched: `previewMealMade`/`resolveDayIngredients` shape, shopping/holds/grocery, stats, day-dialog/week-meals wrappers (props identical).

**Verify**
- Manual review only — no tsc/lint/build per request. NOT yet verified in app.

**Gotchas**
- Selection keys are preview-order indices (recipe_ingredients sort_order); stable within an open dialog, recomputed server-side on confirm.
- Optional ingredients can be toggled but are still never deducted server-side (established policy).
- Status text always describes real pantry availability, independent of selection (deselecting doesn't change "Not in pantry — need X").

**Open — next session**
- Not committed yet (parts 42–44 all uncommitted) — commit + push when user asks.
- User to verify on Bolognese: default 6-on/Carrots-off, green toggle, deselect blocks deduction, cancel/reopen resets.
- Still open: Vercel env vars for reminder cron, `Date.now` prerender error, stray untracked dev files, Android PWA scan overlay, sw.js `/icon-192.png` path; PWA white-bar device verification (part 41).

## 2026-10-12 (part 43) — Mark-as-made: recipe-editor unit-blind pooling

**Shipped**
- User reported 5/7 Bolognese ingredients still "not in pantry" after part 42 — matching was already identical to the recipe editor (item_id → rootOf, else exact lowercase name → root); the divergence was **stock pooling**. Editor pools ONE quantity per canonical root across all batches/units (`stockByItem[root] += qty`, compares with `toOunces(need) ?? need >= toOunces(have) ?? have`); the dialog pooled per `stockPoolKey(root, unit)` — "2 cans"/"1 cup"/unitless "3" looked up empty buckets → false shortfalls, and the FEFO `.eq("unit", ...)` matched nothing.
- `resolveDayIngredients` (`app/(app)/plan/actions.ts`): pools replaced with editor-style blind root sums — `stockByRoot`/`stockUnitByRoot` (mixed units collapse common unit to null, exactly like recipes/[id]/page.tsx), `heldByRoot` = other-days holds summed raw. Per-ingredient: `needed = toOunces(q, u) ?? q`, `take = min(needed, haveNet)`, `shortfall`; **no unit matching anywhere**. Oz-family conversion retained (exact weights only: lb↔oz↔g); cups/cans/counts compare as plain numbers — recipe units are informational (user's directive: dialog is the decision point for what to remove). Display numbers converted back with `fromOunces` into the recipe's own unit ("Using 1 lb", "Using 2 cans").
- `ResolvedIngredient` reshaped: `unit` now the recipe unit; `needed/available/take/shortfall` recipe-space (preview + dialog); new `takePool` = pool-space amount (oz for weight recipes, raw otherwise) consumed by FEFO; removed `takeParsed`/`parseUnit`.
- `markMealMade` deduction: no unit filter — FEFO pass over the whole canonical group (`.in("item_id", groupIds)` only); per-batch chunk `take = min(batch.qty, remaining / ozPerUnit(batch.unit))` when the batch stores a weight unit, raw decrement otherwise; `remaining -= take * (ozPerUnit ?? 1)`; delete-at-zero (3dp rounding kills float dust), never negative.
- `previewMealMade` mapping unchanged in shape (passes recipe-space fields through); `made-confirm.tsx` unchanged logic, stale "pool units" comment fixed.

**Verify**
- Manual review only — no tsc/lint/build per request. NOT yet verified on the Bolognese.

**Gotchas**
- Blind pooling is intentionally loose (editor semantics): "2 cans" of tomatoes counts against ANY stock of that root regardless of stored unit — accepted per user directive.
- Holding math (holds subtracted raw from pool) mixes units only when other days hold a different unit of the same root — same class of looseness as the editor; shopping flow untouched (still unit-keyed).
- Idempotency, optional-never-deducted, never-block-on-shortfall, no-grocery-touch all preserved from part 42.

**Open — next session**
- Not committed yet (parts 42+43 both uncommitted) — commit + push when user asks.
- User to re-open Bolognese chef-hat: expect 6/7 "using pantry", only Carrots (or whatever's genuinely out) missing; confirm marks made and deducts sensibly.
- Still open: Vercel env vars for reminder cron, `Date.now` prerender error, stray untracked dev files, Android PWA scan overlay, sw.js `/icon-192.png` path; PWA white-bar device verification (part 41).

## 2026-10-12 (part 42) — Mark-as-made dialog: recipe-driven ingredients

**Shipped**
- Root cause: the dialog listed `stock_holds` rows, which only "Shop this week" (`shopDays`) creates — and only for ingredients that were (a) `on_shopping_list`, (b) exact-lowercase name/`item_id` resolvable, (c) >0 pantry stock at shop time. Beef Bolognese's other 5 ingredients were filtered out at one of those stages ("Heavy Cream" vs "Heavy Whipping Cream" never fuzzy-matched at shop time). The "already sent to the grocery list" copy described this design.
- `app/(app)/plan/actions.ts`: new shared `resolveDayIngredients()` — loads the day's recipe + EVERY `recipe_ingredients` row (shopping flag ignored), resolves each via `item_id → rootOf()` or exact lowercase catalog-name → root (canonical-root pooling identical to shopDays, so existing `canonical_item_id` mappings like Heavy Whipping Cream → Heavy Cream work), pools availability oz-normalized minus other days' holds (this day's own holds excluded), computes needed/available/take/shortfall per ingredient; unmatched names reported, never dropped.
- `previewMealMade` rewritten on top of it (read-only; no holds/grocery touched); new item shape: recipe name, quantityText, optional, pantryName (shown only when it differs from the recipe name), matched, unit/needed/available/take/shortfall in pool units.
- `markMealMade`: **idempotent** (already-made day → ok, no re-deduct — new server-side double-submit guard); now deducts `takeParsed` per non-optional ingredient FEFO across the canonical group, same-unit batch filter, delete-at-zero, never negative (established consumption loop, sourced from the recipe instead of holds); still releases the day's holds; never touches the grocery list. Optional ingredients: displayed, never deducted (preserves their established non-participation).
- `components/plan/made-confirm.tsx`: every ingredient rendered as a card — bold recipe name (+ "optional" tag), recipe quantity text, status line ("Using X from pantry"/"from {pantry item}", "Have X — short Y", "Not in pantry — need X", "Not matched to pantry — nothing will be deducted"). Removed BOTH shopping-list claims (empty-state "Run Shop this week" paragraph + "already sent to the grocery list" footnote). New empty state: recipe has no ingredients → marking just records the meal. Confirm never blocked by shortfalls; open/cancel still deduct nothing.
- Unchanged: `shopDays`/Shop this week, grocery actions, `unmarkMealMade`, stats (still `made_at`-derived), day-dialog/week-meals wiring (props identical).

**Verify**
- Manual review only — no tsc/lint/build per request. NOT yet verified on the Bolognese (user must click chef-hat and confirm 7/7 rows + Heavy Cream→Heavy Whipping Cream match).

**Gotchas**
- Fuzzy `matchCanonical` still NOT auto-applied at cook time (review-only by design); unresolvable names show "not matched" instead.
- Deduction unit filter = recipe's parsed unit (same as the old hold.unit filter); oz-pooling is display/availability math. Mixed-unit batches (lb recipe vs oz stock) behave exactly as the old hold flow did.
- Resolution failure after `made_at` is stamped records the meal without deduction (same partial-failure window the old flow had); the idempotency guard means a retry won't deduct later.

**Open — next session**
- Not committed yet — commit + push when user asks.
- User to verify acceptance criteria on Beef Bolognese.
- Still open: Vercel env vars for reminder cron, `Date.now` prerender error, stray untracked dev files, Android PWA scan overlay, sw.js `/icon-192.png` path.

## 2026-10-12 (part 41) — Installed-PWA white bottom bar (Android/Samsung)

**Shipped**
- Root cause (code-level, not yet device-verified): static `<meta name="theme-color">` was keyed to OS `prefers-color-scheme` with pure `#ffffff` for light — Android paints the installed app's system nav strip with that meta, which diverges from the class-based next-themes page bg (`#fbfaf7` light / `#171a17` dark, user-toggleable). Chrome tab hides the strip behind its toolbar → "correct in Chrome, white in installed app" (Samsung OS light or app forced dark); Motorola presumably dark-OS.
- `components/theme-color-sync.tsx` (new, client): on mount + theme change, sets ALL `meta[name="theme-color"]` content to `#171a17` (dark) / `#fbfaf7` (light) via `useTheme().resolvedTheme` — meta now follows the app theme, not the OS scheme. Mounted inside `ThemeProvider` in root layout.
- `app/layout.tsx`: light static fallback `#ffffff` → `#fbfaf7` (matches `--background` token; pre-hydration paint only).
- Untouched on purpose: manifest `theme_color: #009444` (overridden by meta on modern Android), `background_color: #ffffff` (splash-only), SW (network-only, no cache), all nav/safe-area CSS.

**Verify**
- Manual review only — no tsc/lint/build per request. NOT yet verified on either phone.

**Gotchas**
- If a One UI build ignores theme-color for WebAPKs entirely, web cannot override it — meta is the supported mechanism, note only.
- WebAPK meta updates can lag on Samsung: open site once in Chrome, force-stop the installed app, reopen; reinstall shortcut only as last resort.

**Open — next session**
- Not committed yet — commit + push when user asks.
- User to verify white bar gone on Galaxy S25+ (all 3 theme modes) and unchanged on Razr.
- Still open: Vercel env vars for reminder cron, `Date.now` blocking-prerender error, stray untracked dev files, Android PWA scan overlay, sw.js notification icon path references nonexistent `/icon-192.png` (icons are `icon-192x192.png`).

## 2026-10-12 (part 40) — Leftovers widget: added date + age

**Shipped**
- Leftovers rows now show one-line meta after the (now `font-semibold`) name: `Added Oct 9 · 3 days ago` / `· Yesterday` / `· Today`, muted `font-normal` secondary styling, inside the existing `min-w-0 flex-1 truncate` span (long names ellipsize, no overflow; X button untouched).
- **No migration, no schema change** (user's call): the date is derived client-side from the existing `created_at` timestamptz (already fetched via `select("*")`, already in `LeftoverRow`). Local calendar date via `getFullYear/getMonth/getDate` in the browser zone (no UTC day-shift); age = calendar-day diff of two UTC-midnight-parsed date keys (DST-immune); negative clamps to Today; invalid timestamp → meta omitted.
- `lib/use-now.ts`: `subscribe` now polls `setInterval(onStoreChange, 60_000)` (was a no-op) so `useToday()`/`useHour()` re-read at local midnight/on the hour even when idle — React bails out unless the snapshot changed. Fixes live rollover for this widget AND the other 7 consumers (greeting, mini-calendar, week-meals, plan, stats). SSR/hydration unchanged (`getServerSnapshot` still the server snapshot).
- Helpers `localDateKey`/`dayDiff`/`formatAdded` live in the widget file (only consumer); date rendered `toLocaleDateString("en-US", { month: "short", day: "numeric" })`.

**Verify**
- Manual review only — no tsc/lint/build per request.

**Gotchas**
- Displayed date follows the *viewing device's* current zone (travel → item may re-date); chosen deliberately over a frozen `date_added` column.
- Age labels roll over at local midnight via the use-now poll (up to 60s lag), not instantly.

**Open — next session**
- Not committed yet — commit + push when user asks.
- Still open: Vercel env vars for the reminder cron (VAPID/service-role/CRON_SECRET), `Date.now` blocking-prerender error, stray untracked dev files, Android PWA scan overlay.

## 2026-10-12 (part 39) — Daily leftovers reminder (phase 2)

**Shipped**
- Migration `supabase/migrations/20261016120000_reminder_notifications.sql` (**NOT yet applied**): `notification_settings` (per-user PK, `enabled` false, `local_time` '18:00', `timezone` IANA, `generic_message` privacy flag; RLS own-row all) + `push_subscriptions` (endpoint-unique, own-row RLS) + `leftover_reminder_deliveries` (unique `(subscription_id, local_date)`, **zero policies** — cron-only via service role).
- `lib/reminder.ts` (pure): `localParts` (Intl `hourCycle: "h23"`, en-CA → "YYYY-MM-DD" + minutes), `parseLocalTime`, `isDue` (elapsed `(now - sched + 1440) % 1440 < 120`, wraps midnight), `reminderLocalDate` (wrap → yesterday's day as the dedup key), `composeReminder` (title "Don't forget your leftovers!"; 1 item singular "Enjoy it…"; 2–3 enumerated; 4+ → first two + "and N more"; generic/empty fallback; 30-char name trim with ellipsis).
- `lib/supabase/admin.ts` (server-only): service-role client, throws if `SUPABASE_SERVICE_ROLE_KEY` unset.
- `app/(app)/settings/actions.ts`: `updateLeftoverReminder` (zod patch merge-then-upsert on user_id; timezone validated via `Intl.DateTimeFormat`), `savePushSubscription` (endpoint https URL + base64url keys; upsert on endpoint).
- `app/api/cron/leftovers-reminders/route.ts` (GET, `maxDuration=60`): fail-closed `Bearer ${CRON_SECRET}`; VAPID setup from env (500 if missing); enabled users with timezone → per-user due check → resolve household (`profiles.current_household_id` → first membership) → load leftovers → claim insert (23505 = already claimed, skip) → `webpush.sendNotification` (payload `{title, body, url:"/home#leftovers"}`, TTL 6h, urgency normal, topic leftovers-daily). Error policy: 404/410/400/413 → deactivate sub + keep claim; 401/403 → 500 (VAPID misconfig); 429/5xx/network → delete claim so a later hourly band retries; no leftovers → NOT claimed (sends later in window if items appear).
- `vercel.json` (new): 24 crons `0 H * * *` × 24, all → `/api/cron/leftovers-reminders` (Hobby allows one expression per deployment; hourly bands + due-window logic = "fire sometime in the hour containing the user's chosen time").
- `components/settings/leftover-reminder-section.tsx`: enable switch, time input (saves on blur), "Hide item names" switch, `Enable on this device` button (requests `Notification.permission` **only inside this click** — iOS gesture rule; registers `/sw.js` itself since the app auto-registers production-only; `pushManager.subscribe` → `savePushSubscription`); device-support detection (PushManager missing → unsupported; iOS non-standalone → install-to-Home-Screen message, button disabled).
- `app/(app)/settings/page.tsx` + `settings-view.tsx`: `notification_settings` fetch (5th Promise.all query, `.maybeSingle()`, tolerated error), `reminder` prop, section mounted between Appearance and Data.
- `public/sw.js`: `push` (json payload w/ generic fallback, showNotification icon/badge `/icon-192.png`, data.url) + `notificationclick` (close, focus existing client + navigate, else openWindow). Existing install/activate/fetch handlers untouched.
- `components/home/leftovers-widget.tsx`: added `id="leftovers"` (notification tap target, `/home#leftovers`).
- `.env.example` + README (Deploy): VAPID keypair generation, the 5 server env vars (names only, never values), Hobby-cron explanation, iOS Home Screen caveat, new migration named in the run-before-deploy list.
- Deps: `web-push` + `@types/web-push` (engine warnings pre-existing, Node 20 local vs Node 22 wanted).

**Verify**
- Manual review only — no tsc/lint/build per request.

**Gotchas**
- Notification settings are **per-user**, not per-household (unlike the widget's household-scoped list).
- Migration must run before enabling (Settings section tolerates missing table → null settings).
- `notification_settings.local_time` is PostgREST `time` ("18:00:00") — UI shows HH:MM via `timeValue()`.
- Cron claim happens BEFORE send; a crash between claim and send that day loses that device's reminder (acceptable — no double-send ever).
- 401/403 mid-loop aborts the whole run with 500 (VAPID broken for everyone — fail loud).
- Web push on iOS/iPadOS 16.4+ only in installed Home Screen PWA; Safari private mode lacks PushManager → "unsupported".

**Open — next session**
- **Apply `20261016120000_reminder_notifications.sql` + the Phase 1 leftovers migration if not yet done** in the SQL Editor.
- Set the 5 env vars in Vercel (generate VAPID keys via `npx web-push generate-vapid-keys`).
- Not committed yet — commit + push when user asks.
- Still open from before: `Date.now` blocking-prerender error, stray untracked dev files, Android PWA scan overlay.

## 2026-10-12 (part 38) — Leftovers widget (phase 1)

**Shipped**
- New standalone "Leftovers" card on the Home dashboard (right rail, first child — directly below Smart Actions, above Snacks): `components/home/leftovers-widget.tsx` (`Refrigerator` icon, house `section rounded-2xl border bg-card p-4 shadow-sm` styling, dark mode free via CSS vars). Rows render name + X ghost button; `[+ Add]` form at the bottom (`Input` + `Plus` button, categories-view pattern).
  - States: page Suspense skeleton covers initial load; `rows === null` (query failed) → "Couldn't load leftovers." + Try again (`router.refresh()`), **never rendered as empty**; empty → dashed-border hint; per-row spinner while deleting; sonner toasts on errors.
  - Add: trim + reject empty (client and server), 160-char cap, busy flag blocks double-submit (the only duplicate guard — same name can be added intentionally, no unique constraint). Success → clear input + `router.refresh()`.
  - X: permanent delete (no confirm/archive/undo); row retained + `toast.error` on failure; 0-rows-deleted treated as success (idempotent); all X buttons disabled while one delete is in flight.
- `app/(app)/home/actions.ts` (new): `addLeftover` / `deleteLeftover` — house pattern (`ActionResult` union local to file, `requireDal()` inside try, `.eq("household_id", householdId)` on top of RLS, `revalidatePath("/home")` on success, catch → returned error).
- Migration `supabase/migrations/20261015120000_leftovers.sql` (**NOT yet applied**): `public.leftovers` (id, household_id → households cascade, name, created_at), index `(household_id, created_at)`, RLS enabled + single `for all using/check (public.is_member(household_id))` policy (house pattern), added to `supabase_realtime` publication (global realtime-sync refreshes other devices).
- `lib/types.ts`: `LeftoverRow`. `app/(app)/home/page.tsx`: 13th query in the `Promise.all` — the only one that checks `.error` (error → `null`, not `[]`); +1 skeleton in the right rail. `components/home/home-view.tsx`: `leftovers` prop + widget inserted (no existing widget moved).

**Verify**
- Manual review only — no tsc/lint/build per request. Files re-read and checked by hand.

**Gotchas**
- Household-scoped (user's choice), not per-user — all household members share one list; matches every other table's RLS.
- Leftovers are pure reminders: no inventory/plan/grocery linkage, no age-based cleanup (spec).
- Widget shows error state (not empty) until the migration is applied — expected before setup.

**Open — next session**
- **Apply `supabase/migrations/20261015120000_leftovers.sql` in the SQL Editor** (20261014120000_purchased_frozen.sql confirmed applied by user).
- Phase 2 of the leftovers work incoming.
- Android PWA scan debug overlay readings (part 9 still open).
- Clean up stray untracked dev files (images, `dev.log`, etc.) before release.

## 2026-10-11 (part 37) — Shopping fullscreen now shows only the list

**Shipped**
- Grocery `/grocery` fullscreen toggle (existing `lib/fullscreen.ts` singleton + `nav.tsx`/`app-main.tsx` chrome hiding) now hides the in-page controls too:
  - `[Aisles | Categories]` toggle (desktop + mobile), `[+ Add]`, `[Stores]`, store pills (names/counts/selection), the "Type to add an item…" search + results dropdown, and the "create a store" hint.
  - Still visible: title + "N to buy · M in cart", progress bar, the fullscreen/exit button (stays right-aligned in the same sticky row), the list grid (aisle/category headings, items, checkboxes, quantities, item actions), empty states, and the "Finish shopping" bar.
- Toolbar collapses to one compact sticky line in fullscreen, so the list takes the freed space; normal mode is unchanged; desktop unaffected (toggle is `md:hidden`); flag still auto-resets on route change.
- Store-name group headings inside the list (shown when >1 store is active) deliberately stay — they're part of the list structure.

**Verify** (manual only — no tsc/lint/build per request)
- Mobile `/grocery` → Maximize2: header, bottom nav, Add, Stores, toggle, pills, search gone; list + progress + Finish shopping + exit button remain; Minimize2 restores; navigate away → resets; desktop unchanged.
- Committed + pushed to main (`b6a17f6`).

**Open — next session**
- Apply `supabase/migrations/20261014120000_purchased_frozen.sql` (if not already).
- Android PWA scan debug overlay readings (part 9 still open).
- Clean up stray untracked dev files (images, `dev.log`, etc.) before release.

## 2026-10-11 (part 36) — Standardized barcode scanning + purchased-frozen state + persistent shop trip

**Shipped**
- Every barcode scan (Pantry header, Add form, Just Bought) opens the inventory add form with the barcode prefilled and looked up. Scanning never changes stock — only saving the form calls `addToInventory` (existing batch/merge rules preserved).
  - `inventory-view.tsx`: `handleBarcode` → `/inventory/add?barcode=…&scan=<Date.now()>`; no longer routes known barcodes to the item detail page; codes under 4 chars get a toast instead of a silent no-op.
  - `add/page.tsx`: barcode param accepts any printable 4–64 char code (was digits-only 6–14, which silently dropped CODE-128/Code-39 store codes); new `scan` param becomes the form's `lookupKey`.
  - `add-form.tsx`: fresh-scan reset keyed on `lookupKey` + `lastLookupRef` (re-runs lookup even when `<Activity>` reuses the route instance); pantry-then-Open-Food-Facts lookup; name/expiry "dirty" refs so async lookups never clobber what the user typed; double-submit ref guard; barcode field no longer `pattern="[0-9]*"` (that blocked submit for non-numeric codes).
- Three distinct frozen states now persist (previously: "frozen with a date" vs everything else):
  - not tracked (freezer but frozen off / legacy rows) | frozen now (`frozen_at` set) | purchased already frozen (`purchased_frozen` true, `frozen_at` null, no countdown invented).
  - Migration `supabase/migrations/20261014120000_purchased_frozen.sql`: adds `inventory.purchased_frozen`, rebuilds `inventory_batch_key` to include it.
  - Batch key includes `purchased_frozen` — `addToInventory`/`updateInventory`/`restoreBatches` match full freeze identity, so an add never overwrites another batch's frozen status.
  - `ExpiryChip` shows "Purchased frozen"; batch dialog shows "❄️ Purchased frozen — original date unknown"; FreezeDialog initializes from and explicitly sends `purchasedFrozen` (unchecking clears it).
- New shared UI `components/inventory/entry-fields.tsx`: `QuantityStepper`, `LocationPicker`, `FreezerFields`, `FreezeValue`, `freezeInputFor()` — reused by the add form and the Just Bought confirm sheet. `mode: now` → `frozenAt` today + food-type months; `mode: purchased` → flag only; not-freezer or frozen-off → `{}`.
- Just Bought trip survives navigation: `useStoredJson` (new, in `lib/use-local-storage.ts`) under localStorage key `pp-shop-session`.
  - Known barcode → `ConfirmItemSheet` (qty stepper, expiry, location, FreezerFields) with the camera paused (`Scanner active={!confirm}`); unknown barcode → hand-off to the shared Add form.
  - `+1` on a trip line re-sends the exact freeze inputs recorded at save (stored resolved, so freeze-now never re-stamps a later date); `UnknownItemSheet`/`addKnown` removed.
  - Trip lines show "purchased frozen" / "frozen YYYY-MM-DD"; Done and Clear wipe the trip.

**Verify** (manual only — no tsc/lint/build per request)
- Apply the migration, then: scan a pantry item (→ add form prefilled), scan a known barcode in Just Bought (→ confirm sheet; freezer fields appear once location = Freezer), scan an unknown barcode (→ add form), save, check the trip line + freezer chips, and navigate away/back mid-trip to confirm the trip survives.
- Committed + pushed to main (`6e55ae5`).

**Gotchas**
- No backfill: pre-existing freezer rows with no date stay "untracked" — indistinguishable from genuinely untracked by design.
- "Freezing it now" always stamps today; use "Edit freezer details" to backdate.
- Items added via the Add form during a shop trip are not appended to the trip list (avoids double counting).
- Trip is per-device localStorage; survives navigation, not Done/Clear.

**Open — next session**
- Apply `supabase/migrations/20261014120000_purchased_frozen.sql`.
- Android PWA scan debug overlay readings (part 9 still open).
- Optional: append Add-form saves made during a shop trip into the trip list.
- Clean up stray untracked dev files (images, `dev.log`, etc.) before release.

## 2026-10-11 — Grocery item memory (store recall + frequency/recency ranking)

**Shipped**
- Durable per-item "where I buy this" memory + usage stats for smarter grocery:
  - New table `public.item_stores` (household_id, item_id, store_id) — parallel to `item_store_aisles`.
  - New columns on `items`: `grocery_add_count`, `grocery_last_added_at`.
  - Migration: `supabase/migrations/20261013120000_grocery_item_memory.sql`.
- `lib/grocery.ts`:
  - `findOrCreateCatalogItem` — free-text adds (Manual tab, recipe ingredients without links) now create catalog rows so they can be remembered.
  - `bumpGroceryAddMemory` — increments count + timestamp on catalog item.
  - `rememberItemStores` — persists chosen stores for a catalog item.
  - `fileGroceryItem` now prefers remembered `item_stores` for new lines (falls back to primary/default).
  - `ensureGroceryItem` updated for the same (used by inventory low-stock, consume, add-to-list).
- `app/(app)/grocery/actions.ts`:
  - `addGroceryItem` resolves free-text to catalog, bumps memory on create, files using memory.
  - `setGroceryItemStores` now also calls `rememberItemStores` (editing "Buy at" teaches the system for future adds).
  - `restoreGroceryItems` re-files using memory.
  - `addManyGroceryItems` flows through the above.
- `app/(app)/grocery/page.tsx` + `components/grocery/grocery-view.tsx`: catalog select includes the new columns; type-ahead search sorts by (startsWith, -count, -recency, name).
- All grocery add paths (manual/quick-add, add-sheet, recipes, planner, inventory auto-restock/consume, home smart actions) now populate memory and benefit from it.

**Verify**
- `npx tsc --noEmit` clean.
- `npm run lint` clean on touched files (pre-existing unrelated lint issues remain elsewhere).
- `npm run build` succeeds.
- Committed + pushed to main.

**Gotchas**
- Apply the migration before using (new items won't remember stores/counts until then; existing adds continue to work).
- Memory only seeds the *initial* filing of a line; you can still re-assign per-trip via the item dialog.
- Counts/recency only affect the in-page type-ahead on /grocery (not global search).

**Open — next session**
- Apply `supabase/migrations/20261013120000_grocery_item_memory.sql` (and any other pending); verify per-item store memory auto-filing + type-ahead ranking by usage.
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).
- Clean up stray untracked dev files (images, dev.log, etc.) before release.

## 2026-10-10 (part 35) — Grocery edit dialog: mobile footer matches desktop ([Trash][Save])

**Shipped**
- `components/grocery/item-dialog.tsx`: mobile footer was stacked (`DialogFooter` defaults to `flex-col-reverse` <640px → trash chip above Save). Now one row matching desktop.
  - Footer: added `flex-row` (overrides `flex-col-reverse`; DOM order `[Delete, Save]` → `[Trash][Save]`). `sm:flex-row sm:justify-end` unchanged, so desktop is identical.
  - Delete: dropped `size="icon-sm"`, now `h-11 w-11 sm:h-8 sm:w-auto sm:px-2.5` — 44px square on mobile aligned with the tall `h-11` Save; compact chip restored at `sm:`. (Button merges className via cn/twMerge, so these override the default `h-8`.)
  - Save untouched (`h-11 flex-1 sm:h-8`).

**Verify**
- Manual review only (no tsc/lint/build per request). Mobile /grocery → tap item: footer is `[🗑][SAVE]`, full width, matching heights. Desktop unchanged.

**Open — Next Session**
- Build + tsc + lint verified + pushed in 2026-10-11 session (covers recent parts).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 34) — Pantry Scan: hidden on mobile; add-form Scan primary + wider

**Shipped**
- `components/inventory/inventory-view.tsx:208`: header Scan button gained `hidden sm:inline-flex` — gone on mobile (search stretches full width), kept on desktop. Mobile scanning now only via `[+ Add]` and "Just bought", matching the request.
- `components/inventory/add-form.tsx:429-437`: barcode-field Scan button `variant="outline"` → default (primary/filled) + `px-4` (was px-2.5) for a wider tap target. Height unchanged so it still aligns with the input.

**Verify**
- Manual review only (no tsc/lint/build per request). Mobile /inventory: no Scan by search. /inventory/add: wider filled-blue Scan next to barcode.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–34).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 33) — Pantry detail: stop pre-filling Unit with "oz"

**Shipped**
- **Bug**: `/inventory/{id}` showed Unit filled with `oz` on entry. Cause: `detail-form.tsx:78` seeded the field with `initialItem.unit ?? "oz"` — items with a NULL `items.unit` (KitchenOwl imports, canonical-root creation never write a unit) rendered the literal `"oz"` as a *value*, not the grey hint. The input already had `placeholder="oz"`.
- **`components/inventory/detail-form.tsx:78`**: `?? "oz"` → `?? ""`. Save unaffected (`unit.trim() || null` keeps empty as NULL).
- Not the Activity/state-preservation bug — a different item can't leak its unit (the `[id]` param is in the Activity key, so each item's page remounts fresh).

**Known-not-fixed (deferred by request)**
- The detail page's Save writes the unit to the *anchor batch row* but never to `items.unit` (`actions.ts` item-patch omits `unit`) — a unit you set isn't persisted at item level. Stopped the fabricated-`oz` leak; persistence left as-is.

**Verify**
- Manual review only (no tsc/lint/build per request). Open an item with no unit: field empty, `oz` shows as placeholder only.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–33).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 32) — Recipes: fix stale "leftovers" pre-fill on New recipe

**Shipped**
- **Bug**: created + saved a recipe, then "New recipe" still showed it pre-filled. Cause: this Next.js (`cacheComponents: true`) hides pages with React `<Activity>` instead of unmounting on navigation, preserving client state for ~3 routes — `/recipes/new` kept the saved values. Not localStorage, no draft feature.
- **`components/recipes/recipe-editor.tsx`** `save()`: the create branch now clears every field (name, description, prep/cook, yields, source, tags, ingredient rows) before `router.push`. Mirrors `add-form.tsx` (why pantry add never had this bug) per `node_modules/next/dist/docs/.../preserving-ui-state.md`. Edit branch untouched (lands on the edit page, where the data belongs).

**Verify**
- Manual review only (no tsc/lint/build per request). Create recipe → save → New recipe: form empty.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–32).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 31) — Pantry: mobile Scan button is now primary with icon

**Shipped**
- `components/inventory/inventory-view.tsx` sticky-header Scan button: added `<ScanBarcode />` icon; mobile-first restyle — filled primary (`bg-primary text-primary-foreground hover:bg-primary/80`) on phones, `sm:` restores the old outline look (`sm:bg-background sm:text-foreground sm:border-border` + dark `sm:dark:border-input sm:dark:bg-input/30 sm:dark:hover:bg-input/50`). Same `size="sm"`/`h-9` and ScanSheet flow. Desktop adds only the small icon.
- Empty-state "Scan barcode", add-form Scan, and "Just bought" deliberately untouched.

**Verify**
- Manual review only (no tsc/lint/build per request). Check <640px /inventory: Scan is a filled primary icon+label button beside search; ≥640px unchanged outline.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–31).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 30) — Edit dialogs: larger mobile Save, smaller mobile Delete

**Shipped**
- `components/grocery/item-dialog.tsx` footer: Save `h-11 flex-1 sm:h-8` (44px full-width tap target on mobile); Delete/Remove `size="icon-sm"` + `sm:h-8 sm:w-auto sm:px-2.5` (28px chip on mobile, pixel-identical on desktop).
- `components/inventory/batch-dialog.tsx` footer: Save/`Add batch` `h-11 sm:h-8`; Remove `h-7 text-xs sm:h-8 sm:text-sm`. Cancel untouched. Desktop unchanged in both (`sm:` restores defaults; `DialogFooter` stacks them Save→Cancel→Remove on mobile via `flex-col-reverse`).

**Verify**
- Manual review only (no tsc/lint/build per request). Check <640px: tall full-width Save on top, small Delete/Remove at bottom.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–30).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 29) — /stats page: cooking history, habits, planning + pantry insights

**Shipped**
- **New `/stats` page** (zero migrations — existing `made_at` + `kind` columns carry everything):
  - `lib/stats.ts`: all pure calculations — period ranges (`all`/`year`/`90`/`30` via `?period=`), cooked occurrences (made_at set AND kind null, filtered by LOCAL date of made_at via `localDateOfTimestamp`), cooking streak (≥1 cooked per date; no-cook neither extends nor breaks), distinct No Cooking Days (scheduled dates of kind='no_cook' in range), favorites ranked count-then-recency, weekly (30/90) / monthly (year/all) CSS bar buckets, most active weekday (Mon-first), new-recipes-tried (earliest-ever cooked date in range — reliable, full history), milestones (25/50/100/250/500 all-time), planning stats (planned/cooked/no-cook/eating-out/meal-kit + past-due completion rate excluding non-cook kinds + most-planned recipes), pantry snapshot (expired/expiring-soon ≤3 days + canonical-pool coverage of upcoming planned ingredient lines with holds on other days subtracted).
  - `app/(app)/stats/page.tsx`: server component fetches all meal_plan_days, recipes (id, name), inventory, items catalog, stock_holds, plus on_shopping_list ingredient lines for planned un-made recipe ids; Suspense-wrapped for `useSearchParams`.
  - `components/stats/stats-view.tsx`: period segmented control (ThemePicker radiogroup pattern), 5 overview cards (No Cooking card dashed), favorites top-5 + show-all, cooking habits (CSS bar chart — no chart library, avg/week, active day, new recipes, milestone chips + progress), meal planning (+ completion-rate sentence naming eating-out/meal-kit exclusions), pantry insights (expiry lists, coverage bar, honest "consumption isn't tracked" note — most-used-ingredients deliberately omitted). `useToday()` supplies today; server never reads wall clock.
  - **Undo made**: new `unmarkMealMade` server action (clears made_at, revalidates /plan /home /stats); DayDialog's "Made" pill is now a clickable undo button — toast warns pantry stock used at confirm time is NOT restored (consumption isn't logged).
  - **Home card**: `components/stats/stats-summary.tsx` — compact "Your Stats" (cooked / this month / streak / no-cook) mounted in home-view right stack after MiniCalendar, before PromoCard; reuses the already-fetched `meals` (zero extra queries).
  - **Nav**: sidebar item Stats (ChartColumn) between Recipes and Settings; mobile header icon beside Search; bottom bar stays 5 items. NavFallback already renders 7 skeleton rows.
- `lib/meal-summary.ts`: exported `buildPantryPools`/`resolveLine`/`PantryPools` (were private) for coverage math.

**Gotchas**
- Cooked = made_at AND kind is null, by LOCAL date of made_at. No Cooking entries are never counted as cooked, never in streak/favorites/milestones; completion-rate denominator only kind-less past-due plans.
- Coverage subtracts holds on days OUTSIDE the upcoming-demand set (reservations respected); no consumption tracking yet — stats page says so explicitly rather than faking usage numbers.
- `mondayOf` takes a Date — stats.ts wraps it in `mondayIso(iso)`. Undo does NOT restore consumed pantry stock (documented in toast + sessions).
- lucide exports `ChartColumn` (not `BarChart3`).

**Verify**
- Manual review only (no tsc/lint/build per request). Check: /stats period switch updates all sections; streak excludes no-cook days; DayDialog undo flips Made→planned and refreshes /stats; Home card totals match /stats all-time.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–29).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).



## 2026-10-10 (part 28) — /search: page search bar desktop-hidden (mobile keeps it)

**Shipped**
- `app/(app)/search/page.tsx`: on-page GET form (the duplicate that sat under the persistent nav `SearchForm` on desktop) gained `md:hidden`, plus a comment explaining the split. **Mobile keeps the input** — the mobile nav header only has a Search *icon* linking to `/search`, so the page form is the only place phone users can type; desktop now shows only the sidebar/header search. `SearchSkeleton`'s input-sized bar also `md:hidden` so desktop never flashes a phantom bar.

**Gotchas**
- Desktop: two search bars at once was the bug; mobile deliberately unchanged. `autoFocus` kept (mobile landing → keyboard up is the intended flow).
- If mobile search ever needs a sheet/dialog instead, revisit the nav icon's destination.

**Verify**
- Manual review only (no tsc/lint/build per request). Check: desktop /search?q=x shows no page bar; mobile (<768px) still has it.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–28).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 27) — Recipes: brighter dark-mode row names

**Shipped**
- `components/recipes/recipes-view.tsx` name span: added `relative` + `dark:text-zinc-50`. Two causes of the "dull" names: (1) the absolute-positioned gradient wash (`inset-0`, opacity-50) painted **over** the in-flow name span, tinting it with the deep dark stop; (2) base color was only `--foreground` `#f2f4ef`. `relative` lifts the name above the wash; `dark:text-zinc-50` (soft white, per request) brightens dark mode. Light mode unchanged.

**Verify**
- Manual review only (no tsc/lint/build per request).

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–27).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 26) — Recipes: dark-mode row gradients fixed at source

**Shipped**
- **Root cause**: `recipes-view.tsx` painted the row wash with `grad.split(" ")[0]` — kept only the light `from-*` class and discarded every `dark:` variant from `tileGradient()`, so dark mode rendered light pastels (`*-100`) at 50% opacity over charcoal (the washed gray/blue-purple-green look). The part-23 dark stops also used near-black `*-950/60` opacity — the "light color with reduced opacity" pattern.
- **`lib/tiles.ts`**: `GRADIENTS` rewritten as from-stop-only pairs — light stops **unchanged** (`from-emerald-100` etc., same 8 assignments per recipe name); dark stops now solid deep/subdued colors: emerald-900, violet-950, stone-800 (warm charcoal), blue-950, rose-950, green-900, indigo-950, cyan-900. Dropped the dead `to-*` stops (only consumer fades with `to-transparent`); `tileGradient` JSDoc updated. `tileFor` left as-is (unused export).
- **`components/recipes/recipes-view.tsx`**: `grad.split(" ")[0]` → `grad`, so the `dark:` from-stop reaches the DOM. Row keeps `bg-gradient-to-r … to-transparent opacity-50` — right edge still fades to the page surface in both themes; layout/heights/tags/columns untouched.

**Gotchas**
- Only consumer of `tileGradient` is the recipes list; home hero gradient (`home-view.tsx:30`) has its own dark pair — untouched.
- `opacity-50` now halves the solid deep stops in dark (subtle wash by design; bump to a darker stop if too faint).
- Text/tag contrast unchanged — gradients only got darker behind them.

**Verify**
- Manual review only (no tsc/lint/build per request). Browser check: toggle Light/Dark in nav — washes switch live via `dark:` class on `<html>`, no refresh.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24–26).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 25) — /plan cards: widget MealIcon, MON | OCT 5, per-day 6/9

**Shipped**
- **Extracted `MealIcon`** (`components/plan/meal-icon.tsx`) from the Home dinners widget (`week-meals.tsx`): same `rounded-full tint.dot` circle — ChefHat (today, unmade), white Check (made), `knifefork2.svg` white via `brightness-0 invert` (recipe), KindIcon/StickyNote fallbacks. `onMark` now optional: Home passes it (today circle clickable → MadeConfirm, hover ring); /plan omits it (decorative — whole card opens DayDialog). `week-meals.tsx` imports it; Home visuals unchanged.
- **/plan DayCard redesign** (left-aligned per request): food-emoji "images" removed; date row now **"MON | OCT 5"** (uppercase weekday · dim pipe · uppercase month); "Made ✓" pill removed — replaced by the `MealIcon` circle at `size-12`; card content left-aligned (`items-center gap-2.5` circle + title/meta column, not centered like the widget); title + meta line **`35 min · 6/9`** (time when >0; coverage emerald bold when fully covered, muted otherwise); note line at bottom via `mt-auto`. Unplanned = dashed card, "Plan a meal" only. Today via `useToday()` (hydration-safe hook, same as Home).
- **Per-recipe pantry coverage**: `lib/meal-summary.ts` refactored — shared `buildPantryPools` + `resolveLine` (canonical/oz pooling) used by `buildWeekSummary` and new **`buildRecipeCoverage(ingredients, inventory, items) → Map<recipeId, {total, inPantry}>`**. `plan/page.tsx` computes `coverageById` for all planned un-made recipes in the 14-day window and passes it to `PlanView`.

**Gotchas**
- 6/9 = that recipe's **ingredient lines** covered by raw pantry stock (holds ignored, Quick Bites parity) — same math as the week tile.
- Today-ChefHat on /plan is decorative; mark-made lives one tap deeper in DayDialog (Home keeps the quick MadeConfirm).
- Week Ingredients tile + three shop buttons from part 24 unchanged.

**Verify**
- Manual code review only (no tsc/lint/build per request). Visual pass pending: circle sizes in 2-col grid, MON | OCT 5 spacing, emerald 6/6, today's ChefHat flip.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped (covers parts 24+25).
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 24) — /plan: 14-day card grid, 3 shop actions, ingredient summaries

**Shipped**
- **/plan layout rewrite** (`components/plan/plan-view.tsx`): 7-row vertical list → **14-day (2-week) card grid**. Each week = section with "Week 1/2 · Oct 13–19" header + `grid-cols-1 sm:grid-cols-2` of 7 day cards + 1 **Ingredients Summary tile** (equal `min-h-24` cards); `border-t` divider between weeks. Day cards follow Home's tinted-card language (`tintFor(recipe.name)` / kind tint / `NOTE_TINT`, unplanned = dashed border) — **image/gradient tiles removed**, replaced with small inline `foodEmoji`/`KindIcon`/`StickyNote`/`Plus`. Open-day state is now `{weekStart, dayIndex}` (DayDialog reused unchanged, mounted per week).
- **Three shop actions** in the header (shared busy flag): **Shop this week** (primary, existing `planWeekToGrocery`), **Shop both weeks** (new `planDaysToGrocery` with all 14 keys), **Select days to shop** (opens picker). All three share one toast format.
- **Action refactor** (`app/(app)/plan/actions.ts`): core of `planWeekToGrocery` extracted into internal `shopDays(targets: {weekStart, dayIndex}[], emptyError)` — wipes/recomputes holds **only for targeted days** (per-week `.in("day_index", …)` deletes so a multi-week selection never stomps untargeted days; untargeted holds stay reserved). `planWeekToGrocery` = wrapper over days 0–6. New exported `planDaysToGrocery(days)` (zod `array(dayKeySchema).min(1).max(14)`, deduped) — single code path for all three buttons. Same pantry-first math: canonical-root pools, oz conversions, made-day skip, oldest-first reserve, `addManyGroceryItems` dedupe.
- **Day picker** (new `components/plan/shop-days-dialog.tsx`): 14 rows in Week 1/2 groups (date + meal title, Made ✓ suffix), checkboxes, **Select all / Clear**, "N days selected", disabled "Shop selected days" at 0. Unplanned + made days shown but disabled. `max-w-md max-h-[85vh]`.
- **Ingredient summaries**: new pure `lib/meal-summary.ts` `buildWeekSummary` — per-week line counts (Have X/Y, "N to buy") using the shop action's canonical/oz pooling (raw pantry sufficiency, holds ignored — Quick Bites semantics). `plan/page.tsx` now fetches both weeks (`weekStart` + `+7`), plus `recipe_ingredients` (on_shopping_list, un-made recipes only) + inventory + items for summaries. Tile "View list" → new `components/plan/week-ingredients-dialog.tsx` (line rows with ✓ pantry / needed chips).

**Gotchas**
- Summary counts **ingredient lines** (incl. cross-recipe duplicates), aggregating coverage only per `(root, unit)` pool — "1 lb" + "500 g" chicken count as 2 lines.
- Summary ignores stock holds (Quick Bites parity); after shopping, a tile may still say "have" for stock reserved by the *other* week.
- Grocery dedupe still only skips *unchecked* existing lines (pre-existing).
- `?week=` window is now weekStart+next week; prev/next nav still shifts 7 days; mini-calendar/Home untouched.
- Per request: no tests/lint/tsc/build run this session — re-verify when the dev server is stopped (`npx tsc --noEmit`, `npm run lint`, `npm run build`).

**Verify**
- Manual code review only (per request). Visual pass pending: 14-day grid on mobile (1 col) / desktop (2 col), all three shop paths (week / both / subset), View list counts.

**Open — Next Session**
- Run `npm run build` + `npx tsc --noEmit` when dev is stopped.
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 23) — Dark mode: Light/Dark/System

**Shipped**
- **Infrastructure**: new `components/theme-provider.tsx` (next-themes `0.4.6`, already in package.json but never mounted) — `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`. Mounted in `app/layout.tsx` around children + Toaster (sonner's `useTheme()` finally gets a provider → toasts follow theme). `suppressHydrationWarning` added to `<html>`. `viewport.themeColor` → media array (light `#ffffff`, dark `#171A17`). Persists per-device in localStorage (`theme` key); no DB column (theme is device-level).
- **Dark palette** (`globals.css` `.dark` block rewritten): layered charcoal — page `#171A17`, cards/muted `#222722`, popovers/secondary `#2B312B`, sidebar `#141714`, text `#F2F4EF`, muted-foreground `#A8B0A5`, borders/inputs `#394139`, accent `#263027`/`#CBE5D4`, primary = brighter parsley green `oklch(0.75 0.15 155)` with near-black-green on-primary. Matches existing class-based `@custom-variant dark (&:is(.dark *))`.
- **Settings → Appearance** section (after Preferences in `settings-view.tsx`): 3-way segmented control Light/Dark/System (Sun/Moon/Monitor, grocery Aisles|Categories visual language) via new `components/theme-switch.tsx` `ThemePicker`.
- **Nav quick toggle** (`ThemeToggle` in same file): icon button in mobile header (before Search) + desktop header (before avatar) — cycles Light → Dark → System, icon shows current mode (Sun/Moon/Monitor), aria-label announces current+next.
- **Dark: pairs** (following the `expiry-chip.tsx` `*-100 → dark:*-950` pattern): `lib/tints.ts` (all 8 category/aisle tint sets + icons), `lib/tiles.ts` (8 gradients → `dark:from-*-950/60 dark:to-*-950/40`), `lib/meal-kind.ts` (3 kind tints), `smart-actions.tsx` (6 cards), `home-view.tsx` hero gradient, `stock-row.tsx` (2 badges), `shopping-widget.tsx` (sale icon), `grocery-view.tsx` + `item-dialog.tsx` (sale-only chips), `inventory-view.tsx` (violet/emerald chips, orange/amber alerts), `recipe-editor.tsx` (have/✓ emerald).
- **Dividers**: 3× `divide-black/5` → `divide-border` (categories, grocery, shopping-widget).

**Gotchas**
- Scanner overlays (`bg-black`, white rings), dialog scrims, `text-white` on solid `-600` dots intentionally untouched — correct in both themes.
- Manifest `background_color: #ffffff` unchanged (splash-only, cosmetic).
- Nav toggle forces light/dark (leaves System); Settings picker is the place to return to System.
- Body `font-weight: 600` (part 21 gotcha) applies in dark too — unchanged.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = 16 pre-existing problems, none in touched files. `npm run build` skipped (dev server live on :3000 — rerun when stopped).
- Manual: Settings → Appearance cycles all three; nav toggle cycles; hard-refresh PWA picks up dark; walk Home/Pantry/Grocery/Recipes/Plan + dialogs under dark; toasts follow theme; System tracks OS.

**Open — Next Session**
- Run `npm run build` when dev is stopped.
- Visual pass on dark: primary-green contrast on cards, tile gradients, tinted headers.
- Apply pending canonical migrations if still not applied; `/inventory/normalize` backfill.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 22) — Grocery qty/unit divider "·"

**Shipped**
- Home shopping widget (`components/home/shopping-widget.tsx`) + grocery page item rows (`components/grocery/grocery-view.tsx`): quantity and unit now render as `2 · lb` (was `2 lb` — template string gained ` · `). No unit → bare quantity, no dangling bullet. Matches the grocery add-search dropdown's existing ` · {unit}` convention (`grocery-view.tsx:637-638`).

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = 16 pre-existing problems, none in touched files.

**Open — Next Session**
- Apply pending canonical migrations if still not applied (`20261012120000_canonical_ingredients.sql` → `20261012130000_canonical_reviewed.sql`).
- Post-deploy: `/inventory/normalize` → Run backfill → fix "Beef broth" / "Cream Cheese" rows.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 21) — Search results: drop emoji tiles, canonical info icon

**Shipped**
- New `components/canonical-info.tsx` — view-only client component `CanonicalInfo({ name })`: `Info` trigger (same `h-3.5 w-3.5` muted styling as the inventory card) + popover with plain-text "Matches recipes as" label + name. No edit — the inventory card keeps its own view+pencil popover.
- `app/(app)/search/page.tsx` — all four result sections are now text-only rows (the "pictures" were the `size-10` emoji/gradient tiles from `lib/tiles`; the app has no real images):
  - **In your pantry** + **Items (not in pantry)**: tiles removed, `as {canonicalName}` text line replaced by `<CanonicalInfo>` after the name. Whole-card `<Link>` couldn't hold a popover trigger (nested-interactive), so cards use the stretched-link pattern: `li` is the card (`relative rounded-xl border bg-card p-3`), name `Link` gets `after:absolute after:inset-0 after:content-['']`, icon sits in a `relative z-10` span above the overlay. Whole card stays clickable.
  - **Recipes**: tile removed; card stays a plain whole-card `Link` (no canonical concept).
  - **On your shopping list**: card's `ShoppingCart` icon removed (section-header cart icon stays); plain whole-card `Link`.
- Dropped the now-unused `foodEmoji`/`tileGradient` import; `cn` kept (checked line-through), `ShoppingCart` kept (section header).
- **Pantry card meta line** (`In your pantry`): quantity now `font-bold` and separated from the unit by a `gap-x-1.5` baseline-aligned flex row (was a single space in regular-weight text). **Gotcha:** `globals.css` sets `body { font-weight: 600 }` app-wide, so the meta line already renders at 600 — `font-medium` (500) read as thinner and `font-semibold` (600) was a literal no-op; only `font-bold` (700) makes the quantity stand out.

**Gotchas**
- Grocery cards get no info icon — the grocery query selects no `item_id`/canonical data (deferred; would need a join).
- Stretched-link cards (`after:inset-0` overlay) only used on the two item sections where the icon must sit inline; recipe/grocery sections keep the simple Link-card.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = 16 pre-existing problems, none in touched files; `npm run build` passes.

**Open — Next Session**
- Apply pending canonical migrations if still not applied (`20261012120000_canonical_ingredients.sql` → `20261012130000_canonical_reviewed.sql`).
- Post-deploy: `/inventory/normalize` → Run backfill → fix "Beef broth" / "Cream Cheese" rows.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 20) — Inventory card icons: info beside name, view/edit split

**Shipped** (`components/inventory/inventory-view.tsx`, `InventoryItemCard`)
- **Info icon moved next to the item name**: header row restructured — name `<Link>` + Info popover now share a `flex min-w-0 flex-1` group on the left (Link dropped `flex-1`, kept `min-w-0` so the name still truncates); low icon + qty cluster stay on the right. Popover trigger remains a sibling of the Link, never nested inside it.
- **Info popover is view + explicit edit**: replaced the readOnly `Input` (looked editable) with plain text — "Matches recipes as" label (`text-xs text-muted-foreground`) + name (`text-sm font-medium`) — and a ghost pencil `Button` (`icon-sm`, aria "Edit match for X") that swaps in the editor. Popover is now controlled (`open`/`onOpenChange`); closing resets edit mode + draft.
- **Card-level canonical edit**: editor = `Input` (autofocus, prefilled with the current canonical name, per-card datalist id `canonical-options-${item.id}`) + Save/Cancel → `setItemCanonical(item.id, draft.trim() || null)` (busy-guarded; empty = clear). Success toast "Matches recipes as X" / "Match cleared" → close popover → `router.refresh()` (server refreshes the `canonicalNames` map). Candidates via `listCanonicalCandidates()` loaded once per card, lazily on first pencil click (recipe names mapped to `{id: recipe:<name>, categoryId: null, canonicalItemId: null}` like `normalize-review.tsx`).
- **Running-low popover is view-only**: readOnly `Input` replaced with plain text "Running low" + muted hint "Toggle from the item menu or detail page." No buttons.

**Gotchas**
- No Undo on card-level canonical edits (detail page keeps Clear match + Undo); clearing from the card unmounts the Info icon on refresh since `canonicalName` becomes null.
- Unmapped items still show no Info icon (unchanged) — setting a first match stays a detail-page/normalize-review job.
- Lint baseline has grown since the "4 pre-existing problems" note: part 19's `quick-bites-widget.tsx` (conditional `useMemo`s ×4, missing/unnecessary deps) + `home/page.tsx` (`any` ×3, unused `RecipeRow`) + `home-view.tsx` unused import — 16 problems total, none in `inventory-view.tsx`.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = 16 pre-existing problems, none in the touched file; `npm run build` passes.

**Open — Next Session**
- Apply pending canonical migrations if still not applied (`20261012120000_canonical_ingredients.sql` → `20261012130000_canonical_reviewed.sql`).
- Post-deploy: `/inventory/normalize` → Run backfill → fix "Beef broth" / "Cream Cheese" rows.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 19) — Quick Bites widget, batch row redesign, inventory view icons

**Shipped**

- **Quick Bites widget** (`components/home/quick-bites-widget.tsx`): New home dashboard widget filtering recipes tagged "quick bites" (case-insensitive), checks ingredient availability via `rootOf`/`toOunces`/`parseQuantityText` (same pattern as recipes page), renders 2-col cards with time pills. Added to `home-view.tsx` grid (order: Snacks → Quick Bites → Pantry Insights). `app/(app)/home/page.tsx` now fetches `recipe_ingredients` and flattens for widget.
- **Batch row redesign** in `components/inventory/detail-form.tsx` (lines ~668-716): Collapsed to single line `[PANTRY] [EXP 12D AGO] [1] - [1LB] [Edit]`. Shortened "Expired"→"Exp" via new `short` prop on `formatExpiry` (`lib/expiry.ts`) and `ExpiryChip` (`components/expiry-chip.tsx`) — only used in batch rows. Removed redundant freezer quality-date plain-text span + unused `formatFreezerQuality` import.
- **Inventory view icons** in `components/inventory/inventory-view.tsx`:
  - Note icon (`Info` from lucide) after item name — click opens Popover with read-only Input showing `canonicalName` ("Matches recipes as X")
  - Running low icon (`TriangleAlert`) — click opens Popover with read-only "Running low" text
  - Both use `render` prop pattern (matching existing `DropdownMenuTrigger`) since `@base-ui/react` primitives don't support `asChild`
  - Removed redundant "as {canonicalName}" line below chips
  - Icons styled `h-3.5 w-3.5 shrink-0` with `gap-1.5` spacing, matching existing visual language

**Gotchas**
- `@base-ui/react` PopoverTrigger/TooltipTrigger don't support `asChild` — must use `render={<Component />}` instead
- `short` prop on ExpiryChip only used in batch rows (detail-form); main expiry chips elsewhere unchanged
- Quick Bites widget doesn't auto-deduct inventory; SnackWidget unchanged
- `recipe_ingredients` added to home page select; flattened `recipeIngredients` passed to widget

**Verify**
- `npx tsc --noEmit` clean
- `npm run build` passes

**Open — Next Session**
- Apply any pending migrations if needed
- [Any follow-ups from user feedback on icons/widget]

## 2026-10-10 (part 18) — Canonical: rename promotes instead of erroring, own-name clear, longer-candidate skip, Clear match + Undo

**Shipped** (driven by user hitting the part-17 guard: *'An item named "Beef broth" already matches as this ingredient'*)
- Root causes found in code: ① `Beef broth → Beef` came from a review-row misclick (leftover `broth` rates weak → suggestion buttons had no undo); ② `Cream Cheese → Cream Cheese 2 Pack` was **backfill auto-map** — `MEASURE_RE` strips "2 pack", so both names clean to `cream cheese` → rating `exact` → `high` → applied; nothing prevented a longer-named variant from capturing a shorter product. Both errors fired because the viewed item *is* named the desired target and sits **inside** the tree being renamed.
- `renameCanonicalRoot` (inventory/actions.ts): the `targetId === root.id` error guard is gone. In-tree conflict now **promotes**: `existing.canonical := null` (promote first, so the repoint below can't self-reference), then `canonical = root.id → existing.id` (everyone follows the new generic), return `{id: existing, name, merged: true}`. Nothing deleted; old root lingers unmapped (same as the existing unrelated-name merge). Unrelated-name merge path unchanged.
- `detail-form.tsx` `commitRename`: result equal to `item.id` → local `canonical = null` (own identity, suffix "(its own name)"); toast branches: cleared → "Match cleared", target id changed → "Matches recipes as X", same id → "Renamed to X".
- `setItemCanonical`: **own-name pre-check** — `select id … .eq(id, itemId).ilike(name, typed)` before `resolveCanonicalRoot`; found → clear. Fixes "typing its own name re-maps because resolve chain-follows to the differently-named root" (its own name + erase-input both clear now).
- `lib/canonical.ts` `matchCanonical`: skips any candidate whose **raw word count** exceeds the product's (`rawWordCount` helper) — never matched, never suggested. Longer product → shorter generic still works (`Cream Cheese 2 Pack` → `Cream Cheese`), which is the correct direction and what backfill now does.
- `detail-form.tsx` match row: new **"Clear match"** ghost button next to Rename (mapped only) → `setItemCanonical(id, null)`, toast **"Match cleared" + Undo** (8s → restores previous generic by name). `commitCanonical` (mapping change) gained the same Undo; all writes funnel through new `writeCanonical(name|null)` (busy-guarded, adopts result into local state) + `undoCanonicalChange(previous|null)`. Rename toast stays without Undo (rename-back can collide with the old row; Clear covers it).
- Review page unchanged (user chose detail-page undo over a review toast).

**Gotchas**
- Promote path only nulls `existing`'s direct parent and moves direct `root.id` pointers — chains are never created by app writes (invariant), legacy chains still resolve on read.
- After promoting, the old root ("Beef"/"Cream Cheese 2 Pack") remains as an independent item; with the raw-word skip it will not re-capture the shorter product, and once the promoted item has children it's skipped by backfill entirely.
- `merged` is still returned by `renameCanonicalRoot` but the UI now derives messages from target-id changes instead.
- A long-running `next dev` (started before the changes, with `next build` writing the same `.next`) kept serving stale UI until restarted — if new component code doesn't appear, restart the dev server and hard-refresh.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = only the 4 pre-existing problems; `npm run build` passes.
- Manual: ① detail on "Beef broth" (mapped to Beef) → Rename → "Beef broth" → no error, row ends "(its own name)", any other products that matched `Beef` now match as `Beef broth`; ② "Cream Cheese" → Clear match → "(its own name)" + Undo restores; ③ type the item's own name into the match editor → clears; erase + Save → clears; ④ Run backfill → `Cream Cheese` not re-mapped to the 2-pack; 2-pack (if in scope) maps *down* to `Cream Cheese`; ⑤ raw-longer candidates never appear in suggestions/datalist pool matches; ⑥ mapping change toast → Undo restores previous.

**Open — next session**
- Parts 16–18 shipped as **`baca76c`** (pushed; Vercel auto-deploys). Part 18 itself is code-only — no new migration.
- **Apply both canonical migrations manually before the deploy serves traffic**: `20261012120000_canonical_ingredients.sql` (if not yet) then `20261012130000_canonical_reviewed.sql` — the code selects/inserts those columns and breaks without them.
- Post-deploy checklist: `/inventory/normalize` → Run backfill → fix the "Beef broth" / "Cream Cheese" rows via **Clear match** or **Rename** → scan inventory `as …` subtitles for other backfill-era wrong pairs.
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 17) — Canonical: keep-as-is, generic rename, card visibility



**Shipped** (follow-up to part 16, driven by user Q&A: "can I leave rows alone? does capitalization matter?")
- Migration `supabase/migrations/20261012130000_canonical_reviewed.sql` — **run manually alongside the part 16 migration if not yet applied**: `items.canonical_reviewed boolean not null default false` (non-destructive). Means "user saw this in the review queue and chose its own identity".
- **Keep as its own name** (closes the gap where an unmapped barcode item like "Chicken Noodle Soup" could never leave the review list — typing its own name counts as *clearing* a mapping and the row came right back):
  - `keepCanonicalAsIs(itemId, keep: boolean)` in `inventory/actions.ts` — flips only the flag (bool so undo = `false`), returns "Item not found" on miss, revalidates /inventory + /inventory/normalize.
  - `planCanonical` skips `canonicalReviewed` items right after mapped/target checks → counted `alreadyGeneric`, never listed, never auto-mapped by a future backfill run (select gains `canonical_reviewed`, `ItemSeed.canonicalReviewed`).
  - `normalize-review.tsx`: per-row quiet **"Keep as its own name"** button → row leaves locally (counts shift via shared `shiftCounts`), toast with **Undo** (flag off + row re-appended, dedup-guarded); footer copy updated.
  - Detail suffix: `(its own name)` → `(kept as its own name)` when the flag is set (`detail-form.tsx`, reads `item.canonical_reviewed`).
- **Rename the generic itself** (`renameCanonicalRoot(canonicalId, newName)` in `inventory/actions.ts`, + `createRootLookup` import): follows chain to the true root; **exact-string** no-op check (so case-only fixes "chicken noodle soup" → "Chicken Noodle Soup" work — unique index is on `lower(name)`, same lower = no conflict); `update name` → on `23505`/duplicate-key **merge instead**: find existing by lower-equality in JS, resolve it to its root, repoint `canonical_item_id = root.id` holders to that root, old row goes empty; guard `targetId === root.id` (name held by an item already inside this tree → clear error, no destructive delete); returns `{id, name, merged}`, revalidates /inventory + /inventory/normalize. UI: pencil **Rename** button on the detail "Matches recipes as" row (only when mapped) → inline input prefilled with the target's name → local state adopts returned `{id,name}` (id changes on merge) + `item.canonical_item_id` updated; toast "Renamed to …" / "Merged into …".
- **Generic visible on cards**: `buildCanonicalNameMap(rows)` in `lib/canonical.ts` (wraps `createRootLookup`) → `Record<itemId, rootName>` with entries only for mapped non-root items. Inventory page (`items select id,name,canonical_item_id` added to its Promise.all) and search page (5th query, full map — root may not match the needle) pass it down. `InventoryView` new `canonicalNames` prop → `InventoryItemCard` renders `as Ground Beef` (`text-xs text-muted-foreground`) between the name row and chips; search pantry cards + "Items (not in pantry)" cards render the same line after qty/barcode line. Unmapped cards and roots show nothing.
- Detail row also gained the Rename control next to the identity-edit name button (two separate concerns: *which* generic = click the name; *what it's called* = Rename).

**Gotchas**
- Capitalization never affects matching or dedupe — matcher lowercases both sides, lookups use `toLowerCase()`/`ilike`, uniqueness is `unique (household_id, lower(name))` → **first spelling stored wins visually**; two case-variants of the same name can never coexist (later scan reuses the existing row, keeping its stored spelling).
- Reviewed flag is left untouched by `setItemCanonical`: mapping a reviewed item is fine (suffix hidden while mapped); clearing its mapping later keeps it out of the queue (clearing = "settled on its own name").
- Merge path repoints only **direct** `canonical_item_id = root.id` pointers (app invariant stores roots; legacy chains resolve on read).
- Empty old root rows linger after a merge — harmless catalog entries; same as the "Other…" re-map behavior from part 16.
- Review rows re-append at list end after Undo (plan order otherwise name-sorted) — cosmetic only.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = only the 4 pre-existing problems; `npm run build` passes.
- Manual: ① review row → Keep → gone after reload, counted under Already generic, survives backfill re-run; Undo restores row + counts; ② detail shows "(kept as its own name)" for that item; ③ rename case-only on a stockless canonical → persists, still matches; ④ rename to an existing name → merges (siblings follow, toast "Merged into …", no chains); ⑤ rename to a name held by an item inside the same tree → clear error; ⑥ mapped inventory card shows `as Ground Beef`, unmapped/root cards show nothing; search shows the same.

**Open — next session**
- **Apply both migrations** (`20261012120000_canonical_ingredients.sql` if not yet, + `20261012130000_canonical_reviewed.sql`) before deploying this code.
- Nothing committed yet this session (sessions.md is kept local per its header).
- Android PWA scan debug overlay readings (part 9 still open).

## 2026-10-10 (part 16) — Canonical ingredient normalization

**Shipped**
- Migration `supabase/migrations/20261012120000_canonical_ingredients.sql` — **must be run manually BEFORE deploying this code**: `items.canonical_item_id uuid references items(id) on delete set null`, `items.brand text`, index `items_canonical_idx`. Zero data migration — matching key = `coalesce(canonical_item_id, id)`, so unmapped items behave exactly as before (idempotent by construction).
- Identity model (decided with user): the generic catalog item **is** the canonical record (self-FK on `items`, no separate table, no duplicated name to drift). App always stores the **root** (never chains): every write follows chains to the root, and changing a canonical repoints existing children to the new root (`setItemCanonical`, backfill). Deleting a canonical reverts products to self via `set null`.
- `lib/canonical.ts` (new, pure): `brandTokenList` (splits "Great Value, Kraft"), `cleanTokens` (lowercase → strip parens/hyphens → pack/measure regex `12 oz`/`2 ct`/`x4` → punct → curated STOPWORDS marketing set `100/organic/grass/fed/pasture/raised/free/range/non/gmo/premium/reserve/family/size/value/bulk/artisan/everyday` → brand tokens), `matchCanonical(name, candidates, {brandTokens, categoryId})` → `high | suggested | ambiguous | none` + best-first candidates. Auto (`high`) only on exact-equality-after-cleanup or strict token containment where **every** leftover ∈ stopwords/brand, unique candidate, categories compatible, target is a root (`canonicalSafe`). DISTINCTIVE set (breast/thigh/salted/unsalted/sweetened/vanilla/dairy/oat/soy/ground/smoked…) in leftover always demotes to review; `salted/unsalted` strippable only when ≤1 token remains ("salted butter"→"butter"); products never match a longer candidate. Candidates skip same-name (self). `createRootLookup` (cycle-safe memoized).
- `lib/canonical-db.ts` (new, server-only): `resolveCanonicalRoot` — find-or-create generic item by name (wildcards stripped, chain-following, unique-race re-lookup), returns `{id, name, created}`.
- Scan/add (`addToInventory` + `add-form.tsx`): schema gains `canonicalName` + `brand` (both slice-capped at 160). Form loads candidate pool once (`listCanonicalCandidates` = items + recipe-ingredient names not colliding), computes `matchCanonical` live (brand tokens from OFF), shows **"Matches recipes as"** input with datalist: `high`/`suggested` prefill (auto until user edits — `canonicalTouchedRef` resets on name change), `ambiguous` no prefill + lists candidates in hint, `none` optional. Server resolve-or-creates root; stored **only when currently null** (never overwrites a confirmed mapping); brand stored on insert/first patch only. Repeat scans reuse the saved mapping (no recompute).
- Detail (`detail-form.tsx` + `[id]/page.tsx`): page fetches `canonicalItem {id,name}`; header row **"Matches recipes as: X"** (own name + "(its own name)" when unmapped), click → inline input + datalist (lazy `listCanonicalCandidates`) + Save/Cancel → `setItemCanonical(itemId, name|null)` (self-name/empty = clear; repoints children; toast). Brand shown next to barcode in the Quantity subtitle.
- Matching surfaces → root keys (qty logic `toOunces`/`stockPoolKey` untouched — only keys change): `recipes/page.tsx` + `recipes/[id]/page.tsx` (stock, `nameToItemId` values, `itemIdsByRecipe`, ingredient `item_id→rootOf`); `recipe-editor.tsx` new `itemRoots` prop + `matchingKey(raw, name)` used by coverage, per-row have/✓ and `handleAddMissing` — **also fixes the pre-existing bug where null-`item_id` ingredients were silently skipped** by "Add only the missing ones"; `recipes/actions.ts` `linkIngredientItems` now stores roots (select + `createRootLookup`), `addRecipeToGrocery` resolves root from `item_id` or cleaned name → grocery dedupe merges product+generic lines.
- `plan/actions.ts` `planWeekToGrocery`: stock + held pools keyed `stockPoolKey(root, u)`; ingredient resolves `item_id→root` or name→root (unresolved → grocery line with null item); holds stored under root. `markMealMade`: FEFO consumption expands root hold → `.in("item_id", groupIds)` across every item in the canonical group (legacy product-keyed holds resolve the same way); hold release stays row-deletes.
- Grocery: page catalog select adds `canonical_item_id`; `grocery-view.tsx` `rootOf` memo (inventory items + catalog), stockByItem + onListSet root-keyed, search dropdown "×N in pantry"/"on list" + `quickAdd` push root; `add-sheet.tsx` pantry pick links `canonical ?? id`. Aisle memory (`item_store_aisles`) keys grocery-row ids on both sides — self-consistent per generation, no change.
- Home `smart-actions.tsx` low card: "already on list" now compares roots both sides (was raw id vs grocery root → would re-suggest listed items).
- Backfill + review: `app/(app)/inventory/normalize/actions.ts` shared `planCanonical(supabase, householdId, userId, apply)` — scope = items referenced by inventory; skips settled (already mapped / canonical target); per item runs `matchCanonical` against live pool (canonicalSafe recomputed via `canonicalNow` map); `high` → apply writes CAS `.is("canonical_item_id", null)` + child repoint (chains impossible), virtual recipe-name targets create the generic row; dry run counts `readyToMatch`. Buckets: `inScope/autoMatched/readyToMatch/alreadyGeneric/needsReview/createdRoots`. Review rows = `suggested`/`ambiguous`/`none`-with-barcode. `getCanonicalReview` (read-only page load) + `runCanonicalBackfill` (idempotent, revalidates /inventory /recipes /grocery /plan).
- `/inventory/normalize` page + `components/inventory/normalize-review.tsx`: stat cards (Ready to auto-match / Already generic / Needs review / In your pantry), **Run backfill (N)** button → toast summary, per-row suggestion buttons (✓ accept → `setItemCanonical`) + "Other…" datalist free-text (creates or picks), empty state, back link. Settings → new "Ingredient matching" section links it.

**Gotchas**
- Migration must land before deploy (columns missing otherwise).
- Backfill is user-triggered from `/inventory/normalize` ("Run backfill") — not automatic, not SQL (spec decision: shared TS matcher, explicit press, re-run = no-op).
- No OFF enrichment during backfill (spec decision) — unknown-brand products land in review; `brand` fills in on future scans; matcher without brand tokens only auto-matches cleanup-exact/stoplist leftovers.
- Products with barcodes can be canonical targets only as roots; mapping is name-containment-based so brand-included candidates never steal matches. `ambiguous` never auto-applies.
- Order dependence in backfill: pool canonicalSafe is recomputed per item, so a generic item that itself maps first is excluded as a target for later items (safe, may push a would-be auto into review — re-run after resolving).
- Grocery/planner rows created by legacy code may hold raw product ids until touched; reads tolerate mixed generations (`rootOf` falls back to id).
- `item_store_aisles` memory: old rows keyed raw ids, new rows root ids — per-row self-consistent, may forget a remembered aisle once per item generation.
- `recipe_ingredients.item_id` now points at roots for newly saved recipes; existing product-id rows are resolved at read time (no data migration needed).
- Stoplist/DISTINCTIVE live in `lib/canonical.ts` — tuning happens there; invariant: no distinctive token may ever enter STOPWORDS.

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = only the 4 pre-existing problems; `npm run build` passes (`/inventory/normalize` routed).
- Manual checklist (spec §8 mapped): ① scan "100% Grass Fed Ground Beef" with generic "Ground Beef" present → Matches-as prefilled, saves mapping, name/barcode kept; detail shows "Matches recipes as: Ground Beef"; ② ambiguous product (two candidates) → no prefill, hint lists candidates, stays unmapped until confirmed; unknown-brand yogurt → suggestion only, not auto; ③ recipe availability + ✓/missing counts + "Add only the missing ones" treat two products under one canonical as one pool; quantity partial shortfall unchanged (oz math); ④ scan same barcode again → mapping reused, no recompute; ⑤ `/inventory/normalize` → Run backfill → summary counts, second run = 0 auto-matched; re-run after manual confirm doesn't overwrite; ⑥ accept suggestion on review row updates detail + recipes; ⑦ plan "Shop this week" pools by canonical, `markMealMade` FEFO-decrements across the group, holds release as before; ⑧ grocery "×N in pantry" aggregates group; recipe push + pantry pick dedupe to one line; ⑨ delete generic item (if reachable) → products revert to own identity; ⑩ already-generic items (no barcode, no candidates) count as already generic, not review.

**Open — next session**
- **Apply migration `20261012120000_canonical_ingredients.sql`** before deploying, then open `/inventory/normalize` → Run backfill (counts land in the toast + stat cards).
- Android PWA scan debug overlay readings (part 9 still open).
- Tests skipped per user decision — spec §8 covered by the manual checklist above instead.
- Optional: OFF brand enrichment pass for barcode items (deferred by decision); add-form min qty → 1.

## 2026-10-10 (part 15) — Per-batch expiration tracking (one card per item)

**Shipped**
- Migration `supabase/migrations/20261011120000_batch_tracking.sql` — **must be run manually BEFORE deploying this code** (SQL Editor / `supabase db push`): drops `inventory_household_item_location_key`, creates unique index `inventory_batch_key (household_id, item_id, location, coalesce(expiration_date, '0001-01-01'), coalesce(frozen_at, '0001-01-01'), coalesce(freezer_duration_months, -1))`. Zero data migration — existing rows become each item's initial batch. Batch identity = item + location + expiration date + freezing history; identical batches always merge.
- `lib/types.ts`: `InventoryRow.created_at` (FEFO tiebreak).
- `lib/batches.ts` (new): `compareFefo`/`fefoSort` (effective date asc → undated last → created_at), `scopedBatches`, `earliestEffective`, `distinctEffectiveDates`/`multiDate` (effective dates only, undated excluded), `isItemLow` (total ≤ threshold **OR** any `is_low` flag), `groupByItem` → `ItemGroup { item, batches(FEFO), totalQuantity, locationTotals, locations, low }`, `anyBatchUrgent`, `pickFefoBatch`, `BatchSnapshot`/`toBatchSnapshot` (undo payloads).
- `actions.ts`: `addToInventory` matches a batch only on `expiration_date` equal **and** `frozen_at === null && freezer_duration_months === null` (add sends no freeze fields) else inserts a new row; insert `23505` → re-select + merge (same pattern as name race). `updateInventory` gained `resultingFreezeColumns(current, input, targetLocation)` (thaw nulls on leaving freezer; recomputed from input when `frozenAt`/months touched, never chained); move branch loads **all** target-location rows and matches the resulting key, `23505` → merge fallback; non-move date/months/`23505` → merge into sibling (early-return sibling row); final reload fallback got `.limit(1)` before `maybeSingle`. `consumeInventory` result gains `inventoryId`. New `consumeFromItem({itemId, amount, addToGrocery, location?})` — FEFO decrement/delete loop over scoped batches, returns `affected[] + snapshots + remaining + item-level low`, handles consume/auto-restock grocery adds. New `restoreBatches({snapshots})` — undo: insert by original id (else top up surviving row; `23505` → merge quantity).
- `plan/actions.ts` FEFO hold release: batch hitting 0 is **deleted** (was left as a 0-qty ghost).
- `consume-dialog.tsx`: item-level — props `{item, totalQuantity, scope: Location|"all", mode}`; calls `consumeFromItem`, undo via `restoreBatches`, `onConsumed(remaining, data)` carries `affected` for the detail mirror.
- `batch-dialog.tsx` (new): add/edit one batch (qty stepper, date + `+7d`, 3 location buttons, remove-with-undo). Selecting Freezer (or "Edit freezer details" on a frozen batch) hands off to the existing `FreezeDialog`; add-with-freezer inserts the row first (untracked-freezer state) then opens FreezeDialog — cancelling leaves it untracked by design. Merges surface as "Merged into an existing X batch".
- `detail-form.tsx`: now `{item, entries, subcategories}` (item-level). Header = location badges + earliest ExpiryChip + "Multiple dates" chip + low; total section (barcode, batch count, FEFO −/+ with undo); **Batches section always visible** (list w/ LocationBadge, qty, chip, freezer quality line, Edit → BatchDialog, "+ Add batch") — single batch stays compact; location/expiry/freezer editing moved out of the main form entirely; details/subcat/threshold/auto-restock patch via the first batch as anchor; item-level low toggle loops all batches; header trash + "Use the last" remove/restore **all** batches (undo = `restoreBatches`). Local entries mirror updated from action results (no prop-sync effect — lint).
- `[id]/page.tsx`: resolves **item id first** (fetches all batches), falls back to inventory-row id → `redirect(/inventory/{item_id})` — also fixes the latent barcode deep-link bug (`inventory-view` pushes `/inventory/{item.id}`). 0 batches → redirect `/inventory`.
- `inventory-view.tsx`: `groupByItem` — one card per item; header/tab counts = items; qty = grand total (All) / location subtotal (tab); chips + "Multiple dates" scoped to tab; card href → item id; −1/+1 scoped FEFO (`consumeFromItem` / +1 to soonest-expiring dated batch in scope); menu: consume dialogs (scope=tab), grocery (any batch), item-level low toggle (all batches), Remove = all batches w/ undo; filters (query/sub/use-soon/low) applied at group level, sorted by scoped earliest effective.
- Grouped surfaces: `smart-actions` (🥀/🥑/❄️ pick one representative batch per item — refrigerated ref batch for 🥀/🥑, earliest-quality frozen batch for ❄️, never labels freezer "expired"; low card uses `group.low` + total), `pantry-insights` (one bucket per item, priority expiring > low > all-frozen > fresh), `stock-row` (props now `{group}`, href → item id, locations badges), `pantry-preview` (groups; location filter + sort scoped), `snack-widget` (groups), `search/page.tsx` (one pantry card per item w/ total + locations — fixes duplicate cards per batch), `grocery/add-sheet.tsx` picker dedupes by item (`groupByItem`).

**Gotchas**
- Two migrations pending — **batch migration must land before this code deploys** (with the old per-location unique constraint, adding a second batch would error).
- Same-key batches always merge on add (no way to keep two identical-date batches); to "split", edit one row's date first. No batch history/archive — removes are gone after the 8s undo toast.
- "Multiple dates" = distinct **effective** dates (frozen = quality date; undated batches don't count).
- `is_low` is still stored per row but every UI toggle flips all batches together; item low = threshold breached **or** any flag.
- Detail/local mirrors: batch-dialog/FreezeDialog upsert the row returned by the action (`replacedId` handles merges changing the id); after a merge the old row id disappears from local state.
- Item-level patches (name/unit/threshold/auto-restock/subcat) anchor on the first batch row; they never touch batch fields.
- `restoreBatches` caps 60 snapshots/call — plenty (items hold a handful of batches).
- Plan hold release now deletes empty batches (FEFO order still by `expiration_date` only — frozen quality dates not considered there; pre-existing).

**Verify**
- `npx tsc --noEmit` clean; `npm run lint` = only the 4 pre-existing problems (settings-view setState-in-effect, smart-actions "Don't add" + exhaustive-deps, scanner `setDebugOn`); `npm run build` passes.
- Manual checklist: ① list shows one card per item, totals across locations, location badges, "Multiple dates" chip, tab counts = items; ② location tab scopes qty/chips and −1/+1; ③ −1 undo restores a deleted batch (same id); at qty 1 → confirm; "Used the last one" via dialog; ④ detail opens by item id, old row-id links redirect; batches add/edit/move/merge/remove w/ undo; ⑤ add batch → Freezer → FreezeDialog; cancel leaves untracked freezer; thaw by moving out (quality fields cleared); ⑥ consume dialog FEFO across batches + grocery checkbox + auto-restock; ⑦ home smart-actions/insights/preview/snacks/search/add-sheet grouped, no duplicate cards; ⑧ plan hold release deletes emptied batches; ⑨ low flag toggles all batches.

**Open — next session**
- **Apply both migrations** (`20261010120000_freezer_tracking.sql`, `20261011120000_batch_tracking.sql`) before deploying.
- Android PWA scan debug overlay readings (part 9 still open).
- Tests skipped per user decision — spec §9 remains a documented gap.
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-10 (part 14) — Freezer-aware expiration tracking

**Shipped**
- Migration `supabase/migrations/20261010120000_freezer_tracking.sql` — **must be run manually** (SQL Editor / `supabase db push`): `inventory.frozen_at`, `inventory.freezer_duration_months`, `inventory.freezer_quality_date`, `items.freezer_food_type`.
- `lib/types.ts`: the four new fields on `InventoryRow`/`ItemRow`.
- `lib/freezer.ts` (new): `FREEZER_FOOD_TYPES` (22 keys, USDA-style ranges using the **longer** end; cream cheese `months: null` + texture warning), `FREEZER_GROUPS`, `guessFreezerFoodType` (conservative ordered regex prefill, unmatched → `FREEZER_UNKNOWN_KEY` "Not sure", never invents a duration), `computeFreezerQualityDate` (`date-fns addMonths` from `frozen_at` — month-end clamped, **never chained**), `effectiveExpiryDate`, `expiryChipProps`, `formatFreezerQuality` ("Best quality by Feb 10" / "Quality date passed"), `freezerStatus`.
- `actions.ts` `updateInventory`: `frozenAt` / `freezerDurationMonths` / `freezerFoodType` in `patchSchema`; quality date recomputed whenever `frozenAt` provided; move **into** freezer spreads freeze patch, move **out** clears all three freeze fields (thaw; `expiration_date` untouched = preserved refrigerated date); `freezerFoodType` validated against `FREEZER_FOOD_TYPES` (items patch).
- `components/inventory/freeze-dialog.tsx` (new): date frozen (default today, max today) / purchased-frozen checkbox (hides date → `frozen_at: null`), grouped food-type Select + "Not sure", cream-cheese optional personal-months reminder (labeled *not a validated food-safety date*), live preview line, original refrigerated date shown, **already-past refrigerated date → amber warning + required "I reviewed it" checkbox** before confirm. Confirm always sends `location: "freezer"`.
- `detail-form.tsx`: Freezer location button intercepted → dialog (unless already frozen); frozen rows show read-only freezer block (frozen-on, quality line, original date, "Edit/Record freezer details" button) instead of the editable expiration; header chip via `expiryChipProps`.
- `expiry-chip.tsx`: modes `refrigerated` (unchanged red/orange/amber/green) / `freezer` (sky = fine, orange ≤7d, amber = quality passed — **never red**) / `freezer-untracked` ("Frozen (no date)", sky).
- Surfaces storage-aware: `inventory-view` (use-soon filter + sort via `effectiveExpiryDate`, row chip), `smart-actions` (expired/expiring filtered to non-freezer; new ❄️ card "N frozen items near freezer quality date", sky tint, ≤7d incl. passed, 2-item + `+N more →` expand, `formatFreezerList` uses `passed`/`best today`), `pantry-insights` (frozen rows own ❄️ Frozen counter, out of fresh/low/expiring), `stock-row`/`pantry-preview`/`snack-widget` (chip/sort effective dates).

**Gotchas**
- Unique `(household_id,item_id,location)`: first-time freeze that collides with an existing freezer row **merges** and early-returns — the dialog's freeze data is dropped (target keeps its own freeze data). Rare; documented per plan.
- Merge path also skips the items patch (pre-existing early return), so `freezerFoodType` isn't saved in that case.
- Catalog items can be added straight to Freezer (add-form) → `frozen_at` null = "purchased frozen / untracked" by design.
- Fridge→freezer is the only freeze entry point; server accepts `frozenAt` only with the move or on an already-frozen row.

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` — all pass; only the 4 pre-existing lint problems (settings-view setState-in-effect, smart-actions "Don't add" apostrophe + exhaustive-deps, scanner unused `setDebugOn`).

**Open — next session**
- **Apply the migration** before deploying (Vercel build won't).
- Android PWA scan debug overlay readings (part 9 still open).
- Tests skipped per user decision — spec §9 remains a documented gap.
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-09 (part 13) — Grocery: mobile header toggle moves into button cluster

**Shipped**
- `grocery-view.tsx`: mobile (<md) header now shows `[+Add] [Stores] [Aisles|Categories] [⤢]` — the segmented toggle moved from under the title into the right button cluster, positioned after Stores, before fullscreen. Desktop (md+) unchanged (toggle beside title).
- Extracted shared `modeToggle(extra)` helper (same state/handlers) so the two breakpoint-specific instances (`hidden md:flex` left, `md:hidden` right) aren't duplicated markup.
- Right cluster got `ml-auto flex-wrap justify-end` so it stays right-aligned when it wraps to its own line (typical on ~375px phones — title line + cluster line).

**Gotchas**
- Edit-tool note: insert-before-`return (` must match the component-level return (2-space), not a `.map()` callback return — one misfire landed the helper inside a group map (fixed).

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` — only pre-existing lint issues.

**Open — next session**
- Android PWA scan debug overlay readings (part 9 still open).
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-09 (part 12) — Home Smart Actions: split expired vs expiring soon cards

**Shipped**
- `smart-actions.tsx`: single "expiring" card split into two — 🥀 "N foods have/had expired" (red tint, `Nd ago` labels, oldest first) and 🥑 "N foods expire soon" (amber, `today`/`Nd`, soonest first; 0–5 days only). Expired card renders first.
- Filters: `expired` = `daysUntil < 0`, `expiring` = `0…5` (they were lumped by `days <= 5` before).
- Lists show **2 items max** with a `+N more →` action-slot toggle expanding in place (`Show less` collapses); independent `showAllExpired`/`showAllSoon` state; headline count always shows the total. No links (plain text, per user).
- Shared `formatExpiryList()` helper for suffix formatting.

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` — only pre-existing lint issues.

**Open — next session**
- Android PWA scan debug overlay readings (part 9 still open).
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-09 (part 11) — Home Smart Actions: expiring card lists the foods

**Shipped**
- `smart-actions.tsx`: expiring card action replaced "Plan a meal using them →" (and its `/recipes?items=` link) with a plain-text list sorted soonest-first via `compareByExpiry`: `Milk (today) · Spinach (2d) · Chicken (expired)`. Days from `daysUntil` (0 → "today", <0 → "expired", null → name only). Headline/count line unchanged.

**Gotchas**
- `/recipes?items=` deep-link no longer used from Home; recipes page param handling untouched.
- `recipes` prop/`DayDialog` still used by the dinner card.

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` — only pre-existing lint issues.

**Open — next session**
- Android PWA scan debug overlay readings (part 9 still open).
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-09 (part 10) — Inventory: quantity hitting 0 removes the stock row

**Shipped**
- `consumeInventory` (`actions.ts`): when the resulting quantity would be ≤ 0 the stock row is **deleted** instead of updated to 0; result gains `deleted: boolean`. Catalog item always stays.
- Pantry list minus (`inventory-view.tsx`): at qty 1 opens a **ConfirmDialog** ("Use the last …?") → `consumeInventory` deletes → toast "Used the last X · removed from pantry" with **Undo** (re-creates row via `addToInventory`; old "Add to list" action would have failed on the deleted row id). Qty > 1 still quick-consumes 1 with Undo.
- Detail page minus (`detail-form.tsx`): at qty 1 same confirm → `deleteInventory` + Undo toast → `router.push("/inventory")`. After "Used the last one" dialog reports 0 → navigates back to `/inventory`.
- `consume-dialog.tsx`: "last" copy now "Removes it from your pantry list."; Undo after delete re-creates via `addToInventory` (partial keeps `updateInventory`).
- Legacy 0-qty ghosts hidden (not deleted): `.gt("quantity", 0)` on inventory page + home pantry fetch.
- Removed dead 0-qty UI: line-through name, red "Out" badge, disabled minus/"Used the last one".

**Gotchas**
- Re-adding a removed item matches the catalog item by barcode/name and revives stock — expected.
- Undo after delete re-creates the row (new row id; old detail URL won't resolve).
- `updateInventory` still accepts quantity 0 (no callers pass it anymore); display filter catches strays.
- Recipes/search still treat 0-qty rows as "in pantry" (pre-existing; not filtered).
- Pre-existing lint: settings-view setState-in-effect (2) + smart-actions `Don't` apostrophe (c52557a) — untouched.

**Open — next session**
- Android PWA scan debug overlay readings (part 9 still open).
- Optional: filter 0-qty from recipes/search pantry checks; tighten add-form min qty to 1.

## 2026-10-09 (part 9) — Android PWA barcode scan fix (diagnostics + native hardening + ZXing fallback + lookup toasts)

**Shipped**
- `components/scanner.tsx`: `?debug=scan` (persists via `localStorage pp-scan-debug`; `?debug=scanoff` clears) on-screen overlay (masked codes only) + console: decoder path, getSupportedFormats, detect/ZXing counts+last errors, video dims, emits. Lowercase spec formats for `BarcodeDetector` (`ean_13` etc.) + `getSupportedFormats()` gate requiring `ean_13`/`upc_a`. Native: 5 consecutive `detect()` rejections → auto ZXing; 8s zero-result watchdog → ZXing. ZXing callback now handles `error` (non-retryable sets error state); `playVideoOnLoadAsync` reject(false) and `track.ended` + play timeout produce actionable messages. `forceZxing` restarts effect for seamless fallback.
- Lookup sites now catch `resolveBarcode` throws (network) and toast "Lookup failed — check your connection and try again.": `inventory-view.tsx:handleBarcode`, `add-form.tsx:lookupBarcode`, `shop-session.tsx:handleBarcode` (close-first kept; errors guaranteed to surface).
- No sensitive data logged (codes masked to last 4 chars).

**Gotchas**
- Overlay only appears after `?debug=scan` (or persisted flag) and during a scan session.
- Fallback is sticky for the session (page reload clears); manual "Try again" restarts current decoder.
- Dev: stop `next dev` before `npm run build` (as before).
- PWA on Android: network-only SW → reopen app or hard refresh after deploy to pick up new build; camera permission already granted is instant on fallback restart.

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` clean.
- Open PWA on phone with `?debug=scan` once; scan grocery item; report overlay lines.

**Open — next session**
- User to reproduce on Android PWA vs tab, share debug overlay output (decoder, native counts/errors, zxing counts/errors, standalone, emits).
- Decide on follow-ups (drop native entirely? keep both with heuristics?).

## 2026-10-09 (part 8) — Grocery stores inline editing + Smart Actions ignore + members polish

**Shipped**
- Grocery `/stores` list (`stores-manager.tsx`): per-store expand/collapse (chevrons) with inline aisle editing (add, reorder via dnd, rename, delete). Basic ops scoped to inline; focused `[id]` route preserved for advanced tools. Create no longer auto-navigates.
- Focused store detail (`aisle-editor.tsx`): replaced "Aisles"/"Flat" button with labeled `<Switch size="sm">` (matches list row). Fixed "In view" text overflowing small button → name badge + "Hide"/"Show" outline button.
- Home Smart Actions: "Don't add" option for low-stock items (ignores listed items, persists in localStorage, cycles next).
- Settings members: switched to separate queries + realtime (`postgres_changes`), no email display in list.
- Related migration for household_members realtime.

**Gotchas**
- Inline state (expanded + local forms) resets on `router.refresh()` after mutations.
- Inline uses `prompt`/`confirm` (kept simple per scope).
- AisleInline defined nested (re-render considerations).

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` clean.
- Pushed (`435a646`).

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`).
- Untracked working files: `parsley2.svg`, `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`, `PPmessedup.jpg`.
- (add any new items here)

## 2026-10-09 (part 7) — Confirmation emails pointed at localhost

**Shipped**
- `app/(auth)/login/page.tsx` — "Create an account" now links to
  `` `/signup?next=${encodeURIComponent(next)}` `` instead of `/signup`; a
  `?next=/inventory` arrival (proxy sets it) survived the login hop only if
  you hand-edited the URL
- `app/(auth)/signup/page.tsx` — symmetric: "Sign in" footer link carries
  `next` back to `/login`
- `README.md` — Setup gets step 1.4 (**Authentication → URL
  Configuration**): Site URL = `https://parsleypantry.vercel.app`,
  Redirect URLs = both `https://parsleypantry.vercel.app/**` and
  `http://localhost:3000/**`, with the fallback warning; Deploy section
  repeats it as a post-deploy reminder

**Root cause (no code could fix it)**
- The pasted email link was
  `…/auth/v1/verify?token=pkce_…&type=signup&redirect_to=http://localhost:3000/auth/callback?next=%2Finventory`
  — GoTrue's default `{{ .ConfirmationURL }}` carrying our
  `signup/page.tsx:33` `emailRedirectTo` string
- GoTrue silently discards an `emailRedirectTo` that isn't in the dashboard's
  Redirect URLs allow-list and falls back to **Site URL**, which was still
  `http://localhost:3000` (confirmed with the user). Prod origin was never
  allow-listed → production sign-ups confirm against localhost
- Dashboard fix is the user's (no service key in the repo, and it's Supabase
  UI): Site URL → Vercel URL, allow-list both origins. Email template needs
  no change (it's the default `{{ .ConfirmationURL }}`); the alternate
  `{{ .SiteURL }}/auth/confirm?token_hash=…` template documented in
  `app/auth/confirm/route.ts:8` is covered by the same Site URL setting

**Verify**
- `npx tsc --noEmit && npm run lint && npm run build` clean
- End-to-end (user): sign up on Vercel from `/inventory` → signup request
  body `email_redirect_to` = `https://parsleypantry.vercel.app/…`, email
  link host = `parsleypantry.vercel.app`, click → logged in on `/inventory`;
  localhost sign-up still yields a localhost link that works with `npm run
  dev`

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`, `MealIcon`'s
  `recipe ?` branch)
- Untracked working files still in the tree: `parsley2.svg`,
  `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`,
  `PPmessedup.jpg`

## 2026-10-09 (part 6) — Signup always gets plain default categories

**Shipped**
- New `supabase/migrations/20261009160000_restore_default_signup_categories.sql`:
  `create or replace function public.handle_new_user()` re-asserting the
  canonical body from `20261006160000_init.sql:279-326` (auto household →
  member → profile → settings → the 12 plain categories, `icon` NULL,
  `sort_order` 1–12). Trigger `on_auth_user_created` already points at it,
  so no re-create
- Why: the repo already guarantees this (only signup seed is the trigger;
  all category reads are household-filtered + RLS `is_member`), but
  migrations are hand-run in the SQL Editor and `20261006230000` documents
  a prior out-of-repo "desired-order apply" — so the live function may have
  drifted and seeded KitchenOwl-style rows (`🥫 12 - Canned food`, icons,
  `sort_order` 1000+) at signup. This closes that gap
- Same file carries, in comments: two **read-only diagnostics**
  (`select prosrc from pg_proc where proname = 'handle_new_user'` and an
  affected-auto-households query) and an **opt-in cleanup** (commented out,
  run manually only if the diagnostic returns rows) — temp table of
  untouched auto households (`is_auto` + no items/recipes/grocery/inventory/
  stores, same guard as `join_household()`), delete only drifted rows, then
  restore missing canonical defaults by `lower(name)`
- `README.md` Deploy section: added the new file to the must-run list

**Gotchas**
- No app/TS change — the guarantee lives entirely in the Postgres trigger;
  `npx tsc --noEmit && npm run lint` clean (`next build` skipped: no code
  changed and the dev server was live on :3000)
- The live function still needs the migration applied in the dashboard
  (repo convention, same as `meal_plan_kind`) — the `prosrc` check is the
  read-only way to confirm which version is live
- No `psql` in this environment, so the SQL is hand-verified only

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`, `MealIcon`'s
  `recipe ?` branch)
- Untracked working files still in the tree: `parsley2.svg`,
  `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`,
  `PPmessedup.jpg`

## 2026-10-09 (part 5) — Login logo stray "ntry" text

**Shipped** (pushed `e5ef246`)
- `public/parsleypantrylogov2.svg` + root `parsleypantrylogov2.svg` (kept
  byte-identical): deleted the two leftover Illustrator `<text>` elements —
  a giant off-canvas `P` (font-size 884 @ x=-1041) and `Parsley Pantry`
  (font-size 240 @ x=-1092), both `font-family='Gabriola'`, default black
  fill, drawn last so on top of the artwork
- Why it only broke on mobile: the strings start at negative x (outside the
  `0 0 936 1008` viewBox → clipped), so visibility depends on the rendered
  font's width. Desktop has Gabriola / a narrower fallback → stays clipped;
  the phone doesn't → tail of "Parsley Pantry" lands at x>0 = black `ntry`
  over the P on the login page (`LogoMark`, `app/(auth)/layout.tsx:12`)
- Visible PP artwork is all `<path>` data — unchanged; PWA icons were
  already safe (`scripts/generate-icons.mjs:11` strips `<text>`)
- Verify: 0 `<text>` left in both copies, copies `diff`-identical,
  `xmllint` OK, sharp rasterizes clean; `npx tsc --noEmit && npm run lint`
  clean (skipped `next build` — SVG-only change and the dev server was live
  on :3000)

**Gotchas**
- Root `parsleypantrylogov2.svg` and `public/parsleypantrylogov2.svg` are
  both tracked and were byte-identical — edit both or they drift

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`, `MealIcon`'s
  `recipe ?` branch)
- Untracked working files still in the tree: `parsley2.svg`,
  `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`,
  `PPmessedup.jpg`

## 2026-10-09 (part 4) — Grocery mobile fullscreen toggle

**Shipped** (pushed `511e42c`)
- New `lib/fullscreen.ts`: in-memory (non-persisted) external store +
  `useFullscreen()` / `useToggleFullscreen()` hooks, mirroring the
  `useSyncExternalStore` pattern already used in `lib/use-local-storage.ts` —
  no new React context provider needed
- `app/(app)/nav.tsx`: `Nav` now hides `MobileHeader` + `MobileNav` (fully
  unmounts, not just CSS-hidden) when `fullscreen && pathname` is under
  `/grocery`; `useEffect` resets the flag on any pathname change so a
  back-button visit can't leave the shell stuck hidden. Desktop
  `SidebarNav`/`DesktopHeader` untouched.
- New `components/app-main.tsx` (swapped into `app/(app)/layout.tsx` in place
  of the inline `<main>`): drops the mobile `pb-28` bottom-padding reservation
  down to `pb-12` (what desktop already uses) while fullscreen, so the removed
  bottom nav's reserved space collapses too
- `components/grocery/grocery-view.tsx`: icon-only toggle button in the
  toolbar (next to Add/Stores), `size="icon-sm"`, `md:hidden`,
  Maximize2/Minimize2, outline↔default variant by state, `aria-pressed`;
  "Finish shopping" sticky bar drops from `bottom-16` to `bottom-0` and picks
  up `env(safe-area-inset-bottom)` padding while fullscreen (matters now that
  this is an installable PWA with `viewportFit: cover` on iOS)
- Known minor tradeoff (accepted, no animation added): unmounting the sticky
  (in-flow) mobile header shifts page content up ~56px on toggle if already
  scrolled deep in the list — matches the codebase's no-motion-utility style;
  easy to revisit with a `transition-transform` approach if it bothers anyone
- Verify: `npx tsc --noEmit && npm run lint && npm run build` clean

**Gotchas**
- Next.js 16 with `cacheComponents`: any client component calling
  `usePathname()` must sit inside a `<Suspense>` boundary or prerendering
  fails with `CLIENT_HOOK_DYNAMIC` (hit this on `/grocery/stores/[id]` when
  `AppMain` first tried to check the pathname — fixed by dropping the check
  entirely, since `fullscreen` can only ever be toggled on from the grocery
  page anyway and Nav resets it on navigation). `Nav` itself was already safe
  (wrapped in Suspense in the layout).

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`, `MealIcon`'s
  `recipe ?` branch)
- Untracked working files still in the tree: `parsley2.svg`,
  `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`

## 2026-10-09 (part 3) — PWA support

**Shipped** (pushed `1a75b2b`)
- `app/manifest.ts` (Next file convention → `/manifest.webmanifest`, auto-
  linked): name/short_name "Parsley Pantry", `start_url: "/"`,
  `display: standalone`, theme `#009444` / bg `#ffffff`, icons 192 + 512 +
  512-maskable
- Icons generated with `sharp` (already in node_modules, no ImageMagick
  needed) from `public/parsleypantrylogov2.svg`, white-recolored onto a green
  rounded-square tile → `public/icon-192x192.png`, `icon-512x512.png`,
  `icon-maskable-512.png`, plus `app/apple-icon.png` (file convention, 180×180
  full-bleed). Script kept at `scripts/generate-icons.mjs` for later tweaks
  (strip `<text>` elements first — Gabriola isn't installed and would render
  stray black fallback text)
- `public/sw.js`: minimal service worker (skipWaiting/clientsClaim, fetch
  handler registered but network-only no-op) — just enough for Chromium's
  installability criteria; barcode scanning, Supabase realtime, Server Actions
  untouched; every page load hits the network so a Vercel redeploy is picked
  up on next open/refresh
- `components/service-worker-register.tsx` mounted in the root layout: registers
  `/sw.js` with `updateViaCache: "none"`, **production builds only** so
  `npm run dev` never leaves a stale SW on localhost
- `next.config.ts`: `headers()` for `/sw.js` (`no-cache, no-store,
  must-revalidate` + `Service-Worker-Allowed: /`) so browsers check for a new
  SW on every navigation
- `proxy.ts` matcher now excludes `/sw.js` and `/manifest.webmanifest` — these
  don't need the session-cookie check
- README: "Install on your phone" section (iOS Share → Add to Home Screen,
  Android/Chrome install prompt, local test via `npm run build && npm start`
  since the SW is prod-only); also noted the pending
  `meal_plan_kind` migration in the Deploy section
- Verify: `npx tsc --noEmit && npm run lint && npm run build` all clean;
  smoke-tested live: `/manifest.webmanifest` valid JSON, `/sw.js` headers
  present, `<link rel="manifest">` + apple-touch-icon + appleWebApp meta tags
  all in the rendered head

**Gotchas**
- Sharp SVG rendering: the logo SVG has off-canvas `<text>` elements that
  silently render as black fallback-font junk when rasterized at larger sizes
  — must strip them (done in the script) before compositing
- `npm start` won't bind :3000 if `npm run dev` is already running — kill the
  dev server first if you actually want a prod-server smoke test (this time
  the dev server's own responses were verified instead, which is fine since
  `headers()` applies in dev too)
- Next.js 16 PWA docs (`node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md`)
  recommend `navigator.serviceWorker.register(new URL(...), {scope})` with a
  bundled SW file — intentionally not used here, a plain static `public/sw.js`
  sidesteps any Turbopack asset-emission/scope quirks
- `20261009120000_meal_plan_kind.sql` migration confirmed run + verified live
  (2026-10-09): REST select of the `kind` column → 200, bogus column → 400

**Open — next session**
- knifefork image removal still pending (`week-meals.tsx`, `MealIcon`'s
  `recipe ?` branch)
- Untracked working files still in the tree: `parsley2.svg`,
  `example-thisweeksdinner.jpg`, `shoppinglistpage.jpg`, `dev.log`

## 2026-10-09 (part 2)

**Shipped** (both pushed):
- `0807ad3` — Recipes list + day picker split into **Cooking / No cooking**
  sections: a recipe is "Cooking" iff it has ≥1 `recipe_ingredients` row.
  Headings render **only when both groups are non-empty**, so searches,
  `?items=` filters, and marker-free households look exactly as before.
  Recipes page derives the id set from the ingredient query it already runs;
  plan/home pages changed to
  `select("id, name, time, tags, recipe_ingredients(id)")` →
  `RecipeOption.hasIngredients`
- `c110dcc` — Plan **day kinds**: new nullable `meal_plan_days.kind`
  (`eating_out | meal_kit | no_cook`), metadata + `dayTitle()` / `isPlanned()`
  in `lib/meal-kind.ts` (UtensilsCrossed / Package / Ban + amber/sky/lime
  tints), "Other plans" chips in DayDialog (saved together with the note in
  one Save), kind rows show tinted icon + semibold title on the plan page and
  both home widgets
- `MealIcon` order is now: today → ChefHat · made → Check · recipe →
  knifefork · kind → its icon · plain note → StickyNote (one place, as the
  old gotcha wanted)
- **Mark as made works for any planned day** (gate = `isPlanned`; no holds ⇒
  nothing deducted); confirm copy takes `mealName` (renamed from
  `recipeName`) so it reads "Eating out…"; toast is now just "Marked as made"
- Bug fixes riding along: desktop `WeekMeals` rendered note-only days as
  empty "Plan a meal" cards; `MiniCalendar` dotted only recipe days;
  `SmartActions` ignored kinds; `saveMealNote` never revalidated `/home`;
  "Add Meal"/"Plan" now skip days that are only kind/note
- Verify = `npx tsc --noEmit && npm run lint && npm run build` clean

**Gotchas**
- **`supabase/migrations/20261009120000_meal_plan_kind.sql` must run before
  deploy.** Until then reads are fine (`select("*")` + optional chaining) but
  `setMealDay`/`saveMealNote` writes of `kind` error — no supabase CLI in the
  repo, so it's a dashboard job like the earlier ones
- `recipe_id` ↔ `kind` mutual exclusion lives in the actions, not the DB:
  kind-over-recipe releases the day's holds + resets `made_at`; recipe-over-
  kind nulls `kind`
- Sets don't cross the RSC boundary here — `recipeIdsWithIngredients` is sent
  as `string[]`, `new Set` built in the client component
- `pkill -f "next dev"` matches its own command line and kills the shell —
  use `pkill -f "[n]ext dev"`

**Open — next session**
- knifefork image removal is still pending, now a single branch inside
  `MealIcon` (`week-meals.tsx`, the `recipe ?` arm after `made_at`)
- Untracked working files: `parsley2.svg`, `example-thisweeksdinner.jpg`,
  `shoppinglistpage.jpg`, `dev.log`

## 2026-10-09 (part 1)

**Shipped**
- Recipes list: removed the Ingredients column — redundant, `Have?` already
  shows `covered/total`. Desktop grid is now 4-col:
  `sm:grid-cols-[minmax(0,1fr)_60px_50px_70px]` (Name / Time / Size / Have?);
  base grid `grid-cols-[minmax(0,1fr)_60px]` untouched (mobile still Name +
  Have?). Dropped the `ingredientCounts` prop from `RecipesView` and the
  `counts` accumulator in `app/(app)/recipes/page.tsx` — the
  `recipe_ingredients` query stays, it still feeds `itemIdsByRecipe` +
  `pantryStatus`
- Verify = `npx tsc --noEmit && npm run lint && npm run build` all clean

**Gotchas**
- `next build` during dev is unsafe → killed dev, built, restarted with
  `nohup npm run dev > dev.log` (port 3000 confirmed listening)

**Open — next session**
- Still pending from part 5: remove the knifefork image from the PC/browser
  meal plan — one-place edit inside `MealIcon` (planned row else-branch);
  swap for `Utensils`/`UtensilsCrossed`
- Untracked working files: `parsley2.svg`, `example-thisweeksdinner.jpg`,
  `shoppinglistpage.jpg`, `dev.log`

## 2026-10-08 (part 5)

**Shipped** (both pushed):
- `9e1e7c1` — Recipes list mobile: header + rows switch to
  `grid-cols-[minmax(0,1fr)_60px]` at base (Name + Have?, text stays
  centered), Time/Size/Ingredients get `hidden sm:block`; full 5-col
  restores at `sm:` (640px)
- `99c58b4` — Home mobile: new `CompactDinners` widget at the very top
  (`lg:hidden` first grid child in `home-view.tsx`) — today + 3 days,
  plan-page style rows (date badge → icon → truncated name/note → Made ✓ →
  Edit/Add), no chevrons, bottom-right **Plan** ghost button (opens first
  unplanned day), today's ChefHat mark-made preserved
- `MealIcon` extracted in `components/home/week-meals.tsx` — the round
  tinted widget icon (ChefHat / Check / knifefork) with `size="lg"`
  (size-12, desktop cards) and `"sm"` (size-9, compact rows); full
  `WeekMeals` refactored onto it with identical output
- `HomeSkeleton` gained a mobile-only `h-60` top block
- Verify = `npx tsc --noEmit && npm run lint && npm run build` each time

**Gotchas**
- Two dinners components render simultaneously (compact mobile, full
  desktop) with separate dialog state — fine, but both live in
  `week-meals.tsx`, so icon changes must go through `MealIcon` or they
  diverge
- Skeleton/mobile order must track real DOM order: compact dinners →
  SmartActions → snack/insights/calendar/promo stack → pantry → shopping
- User decided earlier (recipes list): Have? column 60px, `text-center`
  on mobile — no right-align

**Open — next session**
- User will remove the knifefork image from the PC/browser meal plan —
  now a one-place edit inside `MealIcon` (planned row else-branch); swap
  for an icon (e.g. `Utensils`/`UtensilsCrossed`) when ready
- Untracked working files: `parsley2.svg`, `example-thisweeksdinner.jpg`,
  `shoppinglistpage.jpg`, `dev.log`

## 2026-10-08 (part 2)

**Shipped**
- `lib/auth.ts` — `await io()` at the top of `getDal()`; closes the
  `blocking-prerender-current-time` item below (verified: 0 hits across
  12 routes, build clean)

**Gotchas**
- Root cause was NOT `use-now`/`Greeting`. It was `getDal()` →
  `supabase.auth.getUser()` doing session-expiry math (`Date.now()`, ~32 hits
  in `@supabase/auth-js`) during the static-shell stage. The overlay frame
  collapses to `AppLayout:15` (`<NavWithProfile />`) because supabase frames
  are filtered out, and that read fires first in tree order — so it masked
  every page-level reader. Guarding `getDal()` covers all callers at once.
- Repro without logging in: `proxy.ts` only checks that the cookie
  `sb-<ref>-auth-token[.N]` exists, so forge
  `base64-<base64url JSON {access_token, refresh_token, expires_at}>`.
  Server-side errors land in `.next/dev/logs/next-development.log`, not stdout.
- Only one sync-IO error is recorded per render (`syncDynamicErrorWithStack`
  is set once, then the stage aborts) — first reader wins, rest are hidden.
- Next 16 refuses a second `next dev` on the same project, and `next build`
  during dev is unsafe: stop the dev server first, restart after.

**Open — next session**
- Untracked working files: `parsley2.svg`, `example-thisweeksdinner.jpg`,
  `shoppinglistpage.jpg`, `dev.log` (this session's dev output)

## 2026-10-08

**Shipped** (25ca160 → 0dd3b47, all pushed):
- `25ca160` — Fixed inventory-detail `low_threshold` TypeError (Promise.all
  awaited the response wrapper, not `.data`); `use(io())` guards for render-time
  clock reads; home right column stacked: Snacks → Insights → Calendar → Promo
- `f99eb13` — Pantry Insights: Snacks + Candy stat pills (counts subcategories
  containing "snack"/"candy")
- `b0c581f` — FONTE___.ttf is the brand font (wordmark + slogan in all 3 spots)
- `c2cef5a` — parsley artwork redrawn (parsley2.svg content → public/parsley.svg)
- `ea25c42` — "Mark as made" confirmation shows the day's reserved pantry items
  before deducting (week widget ChefHat + day dialog)
- `0dd3b47` — Recipe page: pick which ingredients go to the shopping list;
  remembered via `recipe_ingredients.on_shopping_list`; planner + grocery
  "Add all" respect it

**Gotchas**
- `supabase/migrations/20261008140000_recipe_ingredients_shopping_list.sql`
  must run before deploy (recipe saves fail without the column) — already applied
- FONTE: file renamed `.TTF`→`.ttf` (Turbopack rejects uppercase extensions);
  `adjustFontFallback: false` (font's name table reads "Font Error")
- `updateRecipe` deletes + reinserts ingredient rows → drafts must carry
  `on_shopping_list` through saves
- Verify = `npx tsc --noEmit && npm run lint && npm run build`, then commit
  + push, never amend

**Open — next session**
- `Date.now` `blocking-prerender-current-time` error STILL fires on every route
  (frame always `AppLayout:15`, 461× in dev.log). `use(io())` did not suppress
  it; A/B showed nav (Greeting) AND content readers were involved. Next steps:
  read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/io.md` +
  `connection.md`, try `await connection()` in `NavWithProfile`, or stop
  reading Date in `getServerSnapshot` (`lib/use-now.ts`)
- Untracked working files: `parsley2.svg` (source), `example-thisweeksdinner.jpg`,
  `shoppinglistpage.jpg`

## 2026-10-08 (part 4)

**Shipped**
- Shopping list "Stores" button: now `<Store /> Stores` (size="sm", icon+text to match "Add" button); removed gear/Settings2 icon and old aria-label.
- Stores page: header simplified to just "Stores" (h1).
- Stores page list: replaced per-store "Aisles"/"Flat" text button with bare `<Switch size="sm">` on/off toggle for `use_aisles`. Refactored handler to `setUseAisles(store, value: boolean)` (fixed inverted toast as side effect).
- Verification: `tsc --noEmit && npm run lint && npm run build` clean.

**Gotchas**
- (none)

**Open — next session**
- (none)

## 2026-10-08 (part 3)

**Shipped**
- Multi-store view feature: new `grocery_item_stores` table, `selected_store_ids` array on `household_settings`, per-store aisle/cards rendering, pill chips in grocery view, store toggle in stores manager, "Buy at" chips + per-store aisles in item dialog, home widget multi-store groups, aisle-editor toggle, stores-manager badges/toggles.
- Migration + types + actions in one session; `primaryStoreId` helper deterministically picks first store in list order that is in view.
- `clearCheckedGrocery(ids)` now accepts ids list; only visible items cleared.
- All type checks and lint pass; build succeeds.

**Gotchas**
- `selected_store_ids` migration must run before deploy (existing `selected_store_id` column kept for backward compatibility).
- Restored items (via `restoreGroceryItems`) re-file under the default store, not in "Any store".
- Aisle-editor persists via `toggleInView` using the same effective-view logic as grocery page and stores manager; requires `storeIds` prop now.
- ItemDialog "Buy at" chips add/remove from membership; per-store aisle selects use `resolveEffectiveAisle`.

**Open — next session**
- (none)

## 2026-10-14

**Shipped**
- Push notification support hardened and diagnosed:
  - left-over-reminder Settings UI now converts VAPID public key to Uint8Array,
    reports full diagnostic states, saves subscription before reporting ready,
    and adds authenticated "Send test notification" action.
  - Settings server actions support secret or legacy service_role keys, validate
    push persistence, safely audit server config, and send test pushes without
    creating delivery rows or leftovers.
  - Service worker notification icons updated to existing icon assets.
- PWA Android navigation bar behavior investigated and improved:
  - runtime theme-color set green in both modes, then viewport changed to avoid
    edge-to-edge, and manifest background_color changed to #009444.
- Reminder copy clarified to "within about an hour" of the configured time.
- Supabase migration `20261016...` made idempotent and verified against database.
- All changes committed/pushed to `origin/main`; Vercel redeploy expected.

**Gotchas**
- Notification test requires real VAPID pair, `SUPABASE_SERVICE_ROLE_KEY`, and cron secret set in Vercel.
- Scheduling is hourly through Vercel Cron; reminders fire in the local due window, not the exact minute.
- Changing PWA metadata may require reopening/reinstalling on existing phones.

**Open — next session**
- Verify new deployment on user's phone after Vercel completes.
- Confirm Vercel env key is a Supabase secret key (starts `sb_secret_`) if admin access still fails.

## 2026-10-14 (part 2)

**Shipped**
- Cooking statistics now attribute each completed meal to its originally
  scheduled date (`week_start + day_index`), not the check-off timestamp:
  - `cookedOccurrences`, `cookedDates`, and `firstCookedByRecipe` in
    `lib/stats.ts` use `scheduledDate(row)`; `made_at` stays the actual
    completion timestamp and is only the "completed" marker.
  - Late/batched completions (e.g. marking Tuesday's Meal Kit after midnight)
    count on their scheduled day; streak, Meals This Month, Cooking Habits,
    Most Active Day, unique/different recipes, and New Recipes Tried all key
    off scheduled dates with range filters unchanged.
  - Plan row stays source of truth: `setMealDay`/`saveMealNote` reset
    `made_at` when an entry changes, so replacements can't leave duplicate
    cooking occurrences. No schema change needed.
- Recipe classification added: `recipes.recipe_type` (`cooking` default |
  `no_cook`):
  - migration `20261017120000_recipe_type.sql` (check constraint, household/
    type index, conservative name-only backfill for pizza / eating out /
    no cooking placeholders).
  - Recipe editor gains a Cooking Recipe / No-Cook Placeholder field
    (defaults Cooking) persisted through create/update actions.
  - Stats: no-cook recipes excluded from cooked occurrences and first-cooked;
    `noCookDates` counts `no_cook`, `eating_out`, and planned no-cook
    recipes (never meal kits) on scheduled dates.
  - Plan shopping / mark-made flows skip no-cook recipes; stats page loads
    `recipe_type` and passes it through StatsView.
- Pantry canonical tooltip consistency:
  - `buildCanonicalNameMap` (`lib/canonical.ts`) maps each item to its direct
    `canonical_item_id` target's name — same source as the detail card —
    instead of walking to the ultimate root (root cause of "Cheese" tooltip
    vs "American Cheese" detail label). Stock/root matching untouched.
- Smart Actions low-stock now evaluates availability per canonical ingredient:
  - `components/home/smart-actions.tsx` pools quantities by
    `canonical root + unit basis` for the low check only; product groups stay
    item-level for display/edit/stock actions.
  - Identical normalized units (incl. null/null) sum; weights convert via
    `toOunces`/`fromOunces`; different bases form separate pools (never
    summed); mixed-batch or batch≠item unit groups fall back to per-product
    `isItemLow`.
  - Manual `is_low` flags always win; ignored IDs, grocery matching, and
    sorting unchanged.
  - User's actual warning was a manual `is_low` flag on Yellow American
    Cheese (`low_threshold` is null) — user cleared it; the unit-basis
    refinement keeps mixed "8 oz" / "8 ea" / null siblings from disabling
    the root pool.
- Commits pushed to `origin/main`: `aa78e60` (scheduled dates + recipe
  type), `e748f58` (canonical tooltip), `fb347de` (Smart Actions pooling).

**Gotchas**
- `20261017120000_recipe_type.sql` is committed but NOT yet applied to the
  database (no DB password/service key in repo) — `/stats` selects
  `recipe_type` and will error until it runs (`supabase db push` or SQL
  editor).
- Cooking stats no longer expose check-off time via `cookedOn` — read
  `made_at` directly for "when was it checked off".
- `toOunces("8 oz")` strips the pack-size prefix (treats as 1); pooled oz
  round-trips through `fromOunces`, so threshold comparisons stay consistent
  with `isItemLow`'s unit-blind semantics — don't treat pooled oz as true
  ounces.
- Live DB rows for the Mon/Tue/Wed streak could not be queried (RLS blocks
  anon key, no service key in repo); streak fix verified by code analysis
  only.
- No tests, lint, type checks, or builds run all session (per instructions).

**Open — next session**
- Apply `20261017120000_recipe_type.sql`, then verify /stats loads and the
  cooking streak shows 3 for the user's Mon/Tue/Wed records.
- Review remaining recipes for uncertain no-cook classification (only
  obvious names were backfilled) and flip clear placeholders in the editor.
- Verify deployed tooltip, Smart Actions, and scheduled-date stats after
  Vercel deploy.
- Decide fate of stray untracked files (`PPmessedup.jpg`, `dev.log`,
  `example-thisweeksdinner.jpg`, top-level `parsley2.svg`,
  `shoppinglistpage.jpg`, `supabase/.temp/`).
