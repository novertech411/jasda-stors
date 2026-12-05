import { ArrowRight } from "lucide-react";
import heroImage from "@/assets/hero.webp";

export function HeroCampaign() {
  return (
    <section className="relative overflow-hidden bg-background">
      <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-5 py-10 md:px-10 md:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
        {/* Left Campaign Display Copy */}
        <div className="lg:col-span-6 lg:pr-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand-deep">
            Pure Botanical Standard
          </p>

          <h1 className="mt-4 font-display text-[56px] leading-[0.94] uppercase tracking-[0.01em] text-ink sm:text-[72px] lg:text-[88px]">
            Pure Cold-Pressed{" "}
            <span className="font-serif text-[58px] font-semibold lowercase tracking-normal text-brand-deep sm:text-[74px] lg:text-[90px]">
              coconut
            </span>{" "}
            Care.
          </h1>

          <p className="mt-6 max-w-md text-[14.5px] leading-relaxed text-subtle">
            Small-batch, unrefined Nigerian coconut oil—extracted without heat or chemicals for
            luminous skin, resilient hair, and daily wellness.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="/shop"
              className="inline-flex items-center gap-3 bg-ink px-8 py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink"
            >
              Shop Collection
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <a
              href="#editorial-intro"
              className="inline-flex items-center gap-2 border-b border-ink pb-1 text-[11px] font-bold uppercase tracking-[0.22em] text-ink transition-colors hover:border-brand-deep hover:text-brand-deep"
            >
              Our Standard
            </a>
          </div>
        </div>

        {/* Right Editorial Campaign Visual */}
        <div className="lg:col-span-6">
          <div className="aspect-[4/5] bg-cream">
            <img
              src={heroImage}
              alt="JASDA Pure Virgin Coconut Oil surrounded by fresh coconuts and palm leaves"
              className="h-full w-full object-contain p-4"
              fetchPriority="high"
              width={1200}
              height={1200}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
