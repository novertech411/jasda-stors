# Phase 3: Customer insights + consent (checkout and Record a sale)

**Implementer:** Codex. **Architect:** Claude. Read `AGENTS.md` and `CLAUDE.md` first. Phase 2 and 2b are done.

## Goal
Collect, at online checkout **and** when the owner records a sale in the admin:
- how the customer heard about JASDA, what they will use the product for, whether it is their first purchase (all **optional**),
- two separate, **unticked**, optional consent boxes (marketing; replenishment reminders), stored with timestamps,
- recognise returning customers by **email or phone**,
- a privacy notice.

Keep checkout short and mobile-friendly. Email stays **required online** (Paystack needs it and the receipt is emailed); in the admin it stays optional.

## 0. Already done by Claude: migration `0011_customer_insights_consent.sql` (applied, tested)

**Answer values (use exactly these; labels in §1):**
- `heard_about`: `instagram | facebook | whatsapp | tiktok | referral | google | other`
- `intended_use`: `hair | skin | both | other`

**Schema**
| Object | Notes |
|---|---|
| `customers.email`, `last_name`, `phone` | now nullable; check `email or phone` present |
| `customers.phone_key` | generated: phone normalised to `234XXXXXXXXXX` (`public.normalize_ng_phone`) |
| `customers.heard_about` | **first** answer only (first touch, never overwritten) |
| `customers.self_reported_prior_purchase` | first answer only |
| `orders.heard_about`, `orders.intended_use`, `orders.self_reported_first_purchase` | per-order snapshot |
| `customer_consents` | append-only ledger: `customer_id, kind ('marketing'|'replenishment'), granted, source ('checkout'|'manual_sale'|'admin'|'customer_request'), order_id, notice_version, recorded_by, created_at` |
| view `customer_summary` | per customer: contact, `heard_about`, `paid_orders`, `total_spent_kobo`, `first_order_at`, `last_order_at`, `online_orders`, `manual_orders`, `marketing_consent(_at)`, `replenishment_consent(_at)`. **service_role only** |

**RPCs (service_role only)**
```ts
db.rpc("resolve_customer", {
  p_email, p_phone, p_first_name, p_last_name,   // text | null
  p_heard_about,                                  // enum | null
  p_said_bought_before,                           // boolean | null  (= NOT "first purchase")
}) // → uuid | null. Email match first; else phone match (only onto a record without a different email); else create.
   // Errors: BAD_HEARD_ABOUT

db.rpc("record_consents", {
  p_customer_id, p_order_id,
  p_marketing, p_replenishment,   // true/false = set, null = no change. Writes a row only when the state changes.
  p_source,                       // 'checkout' | 'manual_sale' | 'admin' | 'customer_request'
  p_notice_version,               // PRIVACY_NOTICE_VERSION
  p_actor,                        // admin id or null
}) // → void
```
`record_manual_sale` (same signature as before) now accepts extra optional keys in `p_customer`:
`heard_about`, `intended_use`, `first_purchase` (bool), `consent_marketing` (bool), `consent_replenishment` (bool), `notice_version`. It creates/matches a customer when **either** email or phone is given, reuses the known name when none is typed, and records ticked consents. New errors: `BAD_HEARD_ABOUT`, `BAD_INTENDED_USE`.

**Rule: at checkout and in a sale, an unticked box = "no answer", send `null`/omit, never `false`.** Only the admin customer page (§4) records withdrawals (`false`).

## 1. Shared constants: `src/lib/customer-insights.ts` (client-safe)
```ts
export const PRIVACY_NOTICE_VERSION = "2026-12-10";
export const HEARD_ABOUT = [
  ["instagram","Instagram"],["facebook","Facebook"],["whatsapp","WhatsApp"],["tiktok","TikTok"],
  ["referral","Friend / Referral"],["google","Google Search"],["other","Other"],
] as const;
export const INTENDED_USE = [
  ["hair","Hair care"],["skin","Skincare"],["both","Both hair and skincare"],["other","Other"],
] as const;
// + zod enums built from these, and label lookup helpers
```
Consent box labels, verbatim:
- "I'd like to receive product updates, news and special offers from JASDA."
- "I'd like to receive occasional product replenishment reminders from JASDA."

## 2. Online checkout
**`src/lib/checkout.ts` `checkoutSchema`**: add optional `heardAbout` (enum), `intendedUse` (enum), `firstPurchase` (`"yes" | "no"` → boolean), `consentMarketing` (boolean, default false), `consentReplenishment` (boolean, default false). Existing fields unchanged.

**`src/server/orders.ts` `createOrderAndStartPayment`**: you may edit **only** the customer and order-insert part:
- Replace the `customers.upsert(...)` with `rpc("resolve_customer", { p_email: email, p_phone: input.phone, p_first_name, p_last_name, p_heard_about: input.heardAbout ?? null, p_said_bought_before: firstPurchase == null ? null : !firstPurchase })`.
- Add `heard_about`, `intended_use`, `self_reported_first_purchase` to the `orders` insert.
- After the order insert: `rpc("record_consents", { p_customer_id, p_order_id, p_marketing: input.consentMarketing ? true : null, p_replenishment: input.consentReplenishment ? true : null, p_source: "checkout", p_notice_version: PRIVACY_NOTICE_VERSION, p_actor: null })`. Consent doesn't depend on payment succeeding. A consent failure must **not** block the payment: log it and continue.
- Don't touch price/stock/Paystack/settle logic.

**`src/routes/checkout/index.tsx` UI**: below the address block, one compact section:
```
HELP US SERVE YOU BETTER  (optional)
How did you hear about JASDA?          [ select ▾ ]
What will you mainly use it for?       [ select ▾ ]
Is this your first purchase from JASDA? ( ) Yes, this is my first purchase  ( ) No, I've purchased before

[ ] I'd like to receive product updates, news and special offers from JASDA.
[ ] I'd like to receive occasional product replenishment reminders from JASDA.

We use your details to deliver your order and, only if you tick a box above, to contact you.
See our Privacy notice.            ← link to /privacy (opens in same tab is fine; cart persists)
```
- Selects default to an empty "Choose (optional)" option; radios start unselected; boxes unticked. Nothing here blocks checkout.
- Use the existing checkout field styles (labels `text-[11px] uppercase tracking-[0.22em]`, hairline borders, square corners). Must fit 375px.
- Put the privacy sentence near the Pay button too if the layout keeps the section far from it.

## 3. Admin: Record a sale (`/admin/sales/new`)
In the Customer step (both "Customer took it" and "We'll deliver"), add the same three optional questions + the two unticked consent boxes, under the name/phone/email fields, in a collapsible "Customer insights (optional)" block that is **open by default** (the owner wants this data).
- Consent boxes only enabled when a phone or email is entered (hint: "Add a phone or email to save consent"). Ask the owner/staff to tick only if the customer actually agreed; show that hint in small text.
- When a phone or email is typed, show "Returning customer: <name>, N orders" if found: add `lookupCustomer(admin, {phone?, email?})` in `src/server/admin-sales.ts` (read from `customer_summary`: match `email` (lower-cased) or `phone_key`. To get the key for the typed phone, call `db.rpc("normalize_ng_phone", { p: phone })`, so the rule lives only in SQL). Debounce 400 ms. Show nothing on no match. Requires `sales.record`; return only name, paid_orders, last_order_at (no spend totals unless `sales.view`).
- Extend the zod input + RPC call with the new `p_customer` keys, `notice_version: PRIVACY_NOTICE_VERSION`. Map `BAD_HEARD_ABOUT` / `BAD_INTENDED_USE` to friendly text.

## 4. Admin: Customers (new, small)
Nav item **Customers** (icon `Users`), permission `orders.view`. Routes:
- `/admin/customers`: list from `customer_summary` (server: `src/server/admin-customers.ts`, client fns `src/lib/admin/customers.ts`). Search name/email/phone (normalise phone input), filters: heard_about, "Agreed to offers", "Agreed to reminders", "Returning (2+ orders)". Columns: name, phone, email, orders, last order, heard about, consent chips. **Total spent only with `sales.view`.** 25 per page. Mobile: cards.
- `/admin/customers/$id`: contact, answers, orders list (link to order), consent history (ledger rows with date, source, version), and buttons **"Customer agreed to offers / reminders"** and **"Customer asked to stop offers / reminders"** → `record_consents` with `true`/`false`, source `customer_request` (when stopping) or `admin`, `p_actor: admin.id`. Confirm dialog for each.
- Order detail (`/admin/orders/$id`): show the three answers + "First order ✓" (computed: no earlier successful order for this customer) in the customer panel.

## 5. Privacy notice: `/privacy`
New route `src/routes/privacy.tsx` in `SiteLayout`, styled like the rest (Anton heading, readable `max-w-2xl` body). Point the footer "Privacy Policy" link (`src/components/jasda/Footer.tsx`, currently `href="#"`) to `/privacy`. Use this text; **keep the `[OWNER TO CONFIRM …]` marker visible** (highlighted) so the owner fills it before go-live:

> **Privacy notice**. Last updated 10 December 2026 (version 2026-12-10)
>
> JASDA Stores (Jos, Plateau State, Nigeria) collects the details you give us when you order: your name, phone number, email, delivery address and city/state, what you bought and how much you paid. We use them to process and deliver your order, send your receipt, and contact you about that order.
>
> **Optional questions.** How you heard about us, what you plan to use the product for and whether you've bought before help us understand our customers and improve our products. You can skip them.
>
> **Marketing and reminders.** We only send product news, offers or replenishment reminders if you tick the matching box. Each choice is recorded separately with the date. You can stop at any time by messaging us on WhatsApp (+234 817 091 7228) or [OWNER TO CONFIRM: business email].
>
> **Payments.** Card and bank payments are processed by Paystack. We never see or store your card details.
>
> **Who else sees your data.** Our website and database are hosted by service providers (Vercel and Supabase) who store it on our behalf. We do not sell your data.
>
> **How long we keep it.** Order and payment records are kept for 6 years, for accounting and tax purposes. Marketing preferences are kept until you change them.
>
> **Your rights.** Under the Nigeria Data Protection Act 2023 you can ask to see, correct or delete your data, or withdraw consent. Contact us on WhatsApp or email above.

## Acceptance checks (use a test order; delete nothing live)
- [ ] Checkout with all optional fields empty and boxes unticked → payment starts as before; no consent rows.
- [ ] Checkout with answers + both boxes ticked → order row has `heard_about/intended_use/self_reported_first_purchase`; customer has `heard_about`; 2 consent rows (`source checkout`, version `2026-12-10`).
- [ ] Second checkout, same email, different answers → `customers.heard_about` unchanged (first touch), new order has the new answers, no duplicate consent rows.
- [ ] Record a sale with only a phone `0803…`, then another with `+234 803…` → one customer, "Returning customer" hint shown the second time.
- [ ] Customer page: "asked to stop offers" → `marketing_consent` false in the list; ledger shows both rows.
- [ ] Staff: can see Customers (no total spent), can record a sale with answers.
- [ ] `/privacy` reachable from the footer and checkout; `[OWNER TO CONFIRM: business email]` marker visible (retention is confirmed: 6 years).
- [ ] Anon cannot read `customer_summary` / `customer_consents` (curl with publishable key → 401/42501).
- [ ] Paystack test payment still settles and the receipt is unchanged.
- [ ] tsc clean (except known vite.config.ts error), eslint clean on changed files, 375px usable.
- [ ] Update `CLAUDE.md` directory map + data model table (customers, consents, customer_summary).
