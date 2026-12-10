import { useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";

import { CustomerInsights } from "@/components/CustomerInsights";
import { readInsights } from "@/lib/customer-insights";
import { SiteLayout } from "@/components/jasda/SiteLayout";
import { checkoutSchema, getDeliveryZones, startCheckout, type DeliveryZone } from "@/lib/checkout";
import { useCart } from "@/lib/cart";
import { formatNaira } from "@/lib/money";

const OTHER = "other";
const WHATSAPP = (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) ?? "2348170917228";
const TRANSFER_WHATSAPP =
  (import.meta.env.VITE_TRANSFER_WHATSAPP_NUMBER as string | undefined)?.replace(/\D/g, "") ||
  WHATSAPP.replace(/\D/g, "");

export const Route = createFileRoute("/checkout/")({
  loader: async () => {
    try {
      return { zones: await getDeliveryZones(), zonesFailed: false };
    } catch (e) {
      console.error(e);
      return { zones: [] as DeliveryZone[], zonesFailed: true };
    }
  },
  head: () => ({
    meta: [{ title: "Checkout — JASDA Stores" }, { name: "robots", content: "noindex" }],
  }),
  component: CheckoutPage,
});

type FieldErrors = Partial<Record<string, string>>;

function CheckoutPage() {
  const { zones, zonesFailed } = Route.useLoaderData();
  const router = useRouter();
  const { lines, subtotalKobo, ready } = useCart();
  const start = useServerFn(startCheckout);

  const [selectedZoneId, setSelectedZoneId] = useState<string>();
  const zoneId = selectedZoneId ?? zones[0]?.id ?? OTHER;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const zone = zones.find((z) => z.id === zoneId);
  const deliveryKobo = zone?.feeKobo ?? 0;
  const totalKobo = subtotalKobo + deliveryKobo;

  if (ready && lines.length === 0) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-lg px-5 py-24 text-center">
          <h1 className="font-serif text-3xl text-ink">Your bag is empty</h1>
          <Link
            to="/shop"
            className="mt-6 inline-block bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white hover:bg-brand hover:text-ink"
          >
            Shop Now
          </Link>
        </div>
      </SiteLayout>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!zone) return;
    const fd = new FormData(e.currentTarget);
    const parsed = checkoutSchema.safeParse({
      firstName: fd.get("firstName"),
      lastName: fd.get("lastName"),
      email: fd.get("email"),
      phone: fd.get("phone"),
      zoneId,
      city: fd.get("city"),
      address: fd.get("address"),
      deliveryNotes: fd.get("deliveryNotes") || undefined,
      ...readInsights(fd),
      lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
    });
    if (!parsed.success) {
      const fe: FieldErrors = {};
      for (const issue of parsed.error.issues) fe[String(issue.path[0])] ??= issue.message;
      setErrors(fe);
      setFormError("Please check the highlighted fields.");
      return;
    }
    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      const { firstPurchase, ...fields } = parsed.data;
      const res = await start({
        data: {
          ...fields,
          firstPurchase: firstPurchase == null ? undefined : firstPurchase ? "yes" : "no",
        },
      });
      if (res.ok) {
        window.location.assign(res.authorizationUrl); // Paystack hosted checkout
        return;
      }
      setFormError(res.message);
    } catch (err) {
      console.error(err);
      setFormError("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  }

  const orderItems = lines
    .map((line) => {
      const name =
        line.variantName === "SheaCoco"
          ? line.productName
          : `${line.productName} ${line.variantName}`;
      return `• ${name} × ${line.qty}`;
    })
    .join("\n");
  const transferText = encodeURIComponent(
    `Hello JASDA, I'm sending the bank transfer receipt for this order.\n\n${orderItems}\n\nDelivery: ${zone ? `${zone.name}, ${zone.state}` : "Outside the listed areas"}`,
  );

  const whatsappText = encodeURIComponent(
    `Hello JASDA, I'd like to order for delivery outside Jos:\n` + orderItems,
  );

  return (
    <SiteLayout>
      <section className="bg-cream py-10 md:py-14">
        <div className="mx-auto max-w-[1200px] px-5 md:px-10">
          <h1 className="font-display text-4xl uppercase tracking-[0.02em] text-ink md:text-5xl">
            Checkout
          </h1>
          <p className="mt-2 text-[13px] text-subtle">
            Guest checkout — no account needed. Prices in Nigerian Naira.
          </p>
        </div>
      </section>

      <section className="bg-background py-10 md:py-14">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 md:px-10 lg:grid-cols-12 lg:gap-14">
          <form onSubmit={onSubmit} noValidate className="lg:col-span-7">
            <Fieldset title="Contact">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  name="firstName"
                  label="First name"
                  autoComplete="given-name"
                  error={errors.firstName}
                />
                <Field
                  name="lastName"
                  label="Last name"
                  autoComplete="family-name"
                  error={errors.lastName}
                />
                <Field
                  name="email"
                  label="Email"
                  type="email"
                  autoComplete="email"
                  error={errors.email}
                />
                <Field
                  name="phone"
                  label="Phone number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0801 234 5678"
                  error={errors.phone}
                />
              </div>
            </Fieldset>

            <Fieldset title="Delivery">
              {zonesFailed ? (
                <div
                  role="alert"
                  className="mb-4 border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-800"
                >
                  We couldn't load delivery options.{" "}
                  <button
                    type="button"
                    onClick={() => router.invalidate()}
                    className="font-bold underline"
                  >
                    Try again
                  </button>
                </div>
              ) : null}
              <div className="space-y-2">
                {zones.map((z) => (
                  <ZoneOption
                    key={z.id}
                    checked={zoneId === z.id}
                    onSelect={() => setSelectedZoneId(z.id)}
                  >
                    <span>
                      {z.name}, {z.state}
                    </span>
                    <span className="font-medium">{formatNaira(z.feeKobo)}</span>
                  </ZoneOption>
                ))}
                <ZoneOption checked={zoneId === OTHER} onSelect={() => setSelectedZoneId(OTHER)}>
                  <span>Somewhere else in Nigeria</span>
                  <span className="text-subtle">Arranged on WhatsApp</span>
                </ZoneOption>
              </div>

              {zone ? (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field name="state" label="State" defaultValue={zone.state} readOnly />
                  <Field
                    key={zone.id}
                    name="city"
                    label="City / area"
                    defaultValue={zone.name}
                    autoComplete="address-level2"
                    error={errors.city}
                  />
                  <div className="sm:col-span-2">
                    <Field
                      name="address"
                      label="Full delivery address"
                      autoComplete="street-address"
                      placeholder="House number, street, nearest landmark"
                      error={errors.address}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">
                        Delivery instructions{" "}
                        <span className="font-normal text-subtle normal-case tracking-normal">
                          (optional)
                        </span>
                      </span>
                      <textarea
                        name="deliveryNotes"
                        rows={3}
                        maxLength={500}
                        className="mt-2 w-full border border-hairline bg-background px-3 py-2.5 text-[14px] text-ink focus:border-ink focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="mt-5 border border-hairline bg-gold-tint p-5 text-[13.5px] leading-relaxed text-ink">
                  <p>
                    We deliver across Nigeria, and the fee depends on your location. Send us your
                    order on WhatsApp and we'll confirm the delivery cost before you pay.
                  </p>
                  <a
                    href={`https://wa.me/${WHATSAPP}?text=${whatsappText}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-block bg-ink px-6 py-3 text-[11px] font-bold uppercase tracking-[0.22em] text-white hover:bg-brand hover:text-ink"
                  >
                    Order on WhatsApp
                  </a>
                </div>
              )}
            </Fieldset>

            {zone ? (
              <>
                <section
                  aria-labelledby="checkout-insights"
                  className="mb-5 grid gap-4 border border-hairline bg-background p-4 sm:p-5"
                >
                  <h2
                    id="checkout-insights"
                    className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink"
                  >
                    Help us serve you better{" "}
                    <span className="font-normal normal-case tracking-normal text-subtle">
                      (optional)
                    </span>
                  </h2>
                  <CustomerInsights />
                  <p className="text-sm text-subtle">
                    We use your details to deliver your order and, only if you tick a box above, to
                    contact you. See our{" "}
                    <Link to="/privacy" className="underline">
                      Privacy notice
                    </Link>
                    .
                  </p>
                </section>
                {formError ? (
                  <p
                    role="alert"
                    className="mb-4 border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-800"
                  >
                    {formError}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={submitting || !ready}
                  className="flex w-full items-center justify-center gap-2 bg-ink py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink disabled:cursor-wait disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {submitting ? "Connecting to Paystack…" : `Pay ${formatNaira(totalKobo)}`}
                </button>
                <p className="mt-3 text-center text-[12px] text-subtle">
                  You'll pay securely on Paystack — card, bank transfer or USSD.
                </p>
              </>
            ) : null}
            <div className="mt-6 border border-hairline bg-cream p-5">
              <h2 className="font-serif text-xl text-ink">Bank transfer</h2>
              <dl className="mt-3 space-y-2 text-[13px]">
                <Row label="Bank" value="OPay" />
                <Row label="Account number" value="8170917228" />
                <Row label="Account name" value="Joy Asabshaamu Danladi" />
              </dl>
              <p className="mt-3 text-[13px] leading-relaxed text-subtle">
                {zone
                  ? "Confirm the final total with JASDA before transferring."
                  : "Confirm your delivery fee and final total with JASDA before transferring."}{" "}
                After payment, attach your transfer receipt in WhatsApp so we can confirm your
                order.
              </p>
              <a
                href={`https://wa.me/${TRANSFER_WHATSAPP}?text=${transferText}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-[13px] font-medium text-brand-deep underline underline-offset-4 hover:text-ink"
              >
                Send receipt on WhatsApp (+{TRANSFER_WHATSAPP})
              </a>
            </div>
          </form>

          {/* Summary */}
          <aside className="lg:col-span-5">
            <div className="border border-hairline bg-cream p-6 lg:sticky lg:top-28">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                Order Summary
              </h2>
              <ul className="mt-4 divide-y divide-hairline">
                {lines.map((l) => (
                  <li key={l.variantId} className="flex items-center gap-4 py-3">
                    <div className="relative h-16 w-14 shrink-0 bg-background">
                      {l.imageUrl ? (
                        <img src={l.imageUrl} alt="" className="h-full w-full object-contain p-1" />
                      ) : null}
                      <span className="absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[10px] text-white">
                        {l.qty}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 text-[13px]">
                      <p className="font-medium text-ink">{l.productName}</p>
                      <p className="text-subtle">{l.variantName}</p>
                    </div>
                    <p className="text-[13px] text-ink">{formatNaira(l.unitPriceKobo * l.qty)}</p>
                  </li>
                ))}
              </ul>
              <dl className="mt-4 space-y-2 border-t border-hairline pt-4 text-[13px]">
                <Row label="Subtotal" value={formatNaira(subtotalKobo)} />
                <Row
                  label="Delivery"
                  value={zone ? formatNaira(deliveryKobo) : "Confirmed on WhatsApp"}
                />
                <div className="flex justify-between border-t border-hairline pt-3 text-[15px] font-medium text-ink">
                  <dt>Total</dt>
                  <dd>{formatNaira(totalKobo)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[11.5px] text-subtle">
                Final prices and stock are confirmed when you pay.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </SiteLayout>
  );
}

function Fieldset({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="mb-8 border-b border-hairline pb-8">
      <legend className="mb-5 font-serif text-2xl text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({
  name,
  label,
  error,
  ...rest
}: { name: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">{label}</span>
      <input
        name={name}
        aria-invalid={Boolean(error)}
        className={
          "mt-2 w-full border bg-background px-3 py-2.5 text-[14px] text-ink focus:outline-none read-only:bg-sand " +
          (error ? "border-red-500" : "border-hairline focus:border-ink")
        }
        {...rest}
      />
      {error ? <span className="mt-1 block text-[12px] text-red-700">{error}</span> : null}
    </label>
  );
}

function ZoneOption({
  checked,
  onSelect,
  children,
}: {
  checked: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={
        "flex cursor-pointer items-center justify-between gap-4 border px-4 py-3.5 text-[13.5px] text-ink transition-colors " +
        (checked ? "border-ink bg-cream" : "border-hairline hover:border-ink/50")
      }
    >
      <input type="radio" name="zone" checked={checked} onChange={onSelect} className="sr-only" />
      <span
        aria-hidden
        className={
          "h-4 w-4 shrink-0 rounded-full border " +
          (checked ? "border-[5px] border-ink" : "border-ink/40")
        }
      />
      <span className="flex flex-1 items-center justify-between gap-4">{children}</span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-subtle">
      <dt>{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}
