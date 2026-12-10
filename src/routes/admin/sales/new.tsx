import { CustomerInsights } from "@/components/CustomerInsights";
import { readInsights } from "@/lib/customer-insights";
import { customerLookupInput } from "@/lib/admin/customer-input";
import { localDateTime } from "@/lib/admin/date-input";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { PageHeader, Panel } from "@/components/admin/AdminShell";
import {
  actionClass,
  Feedback,
  Field,
  fieldClass,
  secondaryClass,
} from "@/components/admin/Fields";
import { AdminError, PageSkeleton, Spinner } from "@/components/admin/States";
import { koboToInput, parseNairaToKobo } from "@/lib/admin/money-input";
import { manualPaymentLabels, saleInput } from "@/lib/admin/operations-input";
import { getSaleFormData, lookupCustomer, recordManualSale } from "@/lib/admin/sales";
import { formatNaira } from "@/lib/money";
import { productImageUrl } from "@/lib/supabase";
import { getAdminOrder } from "@/lib/admin/orders";
import { whatsappNumber } from "@/lib/admin/order-display";

export const Route = createFileRoute("/admin/sales/new")({
  loader: () => getSaleFormData(),
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: RecordSale,
});

type Method = keyof typeof manualPaymentLabels;
type Line = { id: string; quantity: number; price: string };
type SaleResult = Extract<Awaited<ReturnType<typeof recordManualSale>>, { ok: true }>["data"];
type Success = SaleResult & { total: number | null; phone?: string };

function RecordSale() {
  const [success, setSuccess] = useState<Success | null>(null);
  const [formKey, setFormKey] = useState(0);
  const router = useRouter();
  if (success) {
    const url = new URL(success.receiptUrl + "?download=0", window.location.origin).href;
    const phone = success.phone ? whatsappNumber(success.phone) : "";
    return (
      <>
        <PageHeader title="Sale recorded" />
        <Panel className="grid gap-4">
          <div>
            <p className="text-sm text-subtle">{success.orderNumber}</p>
            {success.total !== null && (
              <p className="mt-1 font-display text-3xl">{formatNaira(success.total)}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <a className={actionClass} href={success.receiptUrl}>
              Download receipt
            </a>
            <a
              className={secondaryClass}
              href={success.receiptUrl + "?download=0"}
              target="_blank"
              rel="noreferrer"
            >
              View receipt
            </a>
            {phone && (
              <a
                className={secondaryClass}
                href={`https://wa.me/${phone}?text=${encodeURIComponent(url)}`}
                target="_blank"
                rel="noreferrer"
              >
                Share on WhatsApp
              </a>
            )}
            <Link
              className={secondaryClass}
              to="/admin/orders/$id"
              params={{ id: success.orderId }}
            >
              View order
            </Link>
            <button
              className={secondaryClass}
              type="button"
              onClick={async () => {
                await router.invalidate();
                setFormKey((key) => key + 1);
                setSuccess(null);
              }}
            >
              Record another sale
            </button>
          </div>
        </Panel>
      </>
    );
  }
  return <SaleForm key={formKey} onSuccess={setSuccess} />;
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

function SaleForm({ onSuccess }: { onSuccess: (success: Success) => void }) {
  const { variants, zones } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const canPrice = me.permissions.includes("products.edit");
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  const [fulfilment, setFulfilment] = useState<"collected" | "to_deliver">("collected");
  const [zoneId, setZoneId] = useState("");
  const [fee, setFee] = useState("0");
  const [discount, setDiscount] = useState("");
  const [error, setError] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const contactKey = JSON.stringify([phone, email]);
  const [match, setMatch] = useState<{
    key: string;
    customer: Awaited<ReturnType<typeof lookupCustomer>>;
  }>();
  const returning = match?.key === contactKey ? match.customer : null;
  useEffect(() => {
    const phoneResult = customerLookupInput.shape.phone.safeParse(phone);
    const emailResult = customerLookupInput.shape.email.safeParse(email);
    const data = { phone: phoneResult.data, email: emailResult.data };
    if (!data.phone && !data.email) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void lookupCustomer({ data })
        .then((customer) => {
          if (current) setMatch({ key: contactKey, customer });
        })
        .catch(() => {
          if (current) setMatch({ key: contactKey, customer: null });
        });
    }, 400);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [phone, email, contactKey]);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const delivering = fulfilment === "to_deliver";
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  const priced = lines.map((line) => ({
    ...line,
    variant: byId.get(line.id),
    kobo: parseNairaToKobo(line.price),
  }));
  const subtotal = priced.reduce((sum, line) => sum + (line.kobo ?? 0) * line.quantity, 0);
  const deliveryFee = delivering ? parseNairaToKobo(fee) : 0;
  const discountKobo = canPrice && discount.trim() ? parseNairaToKobo(discount) : 0;
  const total = subtotal + (deliveryFee ?? 0) - (discountKobo ?? 0);

  function updateLine(id: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    if (!lines.length) return setError("Add at least one item.");
    if (
      deliveryFee === null ||
      discountKobo === null ||
      priced.some((line) => line.kobo === null || line.kobo === 0)
    )
      return setError("Enter valid naira amounts and a positive price for each item.");
    if (total <= 0) return setError("The total must be greater than zero.");
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim() || undefined;
    const answers = readInsights(form);
    const customer = {
      heard_about: answers.heardAbout,
      intended_use: answers.intendedUse,
      first_purchase: answers.firstPurchase == null ? undefined : answers.firstPurchase === "yes",
      consent_marketing: answers.consentMarketing ? true : undefined,
      consent_replenishment: answers.consentReplenishment ? true : undefined,
      first_name: read("first_name"),
      last_name: read("last_name"),
      phone: read("phone"),
      email: read("email"),
      address: delivering ? read("address") : undefined,
      city: delivering ? read("city") : undefined,
      state: delivering ? read("state") : undefined,
    };
    if (
      delivering &&
      ((!customer.first_name && !returning) || !customer.phone || !customer.address)
    )
      return setError("Enter the customer’s name, phone and delivery address.");
    const sold = read("soldAt");
    const parsed = saleInput.safeParse({
      items: priced.map((line) => ({
        variantId: line.id,
        quantity: line.quantity,
        unitPriceKobo: canPrice && line.kobo !== line.variant?.price_kobo ? line.kobo : undefined,
      })),
      paymentMethod: method,
      fulfilment,
      customer: Object.values(customer).some((value) => value !== undefined) ? customer : undefined,
      deliveryZoneId: delivering ? zoneId || undefined : undefined,
      deliveryFeeKobo: deliveryFee,
      discountKobo,
      soldAt: sold ? new Date(sold).toISOString() : undefined,
      note: read("note"),
    });
    if (!parsed.success)
      return setError(
        "Check the quantities, amounts and customer details. Phone numbers may contain digits, spaces and +.",
      );
    submitting.current = true;
    setBusy(true);
    let recorded = false;
    try {
      const result = await recordManualSale({ data: parsed.data });
      if (!result.ok) return setError(result.message);
      recorded = true;
      const detail = await getAdminOrder({ data: { id: result.data.orderId } }).catch(() => null);
      onSuccess({ ...result.data, total: detail?.order.total_kobo ?? null, phone: customer.phone });
    } catch {
      setError("Could not confirm the sale. Check Orders before recording it again.");
    } finally {
      if (!recorded) submitting.current = false;
      setBusy(false);
    }
  }

  const matches = variants.filter((variant) =>
    `${variant.product.name} ${variant.name} ${variant.sku}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeader title="Record a sale" />
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <Panel title="Items">
            <Field label="Find a product">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Product, size or SKU"
                className={fieldClass}
              />
            </Field>
            <ul className="my-3 max-h-60 overflow-y-auto border border-hairline">
              {!matches.length && <li className="p-3 text-sm text-subtle">No matching sizes.</li>}
              {matches.map((variant) => {
                const chosen = lines.some((line) => line.id === variant.id);
                const image = variant.product.images[0];
                return (
                  <li key={variant.id} className="border-b border-hairline last:border-b-0">
                    <button
                      type="button"
                      disabled={variant.stock === 0 || chosen || lines.length >= 50}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-sand disabled:opacity-55"
                      onClick={() =>
                        setLines((current) =>
                          current.some((line) => line.id === variant.id) || current.length >= 50
                            ? current
                            : [
                                ...current,
                                {
                                  id: variant.id,
                                  quantity: 1,
                                  price: koboToInput(variant.price_kobo),
                                },
                              ],
                        )
                      }
                    >
                      {image && (
                        <img
                          src={productImageUrl(image.storage_path)}
                          alt={image.alt}
                          className="size-9 shrink-0 object-cover"
                        />
                      )}
                      <span className="min-w-0 flex-1 break-words">
                        {variant.product.name} · {variant.name}
                        <span className="block text-xs text-subtle">
                          {formatNaira(variant.price_kobo)} ·{" "}
                          {variant.stock ? `${variant.stock} left` : "Out of stock"}
                        </span>
                      </span>
                      <span>{chosen ? "Added" : variant.stock > 0 ? "Add" : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="grid gap-3">
              {priced.map((line) => {
                if (!line.variant) return null;
                const maximum = Math.min(line.variant.stock, 10000);
                return (
                  <div
                    key={line.id}
                    className="grid gap-3 border border-hairline p-3 sm:grid-cols-2"
                  >
                    <div className="flex flex-wrap justify-between gap-2 sm:col-span-2">
                      <strong className="min-w-0 break-words">
                        {line.variant.product.name} · {line.variant.name}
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
                          aria-label="Decrease quantity"
                          className={secondaryClass}
                          disabled={line.quantity <= 1}
                          onClick={() => updateLine(line.id, { quantity: line.quantity - 1 })}
                        >
                          −
                        </button>
                        <output className="min-w-8 text-center tabular-nums">
                          {line.quantity}
                        </output>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          className={secondaryClass}
                          disabled={line.quantity >= maximum}
                          onClick={() => updateLine(line.id, { quantity: line.quantity + 1 })}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    {canPrice ? (
                      <Field label="Unit price (₦)">
                        <input
                          required
                          inputMode="decimal"
                          value={line.price}
                          onChange={(e) => updateLine(line.id, { price: e.target.value })}
                          className={fieldClass}
                        />
                      </Field>
                    ) : (
                      <p className="self-end text-sm">
                        Unit price {formatNaira(line.variant.price_kobo)}
                      </p>
                    )}
                    <p className="text-sm font-semibold sm:col-span-2">
                      Line total {line.kobo === null ? "—" : formatNaira(line.kobo * line.quantity)}
                    </p>
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel title="Payment">
            <Choice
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
          <Panel title="Fulfilment">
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
                    onChange={(e) => {
                      const zone = zones.find((item) => item.id === e.target.value);
                      setZoneId(e.target.value);
                      setFee(koboToInput(zone?.fee_kobo ?? 0));
                    }}
                  >
                    <option value="">Choose a zone</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Delivery fee (₦)">
                  <input
                    inputMode="decimal"
                    required
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    className={fieldClass}
                  />
                </Field>
              </div>
            )}
          </Panel>
          <Panel title={delivering ? "Customer and delivery address" : "Customer (optional)"}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First name">
                <input
                  className={fieldClass}
                  name="first_name"
                  required={delivering && !returning}
                  maxLength={120}
                />
              </Field>
              <Field label="Last name">
                <input className={fieldClass} name="last_name" maxLength={120} />
              </Field>
              <Field label="Phone">
                <input
                  className={fieldClass}
                  type="tel"
                  name="phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required={delivering}
                  maxLength={20}
                />
              </Field>
              <Field label="Email">
                <input
                  className={fieldClass}
                  type="email"
                  name="email"
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              {delivering && (
                <>
                  <div className="sm:col-span-2">
                    <Field label="Address">
                      <textarea className={fieldClass} name="address" required maxLength={350} />
                    </Field>
                  </div>
                  <Field label="City">
                    <input className={fieldClass} name="city" maxLength={120} />
                  </Field>
                  <Field label="State">
                    <input className={fieldClass} name="state" maxLength={120} />
                  </Field>
                </>
              )}
            </div>
            {returning && (
              <p role="status" className="mt-3 text-sm text-ink">
                Returning customer:{" "}
                {[returning.first_name, returning.last_name].filter(Boolean).join(" ")},{" "}
                {returning.paid_orders} {returning.paid_orders === 1 ? "order" : "orders"}
              </p>
            )}
            <details open className="mt-4 border-t border-hairline pt-4">
              <summary className="cursor-pointer text-sm font-semibold">
                Customer insights (optional)
              </summary>
              <div className="mt-3">
                <CustomerInsights inAdmin canConsent={Boolean(phone.trim() || email.trim())} />
              </div>
            </details>
          </Panel>
          <Panel>
            <details>
              <summary className="cursor-pointer text-sm font-semibold">More</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Sold at">
                  <input
                    type="datetime-local"
                    name="soldAt"
                    className={fieldClass}
                    defaultValue={localDateTime()}
                  />
                </Field>
                {canPrice && (
                  <Field label="Discount (₦)">
                    <input
                      inputMode="decimal"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      className={fieldClass}
                    />
                  </Field>
                )}
                <div className="sm:col-span-2">
                  <Field label="Note">
                    <textarea name="note" maxLength={500} className={fieldClass} />
                  </Field>
                </div>
              </div>
            </details>
          </Panel>
        </fieldset>
        <div className="sticky bottom-0 z-10 mt-4 grid gap-2 border border-hairline bg-cream p-3 shadow-sm">
          <Feedback error={error} />
          <dl className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
            <div>
              <dt className="text-subtle">Subtotal</dt>
              <dd>{formatNaira(subtotal)}</dd>
            </div>
            <div>
              <dt className="text-subtle">Delivery</dt>
              <dd>{deliveryFee === null ? "—" : formatNaira(deliveryFee)}</dd>
            </div>
            <div>
              <dt className="text-subtle">Discount</dt>
              <dd>{discountKobo === null ? "—" : formatNaira(discountKobo)}</dd>
            </div>
            <div>
              <dt className="font-semibold">Total</dt>
              <dd className="font-bold">{formatNaira(total)}</dd>
            </div>
          </dl>
          <button className={actionClass} disabled={busy || !lines.length}>
            {busy && <Spinner />} Record sale
          </button>
        </div>
      </form>
    </>
  );
}
