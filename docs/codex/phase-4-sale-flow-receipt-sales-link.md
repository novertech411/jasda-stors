# Phase 4: Sale form order, branded receipt (PDF + image), sales link with PIN

**Implementer:** Codex. **Architect:** Claude. Read `AGENTS.md` and `CLAUDE.md` first. Phases 2, 2b and 3 are done and deployed.

## Owner decisions (2026-12-10)
1. Record-a-sale steps in this order: **Customer → Items → Payment → More (note, discount) → Customer insights (optional)**. Existing customers are **searched and picked**; new customers get the details form.
2. After a sale: a **proper branded receipt** (logo, colours, business details) downloadable as **PDF or image**.
3. A **no-login way to record sales**: a **secret link + 6-digit PIN** (chosen over a fully open page, which would let anyone fake sales and see customer data).

## 0. Already done by Claude: migration `0012_sales_link.sql` (applied, tested)

`record_manual_sale`'s `p_customer` now accepts **`customer_id`** (from search). Stored email/phone/name fill blank fields. New error `CUSTOMER_NOT_FOUND`.

Tables `sales_links`, `sales_link_sessions` (hashes only; **no access** for anon/authenticated). `orders.sales_link_id`.

RPCs (service_role only):
```ts
// owner/admin
rpc("create_sales_link", { p_name, p_pin /* exactly 6 digits */, p_actor }) // → [{ link_id, token }]  token shown ONCE (only its hash is stored)
rpc("set_sales_link_pin", { p_link_id, p_pin })        // ends all its sessions
rpc("set_sales_link_active", { p_link_id, p_active })  // false ends all its sessions
// errors: PIN_MUST_BE_6_DIGITS, LINK_NOT_FOUND

// link user
rpc("open_sales_session", { p_token, p_pin })
  // → [{ status: "ok"|"invalid"|"bad_pin"|"locked", session_token, link_name, until }]
  // 5 wrong PINs → locked 15 min (until = unlock time). Session lasts 12 h.
rpc("sales_session_link", { p_session })   // → [{ link_id, link_name }] or error SESSION_INVALID
rpc("close_sales_session", { p_session })
rpc("search_customers_for_link", { p_session, p_q })
  // → up to 5 [{ customer_id, name, phone_masked: "0803 *** 6666", paid_orders, last_order_at }]; q ≥ 3 chars
rpc("record_link_sale", { p_session, p_items, p_payment_method, p_fulfilment, p_customer, p_delivery_zone_id, p_note })
  // → [{ order_id, order_number, payment_reference }]
  // Always list price (any unit_price_kobo → PRICE_OVERRIDE_NOT_ALLOWED), discount 0, sold now,
  // delivery fee = zone fee (BAD_DELIVERY_ZONE if inactive). order_events actor_email "Sales link: <name>".
```

Logo: `src/assets/jasda-logo.png` (gold on transparent, 480×197; for pdf-lib) and `jasda-logo.webp` (web).

---

## A. Record a sale: new order + customer picker (`/admin/sales/new`)
Extract the form into **`src/components/sales/SaleForm.tsx`** with `mode: "admin" | "link"` so `/sell` (§C) reuses it. Steps, each a `Panel`:

**1. Customer**: segmented: **Existing customer · New customer · Walk-in** (default Existing).
- *Existing*: search box (name, phone or email; debounce 300 ms; ≥3 chars) → result list → tap to pick → compact card (name, phone, email, last delivery address) + "Change". Sends `customer_id`.
  - admin: new `searchCustomers(admin, q)` in `src/server/admin-sales.ts` → up to 8 rows from `customer_summary` (+ last non-null `address/city` from that customer's latest order). Requires `sales.record`.
  - link: `search_customers_for_link` (masked phone, no email/address).
- *New*: first name, last name, phone (**required** for New), email (optional).
- *Walk-in*: no fields; consent boxes in step 5 hidden.
- Same panel: **Customer took it / We'll deliver**. When delivering: zone select (fee), address + city (prefilled from the picked customer's last address in admin mode; editable).
- Replace the current "Returning customer" hint with this picker (keep `lookupCustomer` only if still used).

**2. Items**: an **"Add item" dropdown** (shadcn `Select` or a Popover list, grouped by product: `Size · ₦price · N in stock`; out of stock disabled; already-added variants hidden) → lines with qty stepper (max = stock), line total, remove. Unit price editable only when `mode === "admin"` and `products.edit`.

**3. Payment**: Cash / Transfer / POS / Other.

**4. More**: note; discount (admin + `products.edit` only); date/time (admin only).

**5. Customer insights (optional)**: existing `CustomerInsights`, open by default.

Sticky summary + **Record sale** (single submit), unchanged. Server: add optional `customerId` (uuid) to `saleInput` → `p_customer.customer_id`; map `CUSTOMER_NOT_FOUND` → "That customer no longer exists. Search again."

## B. Branded receipt: page + PDF + image
### B1. Receipt page `/r/$reference` (public; the reference is unguessable)
`src/routes/r.$reference.tsx`, **not** in `SiteLayout`: a centred receipt card on `cream`, mobile-first, `noindex` + `<meta name="referrer" content="no-referrer">`. Loader: server fn calling `getReceiptData` (already `successful`-only; else 404 page "Receipt not found").

Card design (square corners, hairlines, tokens only):
```
┌──────────────────────────────────────────┐
│ ███ ink band ███  [JASDA logo, gold]     │
│                       RECEIPT  (Anton)   │
├──────────────────────────────────────────┤
│ [PAID] gold stamp      10 Dec 2026, 14:02 │
│ Receipt no.  JAS-1012                     │
│ Paid via     Cash / Paystack (card)       │
│ Sold to      Chika · 0803 555 6666        │
│ Deliver to   1 Test Rd, Jos (Jos North)   │  ← only if address
├──────────────────────────────────────────┤
│ ITEM              QTY   PRICE     AMOUNT  │
│ SheaCoco  SheaCoco  1   ₦7,000    ₦7,000  │
├──────────────────────────────────────────┤
│ Subtotal / Delivery / Discount            │
│ TOTAL                         ₦9,000 bold │
├──────────────────────────────────────────┤
│ Thank you for choosing JASDA.  (serif)    │
│ JASDA Stores · Jos, Plateau State         │
│ WhatsApp +234 817 091 7228                │
│ jasda-stors.vercel.app  (SITE_URL host)   │
└──────────────────────────────────────────┘
[Download PDF]  [Save as image]  [Share on WhatsApp]
```
- **Download PDF** → `/api/receipt/<ref>` (existing route).
- **Save as image**: add dependency **`html-to-image`** (allowed for this task). `await document.fonts.ready; toPng(cardRef, { pixelRatio: 2, backgroundColor: "#faf8f3" })` → download `JAS-1012-receipt.png`. If `navigator.canShare?.({ files })`, offer native share of the PNG (works well on phones). Hide the buttons from the captured node.
- **Share on WhatsApp**: `https://wa.me/?text=` + "Your JASDA receipt JAS-1012: <SITE_URL>/r/<ref>" (or to the customer's number when known, `234…` form).
- No business email on the receipt yet (pending from owner).

### B2. PDF redesign (`src/server/receipt.ts`)
Match B1: ink header band with the **PNG logo** embedded (`pdf.embedPng`, read the asset with `import logoUrl from "@/assets/jasda-logo.png?url"` + fetch, or `fs.readFile` via a path that works in the Vercel bundle; **verify in `npm run build` + the deployed-style preview**, since the receipt route runs on Vercel), "RECEIPT", PAID stamp, same fields and footer. Keep `NGN` (standard fonts can't draw ₦), keep the "Verify this receipt" link but point it to `/r/<ref>`. Null-safe as today.

### B3. Use the new page everywhere
- Sale success screen (admin and link): primary buttons **View receipt** (`/r/<ref>`), **Download PDF**, **Save as image** (can link to `/r/<ref>?save=1`, which auto-triggers capture after load), **Share on WhatsApp**, **Record another sale**.
- `/checkout/verify` success: add "View receipt" → `/r/<ref>` next to the existing download.
- Admin order detail: "Receipt" opens `/r/<ref>`.

## C. Sales link (no login, secret link + PIN)
### C1. Admin: `/admin/sales-links` (nav item "Sales links", icon `Link2`, **owner/admin only**)
Add permission `"saleslinks.manage": ["owner", "admin"]` to `PERMISSIONS`. Server `src/server/admin-sales-links.ts`, client `src/lib/admin/sales-links.ts`.
- List: name, status (Active / Disabled / Locked until HH:MM), created, last used, sales count (`orders where sales_link_id`).
- **Create**: name (e.g. "Market stall"), PIN + confirm PIN (6 digits) → show **once**: the full URL `<SITE_URL or origin>/sell/<token>`, copy button, "Send to my WhatsApp" link, and the hint "Open this on your phone and tap Share → Add to Home Screen. We can't show this link again. If it's lost, create a new one and disable the old one." Never log or store the raw token anywhere else.
- **Change PIN**, **Disable / Enable** (confirm dialogs).
- Never return `token_hash`/`pin_hash` to the client.

### C2. Public: `/sell/$token`
`src/routes/sell.$token.tsx`, minimal layout (logo, no site nav/footer), `noindex`, `<meta name="referrer" content="no-referrer">`. Never linked from the public site.
- **Server** `src/server/sell.ts` + client fns `src/lib/sell.ts` (no `adminMiddleware`; CSRF middleware still applies globally):
  - `unlockSell({ token, pin })` → `open_sales_session`. On `ok` set cookie **`jasda_sell`** = session_token: `httpOnly`, `secure` in production, `sameSite: "strict"`, `path: "/"`, `maxAge: 12h` (use `setCookie` from `@tanstack/react-start/server`). Return `{status, linkName, until}`. Validate pin `^\d{6}$`, token `^[0-9a-f]{48}$` with zod first.
  - `getSellSession()` → `sales_session_link(cookie)`; returns `{linkName}` or `{locked:false, active:false}`.
  - `getSellFormData()`: session check first, then the same product/zone data as admin `getSaleFormData` (no cost).
  - `searchSellCustomers({q})` → `search_customers_for_link(cookie, q)`.
  - `recordSellSale(input)` → `record_link_sale(cookie, …)`; same zod as admin minus price/discount/date. Map `SESSION_INVALID` → `{ ok:false, expired:true }` (UI returns to the PIN screen, form state kept in memory so nothing typed is lost), `PRICE_OVERRIDE_NOT_ALLOWED`, `BAD_DELIVERY_ZONE`, plus all manual-sale errors.
  - `lockSell()` → `close_sales_session` + delete cookie.
- **UI**:
  - No session → PIN screen: big 6-box numeric input (`inputMode="numeric"`, `autoComplete="off"`), "Unlock". Messages: invalid → "This sales link is not active. Ask the owner for a new one."; bad_pin → "Wrong PIN. Try again."; locked → "Too many wrong tries. Try again after HH:MM."
  - Session → header "Recording as **Market stall**" + **Lock** button, then `<SaleForm mode="link" />`, then the success screen (B3).

### C3. Show it in the admin
- Orders list/detail: "Recorded via **Sales link: Market stall**" when `sales_link_id` (join `sales_links.name` server-side).
- Orders filter: optional "Recorded by" includes sales links. (Nice to have.)

## Acceptance checks
Create test data only through a **test sales link named "TEST – delete"**, then disable it. Note the order numbers you create in your summary so the owner can cancel them (cancel restocks).
- [ ] Admin sale: Existing → search "chi"/phone → pick → Items dropdown → Cash → Record → `customer_id` reused (no duplicate customer).
- [ ] Admin sale: New customer without phone → blocked in UI; Walk-in → no customer row.
- [ ] `/r/<ref>` renders for a paid online and a manual order; 404 for unknown/unpaid. Save as image downloads a crisp PNG (logo visible, ₦ symbols correct). PDF shows the logo and works **on the deployed build** (`npm run build` and check the receipt route from `.vercel/output` or a preview deploy).
- [ ] Sales link: create → URL shown once → open in a private window → wrong PIN ×5 → locked message with time → (owner disables lock by Change PIN) → correct PIN → record sale → receipt.
- [ ] Link mode: no price edit, no discount, no date; crafted request with `unit_price_kobo` → error; customer search shows masked phones only; after **Change PIN** or **Disable**, the next action returns to the PIN screen.
- [ ] Cookie flags: httpOnly, SameSite=Strict, Secure on https. `/sell/<random 48 hex>` → "not active".
- [ ] Staff can't see Sales links (nav + server 403).
- [ ] tsc clean, `npx eslint src scripts` clean, `npm run build` passes, 375px usable.
- [ ] Update `CLAUDE.md` (directory map, sales link security model, receipt page).
