import { PlaceholderVisual } from "./PlaceholderVisual";

const bundles = [
  {
    id: "bundle-glow",
    name: "The Daily Glow Duo",
    contents: "Virgin Coconut Oil (500ml) + Travel Bottle (100ml)",
    price: "₦14,500",
    compareAt: "₦16,500",
    savings: "Save 12%",
    label: "BUNDLE · GLOW DUO",
    tone: "sand" as const,
  },
  {
    id: "bundle-hair",
    name: "Complete Scalp & Curl Set",
    contents: "Hair Growth Blend (250ml) + Virgin Coconut Oil (250ml)",
    price: "₦13,500",
    compareAt: "₦15,000",
    savings: "Save 10%",
    label: "BUNDLE · HAIR SET",
    tone: "cream" as const,
  },
  {
    id: "bundle-family",
    name: "The Household Apothecary",
    contents: "Cold-Pressed 1L + Virgin 500ml + Baby Care 250ml",
    price: "₦34,500",
    compareAt: "₦39,500",
    savings: "Save 13%",
    label: "BUNDLE · FAMILY",
    tone: "stone" as const,
  },
];

export function BundleShowcase({ onAddToBag }: { onAddToBag?: (name: string) => void }) {
  return (
    <section id="bundles" className="border-t border-hairline bg-cream py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-8 md:flex-row md:items-end">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand-deep">
              06 — Curated Sets
            </span>
            <h2 className="mt-2 font-display text-4xl uppercase tracking-[0.02em] text-ink md:text-5xl">
              Routines That{" "}
              <span className="font-serif font-semibold lowercase tracking-normal">
                pair together
              </span>
            </h2>
          </div>
          <p className="max-w-sm text-[13px] text-subtle">
            Thoughtfully bundled for head-to-toe nourishment with built-in savings.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-3">
          {bundles.map((bundle) => (
            <article key={bundle.id} className="group flex flex-col">
              <div className="relative overflow-hidden">
                <PlaceholderVisual
                  label={bundle.label}
                  sublabel={bundle.name}
                  aspect="aspect-[4/3]"
                  tone={bundle.tone}
                  className="transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute top-3 left-3 bg-brand px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.18em] text-ink">
                  {bundle.savings}
                </span>
              </div>

              <div className="mt-4 flex flex-1 flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[14px] font-bold uppercase tracking-[0.05em] text-ink">
                      {bundle.name}
                    </h3>
                    <div className="shrink-0 text-right">
                      <span className="text-[14px] font-bold text-ink">{bundle.price}</span>
                      <span className="ml-2 text-[12px] text-subtle line-through">
                        {bundle.compareAt}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-subtle">
                    {bundle.contents}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onAddToBag?.(bundle.name)}
                  className="mt-5 w-full bg-ink py-3.5 text-[10.5px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink"
                >
                  Add Set to Bag
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
