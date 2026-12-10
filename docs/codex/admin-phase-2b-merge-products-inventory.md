# Admin phase 2b: merge Inventory into Products, simpler delete/hide

**Implementer:** Codex. **Architect:** Claude. Read `AGENTS.md` and `CLAUDE.md` first. Builds on phase 2 (`admin-phase-2.md`), which is done.

## Why
The owner found two menus (Products, Inventory) confusing: they show the same stock. They want **one Products area** where they can see and change stock, edit, add photos, show/hide on the site, and delete. No new data; this is a UI reorganisation plus one server change.

## Owner decisions (2026-12-10)
1. Merge Inventory into Products. Remove the Inventory menu item.
2. A sold product can't be deleted; it is **hidden** instead, and hidden products stay findable under a **"Hidden"** filter and can be brought back.

## 0. Already done by Claude (use it)
Migration `0010_delete_product.sql` (applied, tested) adds:
```ts
db.rpc("delete_product", { p_product_id: string }) // → string[] storage paths of its images
```
It locks the product + variants, refuses with `HAS_HISTORY` if any variant was ever in an order or had a non-`initial` stock movement, else deletes (cascades variants, images, movements) and returns the image paths. Errors: `PRODUCT_NOT_FOUND`, `HAS_HISTORY`. This closes the race in `docs/codex/QUESTIONS.md`; mark that question answered there.

## 1. Server changes
- `src/server/admin-products.ts` `deleteProduct`: replace the two pre-checks + `.delete()` with the RPC. `HAS_HISTORY` → `AdminActionError("This product has been sold, so it can't be deleted. Hide it from the site instead.")`. On success, delete the returned paths from the `product-images` bucket (keep using `removeUnusedObjects`, which must not delete files still referenced or listed in `bundledImages`).
- `listProducts`: add a `view` input: `"on_site" | "hidden" | "low_stock" | "all"` (default `on_site`), plus `q`.
  - on_site = `status='active'`. hidden = `status in ('draft','archived')`. low_stock = non-archived products having a variant with `stock <= low_stock_threshold` (return all variants of those products, flag the low ones). all = everything.
  - Return per product: id, slug, name, status, isNew/new_until, first image URL, variants (id, name, sku, price_kobo, stock, low_stock_threshold, is_active, cost only with `accounting.view`), `hasHistory` (boolean, computed the same way as the RPC; used to label the delete button), and counts per view for the filter tabs.
- `listInventory` can stay as an internal helper or be removed if unused; `recordStockMovement` and `listStockMovements` stay unchanged.
- No permission changes.

## 2. Wording (owner-facing, plain English)
Show `status` to the owner as:
| DB status | Label | Badge |
|---|---|---|
| active | **On site** | gold dot |
| draft | **Hidden** | grey |
| archived | **Hidden** | grey |

Actions: **"Hide from site"** (→ `archived` if `hasHistory`, else `draft`) and **"Show on site"** (→ `active`). Don't show the words draft/archived anywhere in the admin UI. New products start Hidden; the editor shows "Hidden: customers can't see this yet" with a **Show on site** button. Before showing, require at least one active variant with price, else a friendly message.

## 3. `/admin/products` (the one list)
Search params: `view` (on_site|hidden|low_stock|all), `q`, `adjust` (variant id: opens the stock panel), `history` (product id, optional).

Layout (mobile-first, cards; on ≥md may be a denser card grid/table):
```
PRODUCTS                                         [+ New product]
[On site 3] [Hidden 1] [Low stock 1] [All 4]      [search…]
┌────────────────────────────────────────────────────────────┐
│ [img] Pure Virgin Coconut Oil       ● On site   NEW        │
│   100ml   ₦6,450    Stock 100        [+ Add] [− Remove]    │
│   500ml   ₦28,500   Stock 4  LOW     [+ Add] [− Remove]    │
│   5 Litre ₦185,000  Stock 0  OUT     [+ Add] [− Remove]    │
│   [Edit]  [Hide from site]  [Stock history]  [View on site]│
└────────────────────────────────────────────────────────────┘
```
- **+ Add / − Remove** open the stock panel (move the `Adjustment` component out of `src/routes/admin/inventory/index.tsx` into `src/components/admin/StockAdjust.tsx`, as a Sheet on mobile, a side panel on desktop). The panel defaults to **Restock** for "+ Add" and **Damaged** for "− Remove", still offering every reason incl. Customer return, Lost, Expired and **"Count the shelf"** (stock_count). Keep the "Stock will go from 30 → 42" preview, note rules and error messages. After success, update that row in place (refetch via `router.invalidate()` is fine) and show a short inline "Stock updated: 42".
- Staff (`inventory.adjust` but not `products.edit`): see stock buttons and history; no Edit/Hide/Delete/New product; no prices editable; no cost.
- **View on site** links to `/products/<slug>` (only when On site).
- Empty states per tab: e.g. Hidden → "No hidden products."

## 4. `/admin/products/$id` (editor) as tabs
Tabs (search param `tab`): **Details · Sizes & prices · Photos · Stock · Show on site**
- Details → existing `ProductDetails` (minus the status select; status lives in the header).
- Sizes & prices → existing `ProductVariants`. Stock column shows the number + "+ Add / − Remove" opening the same `StockAdjust`.
- Photos → existing `ProductImages`. Put an obvious **"Upload photos"** button at the top, with a hint "JPG, PNG, WebP or AVIF, up to 5 MB. The first photo is the main one." Keep the bundled-images note.
- Stock → this product's movement history (reuse the history table from `inventory/history.tsx`, moved into `src/components/admin/StockHistory.tsx`, filtered by product: all its variants).
- Header: name, On site/Hidden badge, NEW badge, buttons **Show on site / Hide from site**, **View on site**, and a **Delete** button:
  - If `hasHistory`: the button reads **"Delete…"** and the confirm dialog explains "This product has been sold, so it can't be deleted (your receipts and sales records need it). You can hide it from the site instead." with a **Hide from site** action.
  - Else: confirm "Delete <name> and its photos permanently?" → RPC → navigate to `/admin/products?view=all` with a success notice.
- Keep "Mark as NEW" (in Details or its own small panel in the header area; either is fine).

## 5. Remove Inventory as a separate area
- `AdminShell` NAV: remove the Inventory item. Products item is visible to anyone with `orders.view` (staff too).
- Replace `src/routes/admin/inventory/index.tsx` and `history.tsx` with redirects so old links keep working:
  - `/admin/inventory?low=1` → `/admin/products?view=low_stock`
  - `/admin/inventory?variant=X` → `/admin/products?view=all&adjust=X`
  - `/admin/inventory` → `/admin/products`
  - `/admin/inventory/history?variant=X` → `/admin/products/<product of X>?tab=stock` (or `/admin/products` if unknown)
- Dashboard low-stock link → `/admin/products?view=low_stock`. Grep for `admin/inventory` and update every link.
- Update `CLAUDE.md` directory map.

## Acceptance checks
- [ ] Nav shows Dashboard, Orders, Products, Record a sale (+ greyed future items); no Inventory.
- [ ] `/admin/products` tabs show correct counts; Low stock tab lists only products with a low variant.
- [ ] "+ Add" 5 on a variant → stock +5 on the card without leaving the page; appears in the product's Stock tab with your email.
- [ ] "− Remove" without a note → note error; more than stock → "only N" error.
- [ ] New product → starts Hidden → Show on site blocked until it has an active priced size → then visible on `/shop`. Hide → gone from `/shop`, listed under Hidden; Show → back.
- [ ] Upload 2 photos from the Photos tab, reorder, delete one → `/products/<slug>` reflects it.
- [ ] Delete a never-sold product → gone, its storage files removed. Delete a sold product (e.g. Pure Virgin Coconut Oil) → explained refusal with Hide option; **do not actually hide the live products during testing**, cancel the dialog.
- [ ] Old URLs `/admin/inventory?low=1`, `/admin/inventory?variant=<id>`, `/admin/inventory/history` redirect correctly.
- [ ] Staff session: sees stock buttons + history, no Edit/Hide/Delete/New, no cost (server 403 on product mutations).
- [ ] No "draft"/"archived" wording visible in the admin.
- [ ] 375px width usable; tsc clean (except known vite.config.ts error); eslint clean on changed files.
- [ ] Clean up any test products you created (delete them via the UI).
