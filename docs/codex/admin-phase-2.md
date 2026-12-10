# Admin phase 2: Products, Inventory, Record a sale

**Implementer:** Codex. **Architect:** Claude. Read `AGENTS.md` and `CLAUDE.md` first.

The **database layer is finished, tested and applied** (migrations `0008_inventory_products_sales.sql` and `0009_hide_cost_price.sql`). Your job is the server functions, admin UI, a few fixes and a small storefront change. **Do not write SQL migrations.**

---

## 0. What already exists (use it, don't rebuild it)

### Schema added in 0008 / 0009
| Object | Notes |
|---|---|
| `product_variants.cost_kobo int null` | Cost price per unit. **Hidden from anon/authenticated by column grants (0009).** Read it only with `getSupabaseAdmin()`, and only return it to admins with `accounting.view` |
| `products.new_until timestamptz null` | Product counts as "NEW" while `new_until > now()` |
| `inventory_movements.reason` | Now allows `initial, restock, sale, return, adjustment, cancellation, damaged, lost, expired, stock_count` |
| `orders` contact/address columns | Nullable for `source='manual'` (check constraint keeps them required for online orders) |

### RPC: `record_stock_movement`
```ts
db.rpc("record_stock_movement", {
  p_variant_id: string,
  p_reason: "restock" | "return" | "damaged" | "lost" | "expired" | "stock_count",
  p_quantity: number,   // restock/return: units added; damaged/lost/expired: units removed; stock_count: the counted total
  p_note: string | null, // REQUIRED for damaged/lost/expired/stock_count
  p_actor: string,       // context.admin.id
}) // → returns the new stock (int)
```
Errors (`error.message` starts with): `VARIANT_NOT_FOUND`, `QUANTITY_MUST_BE_POSITIVE`, `INSUFFICIENT_STOCK: only N in stock`, `COUNT_MUST_BE_ZERO_OR_MORE`, `NOTE_REQUIRED`, `INVALID_REASON`.

### RPC: `record_manual_sale`
```ts
db.rpc("record_manual_sale", {
  p_items: [{ variant_id: string, quantity: number, unit_price_kobo?: number }], // 1..50 lines, no duplicate variants
  p_payment_method: "cash" | "bank_transfer" | "pos" | "other",
  p_fulfilment: "collected" | "to_deliver",
  p_customer: { first_name?, last_name?, email?, phone?, address?, city?, state? } | null,
  p_delivery_fee_kobo: number,        // 0 when collected
  p_delivery_zone_id: string | null,
  p_discount_kobo: number,
  p_sold_at: string | null,           // ISO; null = now. Rejected if > 5 min in the future
  p_note: string | null,
  p_actor: string,                    // context.admin.id
  p_actor_email: string,              // context.admin.email
}) // → [{ order_id, order_number, payment_reference }]
```
It locks the variants, refuses to oversell, snapshots names/prices into `order_items`, creates the `orders` row (`source='manual'`, `payment_status='successful'`, status `delivered` if collected / `paid` if to_deliver), a `payments` row (provider `manual`, channel = method), deducts stock via `adjust_stock(reason 'sale')`, and writes an `order_events` "created" row. **The receipt route already works for it** once the PDF null-fixes in §D are done.

Errors: `EMPTY_SALE`, `TOO_MANY_LINES`, `DUPLICATE_ITEM`, `BAD_QUANTITY`, `BAD_PRICE`, `VARIANT_NOT_FOUND`, `INSUFFICIENT_STOCK: <product> (<size>): only N left`, `BAD_PAYMENT_METHOD`, `BAD_FULFILMENT`, `SOLD_AT_IN_FUTURE`, `BAD_DISCOUNT`, `BAD_DELIVERY_FEE`.

### `adjust_stock(variant, delta, reason, note, order_id, actor)`
Use it only for **opening stock of a brand-new variant** (`reason 'initial'`). Everything else goes through the two RPCs above.

### Code patterns to copy
- `src/lib/admin/orders.ts`: `createServerFn` + `.middleware([adminMiddleware])` + `.validator(zod)` + dynamic import + `guard()` returning `{ok:true,data} | {ok:false,message}`. **Move `guard()` into `src/lib/admin/guard.ts`** and make it also recognise a new `AdminActionError` you reuse (keep exporting it from `src/server/admin-orders.ts`, or move it to `src/server/admin-errors.ts` and re-export).
- `src/server/admin-orders.ts`: server logic that throws `AdminActionError("friendly message")`.
- `src/routes/admin/orders/*`: page layout, loaders, `PageSkeleton`, `AdminError`, `Spinner`.
- Permission check: `requireAdmin(...)` already ran in middleware; inside handlers use `can(context.admin.role, "products.edit")` and throw `AdminAuthError("You don't have permission to …", 403)`.

### Permissions (`src/server/admin-auth.ts`, unchanged)
| Action | Permission | Staff? |
|---|---|---|
| View products & stock | `orders.view` (any admin) | ✅ |
| See cost price / margin | `accounting.view` | ❌ |
| Create/edit products, variants, prices, images, NEW flag | `products.edit` | ❌ |
| Restock / write-off / stock count | `inventory.adjust` | ✅ |
| Record a sale at list price | `sales.record` | ✅ |
| Override unit price or give a discount on a manual sale | `products.edit` | ❌ |

---

## A. Products

### Server: `src/server/admin-products.ts`
- `listProducts(admin)`: all products (any status) with category, first image, variants (`id, sku, name, size_ml, price_kobo, compare_at_kobo, stock, low_stock_threshold, is_active, sort_order` + `cost_kobo` **only if** `can(role,"accounting.view")`), `new_until`, `status`.
- `getProduct(admin, id)`: same plus all images and categories list.
- `saveProduct(admin, input)`, `products.edit`. Create or update `name, slug, category_id, short_description, description, status ('draft'|'active'|'archived'), is_featured, is_best_seller, sort_order, seo_title, seo_description, new_until`.
  - slug: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤120 chars, unique (map `23505` → "That web address is already used by another product").
  - **Don't let a slug change silently break links**: if the product is `active` and the slug changes, require `confirmSlugChange: true` in the input.
- `saveVariant(admin, input)`, `products.edit`. Create/update `name, sku, size_ml, price_kobo, compare_at_kobo, cost_kobo, low_stock_threshold, is_active, sort_order`.
  - `price_kobo` integer ≥ 100. `compare_at_kobo` null or > price. `cost_kobo` null or ≥ 0. SKU unique (`23505` → friendly).
  - **Never accept `stock` here.** On create only, optional `openingStock` (0..100000) → `adjust_stock(id, openingStock, 'initial', 'Opening stock', null, admin.id)` if > 0.
- `setProductStatus(admin, id, status)`: archive/unarchive (`products.edit`).
- `deleteProduct(admin, id)`: only if no `order_items` reference any of its variants **and** no `inventory_movements` other than `initial`; otherwise throw "This product has sales history; archive it instead." Delete its storage objects too.
- Categories: `listCategories`, `saveCategory(name, slug)` (`products.edit`).
- Images (`products.edit`):
  - `createImageUpload(admin, {productId, fileName, contentType, size})`: allow `image/webp|jpeg|png|avif`, size ≤ 5 MB. Path `<product-slug>/<crypto.randomUUID()>.<ext>`. Return `db.storage.from("product-images").createSignedUploadUrl(path)` → `{path, token}`.
  - Client uploads with the **public** client: `supabase.storage.from("product-images").uploadToSignedUrl(path, token, file)`.
  - `addProductImage(admin, {productId, path, alt, variantId?})`: verify the object exists (`list` on the folder) and the path starts with the product slug, then insert `product_images` (`sort_order` = max+1).
  - `removeProductImage(admin, imageId)`: delete row + storage object.
  - `reorderImages(admin, productId, orderedIds[])`.
  - Note: `bundledImages` in `src/lib/catalogue.ts` overrides some products' images with files from `/public`. In the product editor, show a small note "This product currently shows bundled images on the site" when the slug is in that map. **Export the slug list** from `catalogue.ts` for this; don't remove the map.

### Client fns: `src/lib/admin/products.ts`
Thin `createServerFn` wrappers for every function above, all through `guard()`. Reads may throw (loaders); mutations return `{ok,…}`.

### Shared money input: `src/lib/admin/money-input.ts`
`parseNairaToKobo("7,250") → 725000`, `"7250.5" → 725050`, rejects >2 decimals, negatives, empty → `null`. `koboToInput(725000) → "7250"`. Unit-test it mentally against those cases; use it for every money field.

### Routes
- `/admin/products` (`src/routes/admin/products/index.tsx`): table/cards: image, name, status badge, NEW badge if `new_until > now`, variants with price and stock (red when `stock <= low_stock_threshold`, "Out" at 0). Button "New product" (only with `products.edit`). Mobile: stacked cards.
- `/admin/products/new`: product form → after save, navigate to `/admin/products/$id`.
- `/admin/products/$id`: sections:
  1. **Details** form.
  2. **Variants**: inline rows, "Add size" (with opening stock), cost and margin columns (`(price-cost)/price`) only with `accounting.view`. Stock is **read-only** here with a link "Adjust stock →" to `/admin/inventory?variant=<id>`.
  3. **Images**: upload (multiple, progress spinner), alt text, reorder (up/down buttons are fine), delete with confirm.
  4. **"Mark as NEW"**: date picker for `new_until` + quick buttons "7 days / 14 days / 30 days / Clear".
- Staff see everything read-only (no save buttons, no cost).

---

## B. Inventory

### Server: `src/server/admin-inventory.ts`
- `listInventory(admin, {q?, lowOnly?})`: every variant of non-archived products: product name, variant name, sku, stock, threshold, is_active, `cost_kobo` only with `accounting.view`. `lowOnly` → `stock <= low_stock_threshold`. Sort: lowest stock ratio first when `lowOnly`, else product sort_order.
- `recordStockMovement(admin, input)`, `inventory.adjust` → `record_stock_movement` RPC with `p_actor: admin.id`. Map errors:
  - `INSUFFICIENT_STOCK` → "You can't remove more than is in stock (only N)."
  - `NOTE_REQUIRED` → "Please add a note explaining this change."
  - others → sensible English. Return the new stock.
- `listStockMovements(admin, {variantId?, reason?, page})`: 50 per page, newest first: date, product/variant, reason, delta (`inventory_movements` columns: `id, variant_id, delta, reason, order_id, note, created_by, created_at`; there is no balance column), note, order number (link) when `order_id`, actor email. Resolve actor emails with `db.auth.admin.getUserById` (cache per request in a Map).

### Routes
- `/admin/inventory` (search params `q`, `low`, `variant`): table with stock, threshold, status chip; row action **"Adjust"** opens a panel/sheet:
  - Type: **Restock (+)**, **Customer return (+)**, **Damaged (−)**, **Lost (−)**, **Expired (−)**, **Stock count (= set total)**
  - Quantity, Note (required unless restock/return), preview line "Stock will go from 30 → 42".
  - Submit → spinner → toast/inline success, refresh row. If `?variant=` is set, open that panel on load.
- `/admin/inventory/history` (search params `variant`, `reason`, `page`): movements list.
- Dashboard: make the existing low-stock list link to `/admin/inventory?low=1`.

---

## C. Record a sale

### Server: `src/server/admin-sales.ts`
- `getSaleFormData(admin)`: active variants of active products (id, product name, variant name, sku, price, stock, first image) + active delivery zones (id, name, fee).
- `recordManualSale(admin, input)`, `sales.record`.
  - zod: items 1..50 `{variantId uuid, quantity int 1..10000, unitPriceKobo? int ≥0}`, paymentMethod enum, fulfilment enum, customer optional (trimmed strings, email validated if given, phone `^[0-9+ ]{7,20}$` if given), deliveryZoneId?, deliveryFeeKobo int ≥0, discountKobo int ≥0, soldAt ISO optional, note ≤500.
  - **If any `unitPriceKobo` is present or `discountKobo > 0`, require `products.edit`**, else throw 403 "Only the owner can change prices or give discounts."
  - If `fulfilment === "collected"` force delivery fee 0 and zone null.
  - Call the RPC with `p_actor: admin.id, p_actor_email: admin.email`. Map the error codes above to friendly English (keep the "only N left" detail).
  - Return `{ orderId, orderNumber, receiptUrl: "/api/receipt/" + payment_reference }`.

### Route `/admin/sales/new`
Mobile-first (the owner will use it on a phone at a market stall):
1. **Items**: searchable product picker (tap to add), each line: name/size, qty stepper (max = stock), price (editable only with `products.edit`), line total, remove. Out-of-stock variants shown disabled.
2. **Payment**: segmented buttons Cash / Transfer / POS / Other.
3. **Fulfilment**: "Customer took it" (collected) / "We'll deliver"; when deliver: zone select (fills fee, editable) + customer name/phone/address fields required in the UI.
4. **Customer (optional)** when collected: name, phone, email.
5. **More**: date/time (default now; allow back-dating for sales recorded late), discount (owner only), note.
6. Sticky summary bar: subtotal, delivery, discount, **total**, "Record sale" button (disabled while submitting; double-submit impossible).
7. **Success screen**: order number, total, buttons: "Download receipt" (`receiptUrl`), "View receipt" (`?download=0`), "Share on WhatsApp" (`https://wa.me/<customer phone in 234… form>?text=` with the receipt link on `SITE_URL`/`window.location.origin`), "View order", "Record another sale" (resets form).

---

## D. Fixes needed for manual orders

1. **`src/server/receipt.ts`**
   - "Paid via": if `r.source === 'manual'` show `Cash` / `Bank transfer` / `POS` / `Other` (from `r.payment_method`), else current Paystack label.
   - Customer block: name = `[first_name, last_name].filter(Boolean).join(" ") || "Walk-in customer"`; print phone/email/address lines **only when present**; city/state line only if at least one exists. Heading "SOLD TO" when there's no address, else keep "BILLED & DELIVERED TO".
   - Delivery line: show `delivery_zone_name` (e.g. "Collected").
2. **`getReceiptData` in `src/server/orders.ts`**: also select `source, payment_method`. (Touch nothing else in that file.)
3. **Admin order detail (`src/routes/admin/orders/$id.tsx`) and list**: null-safe for missing name/phone/email/address; hide the WhatsApp button when there's no phone; show a "Manual · Cash" style chip using `source` + `payment_method`; show `recorded_by` email if available.
4. **`AdminShell` nav**: set `ready: true` for Products, Inventory, Record a sale. Add an optional `perm` per item and hide items the user lacks (pass `permissions` from `getAdminMe` via `src/routes/admin/route.tsx` context → `AdminShell`). Accounting and Discount codes stay `ready: false`.
5. **Route guards**: product create/edit pages show a read-only view for staff; server enforces regardless.

---

## E. Storefront: NEW badge + banner

- `src/lib/catalogue.ts`: add `new_until` to `PRODUCT_SELECT`, map to `isNew: boolean` (`new_until && new Date(new_until) > new Date()`) and `newUntil: string | null` on the product type; carry `isNew` through `toItems`.
- `ProductCard`: when `isNew`, show a small gold "NEW" tag (square corners, `bg-brand text-ink text-[10px] uppercase tracking-[0.22em]`), not replacing the existing badge logic: NEW takes priority over other badges if only one fits.
- Homepage (`src/routes/index.tsx`): if any product `isNew`, render a slim banner under the hero: "Just launched: <Product name>" + "Shop now →" linking to `/products/<slug>`. If several, show the one with the latest `new_until`. Banner disappears automatically after the date (computed at request time, no cron).
- Product page: show the NEW tag near the title.
- No invented copy beyond "New" / "Just launched".

---

## Acceptance checks

Run the app (`npm run dev`), sign in as owner, and verify each. For the staff checks, ask the user to grant a staff account (`npm run admin:grant -- <email> staff`); don't create accounts yourself.

**Products**
- [ ] Create a draft product with one variant (opening stock 10) → not visible on `/shop`; `inventory_movements` has one `initial` +10 row.
- [ ] Upload a WebP image, set alt, reorder, delete → storage object removed.
- [ ] Set it active + NEW 7 days → `/shop` shows NEW tag, homepage banner appears; clear → both gone.
- [ ] Duplicate slug / SKU shows a friendly error.
- [ ] Delete a product with sales → refused with "archive it instead".
- [ ] Anon `curl "<supabase>/rest/v1/product_variants?select=cost_kobo"` with the publishable key → still 401/42501.

**Inventory**
- [ ] Restock +5 → stock +5, history row with your email.
- [ ] Damaged without note → "Please add a note…". With note → stock −N.
- [ ] Remove more than stock → friendly "only N" error, stock unchanged.
- [ ] Stock count 20 → stock becomes exactly 20, movement delta = difference. Counting the current stock exactly records nothing (by design); show "Count matches, nothing changed".
- [ ] `/admin/inventory?low=1` lists only low items; dashboard links there.

**Record a sale**
- [ ] Cash, collected, 2 lines, no customer → order `JAS-…` with `source=manual`, status Delivered, stock down, receipt PDF downloads and shows "Walk-in customer", "Paid via Cash", no blank lines.
- [ ] To-deliver with zone + customer → status Paid, fee included, receipt shows address.
- [ ] Quantity above stock → "only N left", nothing written (check order count unchanged).
- [ ] Double-click "Record sale" → one order.
- [ ] Order appears in `/admin/orders` with "Manual · Cash"; dashboard revenue includes it.
- [ ] Staff: can record a sale at list price; price/discount fields hidden; a crafted request with `unitPriceKobo` → 403. Staff can't see cost or edit products; nav hides Products editing actions.

**General**
- [ ] `npx tsc --noEmit` clean (except known vite.config.ts error); eslint clean on changed files.
- [ ] All new pages usable at 375px width.
- [ ] Online checkout + Paystack test payment still works and its receipt still says "Paystack (card)".

## Out of scope (next phases, don't build)
Accounting (expenses, P&L, CSV), discount codes, delivery fees outside Jos, bank-transfer order capture, email.
