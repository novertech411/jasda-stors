import { ArrowRight } from "lucide-react";
import modelsHeroImg from "@/assets/newassests /3 models holding tubs amd bottles-2.webp";

export function HeroCampaign() {
  return (
    <section className="relative overflow-hidden bg-cream pt-10 pb-12 md:pt-16 md:pb-20">
      {/* Centered Editorial Headline Stack */}
      <div className="mx-auto max-w-2xl px-5 text-center md:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-subtle sm:text-xs">
          SAY NO TO DRY SKIN &amp; BRITTLE HAIR
        </p>

        <h1 className="mt-3 font-sans text-[34px] leading-[1.12] font-bold tracking-tight text-ink sm:text-5xl lg:text-[56px]">
          <span className="block text-brand-deep">The New Standard</span>
          Of Natural Skin &amp; Hair
          <span className="block">Is JASDA.</span>
        </h1>
      </div>

      {/* Full-Width Hero Image with Soft Pop Animation */}
      <div className="relative -mt-25 w-full sm:-mt-10 md:-mt-14">
        <div className="soft-pop w-full overflow-hidden">
          <img
            src={modelsHeroImg}
            alt="Three models holding JASDA cold-pressed coconut oil tubs and bottles"
            className="block h-auto w-full origin-top scale-[1.10] object-cover object-top"
          />
        </div>

        {/* Overlapping Editorial Callout Card */}
        <div className="relative z-10 mx-auto -mt-46 max-w-md px-5 sm:-mt-44 sm:max-w-lg md:-mt-52">
          <div className="border border-hairline bg-background px-6 py-5 text-center shadow-xs sm:px-8 sm:py-6">
            <p className="text-[8.5px] leading-relaxed text-ink/85 sm:text-[15px]">
              For too long, you&apos;ve been expected to settle for refined oils that leave skin dry
              and hair brittle. JASDA cold-presses pure, unrefined coconut care designed to lock in
              lasting moisture.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#featured-products"
                className="inline-flex items-center gap-2.5 bg-ink px-6 py-3 text-[11px] font-bold uppercase tracking-[0.2em] text-white transition-colors hover:bg-brand hover:text-ink"
              >
                Shop Collection
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="#editorial-intro"
                className="inline-flex items-center border-b border-ink pb-0.5 text-[11px] font-bold uppercase tracking-[0.2em] text-ink transition-colors hover:border-brand-deep hover:text-brand-deep"
              >
                Our Standard
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
