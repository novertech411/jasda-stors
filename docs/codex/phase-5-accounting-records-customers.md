# Phase 5: Accounting (Records + Customers)

**Implementer:** Codex. **Architect:** Claude. Read `AGENTS.md` and `CLAUDE.md` first. Phases 2–4 are done and live on https://www.jasda.ng.

## Owner decisions (2026-12-12)
- **Accounting** = one admin menu with two tabs: **Records** (every sale, website + in person: when, who, what product, size, units, price, amount, where) and **Customers** (list with how many times they bought, how much, when, contact).
- Accounting is **owner/admin only** (`accounting.view`). Staff keep the customer search inside Record a sale.
- Expenses + profit are the **next** phase. Don't build them; cost is captured now (below) so profit can be computed later.

## 0. Already done by Claude: migration `0013_accounting_ledger.sql` (applied, tested)
- `order_items.unit_cost_kobo`: cost snapshotted by trigger when a line is inserted. Hidden from API roles (column grants).
- **`paid_orders`** view (service_role only): one row per order with `payment_status = 'successful'`:
  `order_id, order_number, sold_at, sold_on (date, Africa/Lagos), source (online|manual), recorded_via ('website'|'admin'|'sales_link'), payment_method (paystack|cash|bank_transfer|pos|other), payment_channel (paystack: card/bank/ussd/…), customer_id, customer_name, customer_phone, customer_email, delivery_zone_name, city, state, subtotal_kobo, delivery_fee_kobo, discount_kobo, total_kobo, fulfilment_status, sales_link_id, sales_link_name, recorded_by, heard_about, intended_use`
- **`sales_ledger`** view (service_role only): one row per product line of a paid order: all the order columns above **plus** `line_id, variant_id, product_id (null if variant deleted), product_name, variant_name, sku, quantity, unit_price_kobo, line_total_kobo, unit_cost_kobo, line_cost_kobo`.
- Refunded orders drop out automatically (`payment_status` becomes `refunded`).
- Always filter dates on **`sold_on`** (Lagos calendar day), never on raw UTC timestamps.

## A. Structure and permissions
- Route layout `src/routes/admin/accounting/route.tsx` with tabs **Records** (`/admin/accounting`) and **Customers** (`/admin/accounting/customers`, detail `/admin/accounting/customers/$id`). Tabs styled like the rest of the admin (uppercase tracking labels, gold underline for the active tab).
- **Move** the existing customers pages (`src/routes/admin/customers/*`) under accounting; make `/admin/customers` and `/admin/customers/$id` redirect to the new paths.
- `AdminShell` NAV: remove the top-level **Customers** item; set **Accounting** `ready: true`, `perm: "accounting.view"`.
- **Server:** every accounting and customers-page function requires `accounting.view` (change the customers server functions from `orders.view`). The sale-form customer search (`searchCustomers` / `lookupCustomer` in `admin-sales.ts`, `sales.record`) stays as is.
- Staff opening `/admin/accounting…` → friendly "Only the owner or an admin can see accounting." (server also returns 403).

## B. Records tab (`/admin/accounting`)
Server: `src/server/admin-accounting.ts`, client fns `src/lib/admin/accounting.ts`.

**Filters** (URL search params, so a view can be bookmarked/shared):
- `period`: `today | week | month | last_month | custom` (default `month`); `from`, `to` (YYYY-MM-DD) for custom. Week starts **Monday**. Compute "today" in **Africa/Lagos**.
- `channel`: `all | website | in_person` (in_person = `source = 'manual'`, incl. sales links) | `sales_link`.
- `method`: `all | paystack | cash | bank_transfer | pos | other`.
- `product`: `all` or a `product_name` (dropdown from distinct product names in the period).
- `q`: order number, customer name or phone (normalise phone with `rpc("normalize_ng_phone")` and match `customer_phone` digits too).
- `page` (50 lines per page).

**Totals strip** for the whole filtered set (not just the page):
```
PRODUCT SALES ₦142,500 · UNITS 23 · ORDERS 11 · DELIVERY FEES ₦8,000 · DISCOUNTS ₦0 · TOTAL RECEIVED ₦150,500
Website ₦98,000 (6)   In person ₦44,500 (5)      Card ₦98,000 · Cash ₦30,000 · Transfer ₦14,500 · POS ₦0
```
- Product sales / units / per-channel / per-method from `sales_ledger` (sum `line_total_kobo`, `quantity`).
- Orders, delivery fees, discounts, total received from `paid_orders` with the same date/channel/method/q filters. When a **product** filter is active, show only product sales + units + orders containing that product, and hide delivery/discount/total (they are order-level) with a small note.
- Implementation: page through the filtered rows in chunks of 1000 selecting only the needed columns and sum in TS (integers only). Fine at this business size; leave a comment that an RPC aggregate replaces this if volume grows.

**Top products** panel (for the filtered period): product + size, units, amount, share of product sales. Sorted by amount.

**Records table** (newest first), one row per line:
`Date/time (Lagos) · Order (link to /admin/orders/$id) · Channel (Website / In person / Sales link: <name>) · Paid by (Card/Bank/USSD for Paystack via payment_channel; Cash/Transfer/POS/Other) · Customer (name + phone, "Walk-in" if none; link to customer when customer_id) · Product · Size · Units · Price · Amount · Where (zone name, city; "Collected")`.
Mobile: cards, two lines each.
Empty state: "No sales in this period."

**Download CSV** button → server fn returns the **full filtered** line list (not just the page):
- Columns: `Date, Time, Order, Channel, Recorded via, Payment method, Payment channel, Customer, Phone, Email, Product, Size, SKU, Units, Unit price (NGN), Amount (NGN), Delivery zone, City, State`.
- Money as plain numbers with 2 decimals (`7000.00`), no ₦ symbol, so Excel/Sheets can sum them.
- UTF-8 with BOM; CRLF; quote every field; **prefix cells starting with `=`, `+`, `-`, `@` with `'`** (CSV formula injection).
- Filename `jasda-sales_<from>_to_<to>.csv`. Client builds a Blob and downloads it.
- Do **not** include cost columns yet.

## C. Customers tab (`/admin/accounting/customers`)
Reuse the existing customer list/detail, now under accounting:
- List columns: name, phone (tap to call) + WhatsApp button (`https://wa.me/234…`), email, **orders**, **total spent**, **first order**, **last order**, heard about, consent chips. Sort options: last order (default), total spent, orders, name. Filters already built stay (heard about, offers, reminders, returning 2+).
- Add **Download CSV** of the filtered customer list (same CSV rules; columns: Name, Phone, Email, Orders, Total spent (NGN), First order, Last order, Online orders, In-person orders, Heard about, Offers consent, Reminders consent).
- Detail page: add **Purchase history** from `sales_ledger` for that `customer_id`: date, order, product, size, units, amount, channel; with totals (orders, units, spent). Keep consent history and actions.

## Acceptance checks (read-only; no test sales needed)
- [ ] Current data (2 paid orders: JAS-1001 website/card ₦12,500, JAS-1015 in person/transfer ₦7,000): `period=custom&from=2026-11-01&to=2026-12-31` shows both lines, product sales ₦19,500, units 6, orders 2, total received = sum of their `total_kobo`.
- [ ] `channel=website` → only JAS-1001; `method=bank_transfer` → only JAS-1015; `product=…` hides order-level totals with the note.
- [ ] Pending/unpaid online orders never appear.
- [ ] Day boundaries are Lagos time (an order paid 23:30 WAT counts for that day).
- [ ] CSV opens in Excel/Google Sheets with correct columns and summable amounts; a customer named `=HYPERLINK(...)` is exported as text.
- [ ] Customers tab: orders/spent/first/last match `customer_summary`; purchase history lists the right lines; customer CSV downloads.
- [ ] `/admin/customers` redirects; nav shows Accounting, not Customers.
- [ ] Staff: no Accounting in nav; direct URL shows the friendly message; server fns return 403; Record a sale customer search still works for staff.
- [ ] tsc clean, `npx eslint src scripts` clean, `npm run build` passes, 375px usable.
- [ ] Update `CLAUDE.md` (directory map, data model: `paid_orders`, `sales_ledger`, `unit_cost_kobo`; roadmap: accounting records done, expenses/profit next).
