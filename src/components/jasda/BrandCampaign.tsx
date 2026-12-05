import { ArrowRight } from "lucide-react";
import { PlaceholderVisual } from "./PlaceholderVisual";

export function BrandCampaign() {
  return (
    <section className="w-full bg-espresso text-white">
      <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-5 py-16 md:px-10 md:py-24 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand">
            Campaign 2026
          </span>
          <h2 className="mt-4 font-display text-5xl leading-[0.96] uppercase tracking-[0.02em] text-white md:text-6xl lg:text-7xl">
            Pure Moisture.{" "}
            <span className="block text-brand">Zero Compromise.</span>
          </h2>
          <p className="mt-5 max-w-md text-[14px] leading-relaxed text-white/75">
            From post-shower body glazing to overnight scalp therapy, discover how one pure
            botanical oil replaces half your shelf.
          </p>
          <a
            href="/shop"
            className="mt-8 inline-flex items-center gap-3 bg-brand px-8 py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-ink transition-colors hover:bg-white"
          >
            Explore Best Sellers
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="lg:col-span-7">
          <PlaceholderVisual
            label="FULL-WIDTH CAMPAIGN · 16:9"
            sublabel="Brand Film / Editorial Still"
            aspect="aspect-[16/9]"
            tone="espresso"
          />
        </div>
      </div>
    </section>
  );
}
