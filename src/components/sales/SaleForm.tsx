import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import { Panel } from "@/components/admin/AdminShell";
import {
  actionClass,
  Feedback,
  Field,
  fieldClass,
  secondaryClass,
} from "@/components/admin/Fields";
import { Spinner } from "@/components/admin/States";
import { CustomerInsights } from "@/components/CustomerInsights";
import { readInsights } from "@/lib/customer-insights";
import { localDateTime } from "@/lib/admin/date-input";
import { koboToInput, parseNairaToKobo } from "@/lib/admin/money-input";
import { manualPaymentLabels, saleInput } from "@/lib/admin/operations-input";
import { formatNaira } from "@/lib/money";

export type SaleData = {
  variants: {
    id: string;
    name: string;
    stock: number;
    price_kobo: number;
    product: { name: string };
  }[];
  zones: { id: string; name: string; fee_kobo: number }[];
};
export type SaleCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
};
export type SaleDraft = z.output<typeof saleInput>;
export type RecordedSale = {
  orderId: string;
  orderNumber: string;
  reference: string;
  siteUrl?: string;
};
type SaleResult =
  { ok: true; data: RecordedSale } | { ok: false; message: string } | { ok: false; expired: true };
type CustomerMode = "existing" | "new" | "walk-in";
type Method = keyof typeof manualPaymentLabels;
type Line = { id: string; quantity: number; price: string };

export function SaleForm({
  mode,
  data,
  allowPricing = false,
  enabled = true,
  search,
  record,
  onRecorded,
  onExpired,
}: {
  mode: "admin" | "link";
  data: SaleData;
  allowPricing?: boolean;
  enabled?: boolean;
  search: (q: string) => Promise<SaleCustomer[] | null>;
  record: (input: SaleDraft) => Promise<SaleResult>;
  onRecorded: (sale: RecordedSale, phone?: string) => void;
  onExpired: () => void;
}) {
  const admin = mode === "admin";
  const canPrice = admin && allowPricing;
  const { variants, zones } = data;
  const [customerMode, setCustomerMode] = useState<CustomerMode>("existing");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<SaleCustomer | null>(null);
  const [matches, setMatches] = useState<{
    query: string;
    rows: SaleCustomer[];
    error?: string;
  } | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [method, setMethod] = useState<Method>("cash");
  const [fulfilment, setFulfilment] = useState<"collected" | "to_deliver">("collected");
  const [zoneId, setZoneId] = useState("");
  const [fee, setFee] = useState("0");
  const [discount, setDiscount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const delivering = fulfilment === "to_deliver";
  const q = query.trim();
  const chosen = new Set(lines.map((line) => line.id));
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  const priced = lines.map((line) => {
    const variant = byId.get(line.id);
    return {
      ...line,
      variant,
      kobo: canPrice ? parseNairaToKobo(line.price) : (variant?.price_kobo ?? null),
    };
  });
  const groups = new Map<string, SaleData["variants"]>();
  for (const variant of variants) {
    if (chosen.has(variant.id)) continue;
    const group = groups.get(variant.product.name) ?? [];
    group.push(variant);
    groups.set(variant.product.name, group);
  }
  const subtotal = priced.reduce((sum, line) => sum + (line.kobo ?? 0) * line.quantity, 0);
  const deliveryFee = delivering
    ? admin
      ? parseNairaToKobo(fee)
      : (zones.find((zone) => zone.id === zoneId)?.fee_kobo ?? 0)
    : 0;
  const discountKobo = canPrice && discount.trim() ? parseNairaToKobo(discount) : 0;
  const total = subtotal + (deliveryFee ?? 0) - (discountKobo ?? 0);

  useEffect(() => {
    if (!enabled || customerMode !== "existing" || picked || q.length < 3) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void search(q)
        .then((rows) => {
          if (!current) return;
          if (rows === null) onExpired();
          else setMatches({ query: q, rows });
        })
        .catch(() => {
          if (current)
            setMatches({ query: q, rows: [], error: "Could not search customers. Try again." });
        });
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [q, picked, customerMode, enabled, search, onExpired]);

  function updateLine(id: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }
  function pick(customer: SaleCustomer | null) {
    setPicked(customer);
    setAddress(admin ? (customer?.address ?? "") : "");
    setCity(admin ? (customer?.city ?? "") : "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || submitting.current) return;
    setError("");
    if (customerMode === "existing" && !picked)
      return setError("Pick a customer, or choose New customer or Walk-in.");
    if (!lines.length) return setError("Add at least one item.");
    if (priced.some((line) => !line.variant || line.quantity > line.variant.stock))
      return setError("Stock changed. Check the quantities before recording the sale.");
    if (
      deliveryFee === null ||
      discountKobo === null ||
      priced.some((line) => line.kobo === null || line.kobo <= 0)
    )
      return setError("Check the prices, delivery fee and discount.");
    if (total <= 0) return setError("The total must be greater than zero.");
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim() || undefined;
    const answers = readInsights(form);
    if (customerMode === "new" && !read("phone"))
      return setError("Enter a phone number for the new customer.");
    if (delivering && (!zoneId || !address.trim() || !city.trim()))
      return setError("Enter the delivery zone, address and city.");
    const customer = {
      first_name: read("first_name"),
      last_name: read("last_name"),
      phone: read("phone"),
      email: read("email"),
      address: delivering ? address.trim() : undefined,
      city: delivering ? city.trim() : undefined,
      heard_about: answers.heardAbout,
      intended_use: answers.intendedUse,
      first_purchase: answers.firstPurchase == null ? undefined : answers.firstPurchase === "yes",
      consent_marketing: answers.consentMarketing ? true : undefined,
      consent_replenishment: answers.consentReplenishment ? true : undefined,
    };
    const sold = read("soldAt");
    const parsed = saleInput.safeParse({
      items: priced.map((line) => ({
        variantId: line.id,
        quantity: line.quantity,
        unitPriceKobo: canPrice && line.kobo !== line.variant?.price_kobo ? line.kobo : undefined,
      })),
      paymentMethod: method,
      fulfilment,
      customerId: customerMode === "existing" ? picked?.id : undefined,
      customer: Object.values(customer).some((value) => value !== undefined) ? customer : undefined,
      deliveryZoneId: delivering ? zoneId : undefined,
      deliveryFeeKobo: deliveryFee,
      discountKobo,
      soldAt: sold ? new Date(sold).toISOString() : undefined,
      note: read("note"),
    });
    if (!parsed.success)
      return setError(
        "Check the customer details and sale amounts. Use a valid phone number and email.",
      );
    submitting.current = true;
    setBusy(true);
    let recorded = false;
    try {
      const result = await record(parsed.data);
      if (!result.ok) {
        if ("expired" in result) onExpired();
        else setError(result.message);
        return;
      }
      recorded = true;
      onRecorded(
        result.data,
        customer.phone || (admin && picked ? (picked.phone ?? undefined) : undefined),
      );
    } catch {
      setError("Could not confirm the sale. Check Orders before recording it again.");
    } finally {
      if (!recorded) submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy || !enabled} className="grid min-w-0 gap-4">
        <Panel title="Customer">
          <Choice<CustomerMode>
            label="Customer type"
            value={customerMode}
            options={[
              ["existing", "Existing customer"],
              ["new", "New customer"],
              ["walk-in", "Walk-in"],
            ]}
            change={(value) => {
              setCustomerMode(value);
              pick(null);
              setPhone("");
              setError("");
            }}
          />
          {customerMode === "existing" &&
            (picked ? (
              <div className="mt-4 grid gap-2 border border-hairline p-3 text-sm">
                <strong className="break-words">{picked.name}</strong>
                {[
                  picked.phone,
                  picked.email,
                  [picked.address, picked.city].filter(Boolean).join(", "),
                ]
                  .filter(Boolean)
                  .map((value, index) => (
                    <p key={index} className="break-words text-subtle">
                      {value}
                    </p>
                  ))}
                <button
                  type="button"
                  className={secondaryClass + " w-fit"}
                  onClick={() => pick(null)}
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="mt-4 grid gap-2">
                <Field label={admin ? "Find by name, phone or email" : "Find by name or phone"}>
                  <input
                    type="search"
                    className={fieldClass}
                    value={query}
                    maxLength={120}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </Field>
                {q.length >= 3 && matches?.query === q && (
                  <>
                    <Feedback error={matches.error} />
                    {!matches.error &&
                      (matches.rows.length ? (
                        <ul className="divide-y divide-hairline border border-hairline">
                          {matches.rows.map((customer) => (
                            <li key={customer.id}>
                              <button
                                type="button"
                                className="w-full break-words px-3 py-2 text-left text-sm hover:bg-sand"
                                onClick={() => pick(customer)}
                              >
                                <strong>{customer.name}</strong>
                                {customer.phone && <> · {customer.phone}</>}
                                {customer.email && <> · {customer.email}</>}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-subtle">No matching customers.</p>
                      ))}
                  </>
                )}
              </div>
            ))}
          {customerMode === "new" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="First name">
                <input name="first_name" className={fieldClass} maxLength={120} />
              </Field>
              <Field label="Last name">
                <input name="last_name" className={fieldClass} maxLength={120} />
              </Field>
              <Field label="Phone (required)">
                <input
                  name="phone"
                  type="tel"
                  className={fieldClass}
                  required
                  maxLength={20}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </Field>
              <Field label="Email (optional)">
                <input name="email" type="email" className={fieldClass} maxLength={254} />
              </Field>
            </div>
          )}
          <div className="mt-4 border-t border-hairline pt-4">
            <Choice
              label="Fulfilment"
              value={fulfilment}
              options={[
                ["collected", "Customer took it"],
                ["to_deliver", "We’ll deliver"],
              ]}
              change={setFulfilment}
            />
            {delivering && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Delivery zone">
                  <select
                    required
                    className={fieldClass}
                    value={zoneId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setZoneId(id);
                      setFee(koboToInput(zones.find((zone) => zone.id === id)?.fee_kobo ?? 0));
                    }}
                  >
                    <option value="">Choose a zone</option>
                    {zones.map((zone) => (
                      <option value={zone.id} key={zone.id}>
                        {zone.name} · {formatNaira(zone.fee_kobo)}
                      </option>
                    ))}
                  </select>
                </Field>
                {admin && (
                  <Field label="Delivery fee (₦)">
                    <input
                      className={fieldClass}
                      inputMode="decimal"
                      value={fee}
                      required
                      onChange={(event) => setFee(event.target.value)}
                    />
                  </Field>
                )}
                <Field label="Delivery address">
                  <textarea
                    className={fieldClass}
                    value={address}
                    required
                    maxLength={350}
                    onChange={(event) => setAddress(event.target.value)}
                  />
                </Field>
                <Field label="City">
                  <input
                    className={fieldClass}
                    value={city}
                    required
                    maxLength={120}
                    onChange={(event) => setCity(event.target.value)}
                  />
                </Field>
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Items">
          <Field label="Add item">
            <select
              className={fieldClass}
              value=""
              disabled={lines.length >= 50}
              onChange={(event) => {
                const variant = byId.get(event.target.value);
                if (variant && variant.stock > 0)
                  setLines((current) =>
                    current.some((line) => line.id === variant.id)
                      ? current
                      : [
                          ...current,
                          { id: variant.id, quantity: 1, price: koboToInput(variant.price_kobo) },
                        ],
                  );
              }}
            >
              <option value="">Choose an item</option>
              {[...groups].map(([name, options]) => (
                <optgroup key={name} label={name}>
                  {options.map((variant) => (
                    <option key={variant.id} value={variant.id} disabled={!variant.stock}>
                      {variant.name} · {formatNaira(variant.price_kobo)} · {variant.stock} in stock
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <div className="mt-3 grid gap-3">
            {priced.map((line) => (
              <div className="grid gap-3 border border-hairline p-3 sm:grid-cols-2" key={line.id}>
                <div className="flex flex-wrap justify-between gap-2 sm:col-span-2">
                  <strong className="break-words">
                    {line.variant
                      ? `${line.variant.product.name} · ${line.variant.name}`
                      : "Item no longer available"}
                  </strong>
                  <button
                    type="button"
                    className="text-sm text-red-800 underline"
                    onClick={() =>
                      setLines((current) => current.filter((item) => item.id !== line.id))
                    }
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-1 text-sm">
                  <span className="font-medium">Quantity</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className={secondaryClass}
                      aria-label="Decrease quantity"
                      disabled={line.quantity <= 1}
                      onClick={() => updateLine(line.id, { quantity: line.quantity - 1 })}
                    >
                      −
                    </button>
                    <output className="min-w-8 text-center tabular-nums">{line.quantity}</output>
                    <button
                      type="button"
                      className={secondaryClass}
                      aria-label="Increase quantity"
                      disabled={line.quantity >= Math.min(line.variant?.stock ?? 0, 10000)}
                      onClick={() => updateLine(line.id, { quantity: line.quantity + 1 })}
                    >
                      +
                    </button>
                  </div>
                </div>
                {canPrice && (
                  <Field label="Unit price (₦)">
                    <input
                      required
                      inputMode="decimal"
                      className={fieldClass}
                      value={line.price}
                      onChange={(event) => updateLine(line.id, { price: event.target.value })}
                    />
                  </Field>
                )}
                <p className="text-sm font-semibold sm:col-span-2">
                  Line total {line.kobo === null ? "—" : formatNaira(line.kobo * line.quantity)}
                </p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Payment">
          <Choice<Method>
            label="Payment method"
            value={method}
            options={[
              ["cash", "Cash"],
              ["bank_transfer", "Transfer"],
              ["pos", "POS"],
              ["other", "Other"],
            ]}
            change={setMethod}
          />
        </Panel>
        <Panel title="More" className="grid gap-3 sm:grid-cols-2">
          <Field label="Note">
            <textarea name="note" className={fieldClass} maxLength={500} />
          </Field>
          {canPrice && (
            <Field label="Discount (₦)">
              <input
                className={fieldClass}
                inputMode="decimal"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
            </Field>
          )}
          {admin && (
            <Field label="Sold at">
              <input
                name="soldAt"
                type="datetime-local"
                className={fieldClass}
                defaultValue={localDateTime()}
              />
            </Field>
          )}
        </Panel>
        <Panel>
          <details open>
            <summary className="cursor-pointer text-sm font-semibold">
              Customer insights (optional)
            </summary>
            <div className="mt-3">
              <CustomerInsights
                inAdmin
                showConsent={customerMode !== "walk-in"}
                canConsent={Boolean(picked || phone.trim())}
              />
            </div>
          </details>
        </Panel>
      </fieldset>
      <div className="sticky bottom-0 z-10 mt-4 grid gap-2 border border-hairline bg-cream p-3 shadow-sm">
        <Feedback error={error} />
        <dl className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatNaira(subtotal)}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{deliveryFee === null ? "—" : formatNaira(deliveryFee)}</dd>
          </div>
          {canPrice && (
            <div>
              <dt>Discount</dt>
              <dd>{discountKobo === null ? "—" : formatNaira(discountKobo)}</dd>
            </div>
          )}
          <div>
            <dt className="font-semibold">Total</dt>
            <dd className="font-bold">{formatNaira(total)}</dd>
          </div>
        </dl>
        <button className={actionClass} disabled={busy || !enabled || !lines.length}>
          {busy && <Spinner />} Record sale
        </button>
      </div>
    </form>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: T;
  options: [T, ReactNode][];
  change: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          className={option === value ? actionClass : secondaryClass}
          onClick={() => change(option)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
