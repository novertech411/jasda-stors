import { ArrowRight } from "lucide-react";

export function PromotionalBanner() {
  return (
    <section className="w-full bg-brand py-14 text-ink md:py-20">
      <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-8 px-5 text-center md:flex-row md:px-10 md:text-left">
        <div className="max-w-2xl">
          <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-ink/80">
            Talk To Us
          </span>
          <h2 className="mt-2 font-display text-4xl leading-[0.98] uppercase tracking-[0.02em] text-ink md:text-6xl">
            Questions?{" "}
            <span className="font-serif font-semibold lowercase tracking-normal">
              chat with us on whatsapp.
            </span>
          </h2>
          <p className="mt-3 text-[14px] font-medium text-ink/80">
            Ask about sizes, delivery to your area, or bulk orders — we reply quickly.
          </p>
        </div>

        <a
          href="https://wa.me/2348170917228"
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-3 bg-ink px-8 py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-white hover:text-ink"
        >
          Chat on WhatsApp
          <ArrowRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </section>
  );
}
