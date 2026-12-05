import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import modelOfferImg from "@/assets/newassests /mode1 lating down with tubs and coconut.webp";

export function VisionBoardModal() {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vision-board-offer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="soft-pop relative grid w-full max-w-3xl overflow-hidden border border-hairline bg-cream shadow-xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          aria-label="Close offer"
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 z-20 grid h-8 w-8 place-items-center rounded-full border border-hairline bg-background text-ink transition-colors hover:bg-ink hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Image Column (Top on Mobile, Right on Desktop) */}
        <div className="relative h-56 w-full overflow-hidden bg-sand md:order-2 md:h-auto md:min-h-[420px]">
          <img
            src={modelOfferImg}
            alt="Model with JASDA coconut oil tubs and fresh coconuts"
            className="h-full w-full object-cover object-center"
          />
        </div>

        {/* Offer Content Column */}
        <div className="flex flex-col justify-center px-6 py-8 text-center md:order-1 md:px-9 md:py-12 md:text-left">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.24em] text-brand-deep">
            THE VISION BOARD OFFER
          </span>

          <p className="mt-2 font-serif text-lg font-medium text-ink">
            A Special Welcome From Jasda
          </p>

          <h2
            id="vision-board-offer-title"
            className="mt-4 font-display text-5xl leading-[0.95] uppercase tracking-[0.02em] text-brand-deep sm:text-6xl"
          >
            10% OFF
            <span className="mt-1 block text-3xl text-ink sm:text-4xl">
              YOUR FIRST PURCHASE
            </span>
          </h2>

          <p className="mt-4 text-[13.5px] leading-relaxed text-subtle">
            Enjoy an exclusive shopping privilege as our special guest.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row md:flex-col">
            <Link
              to="/shop"
              onClick={() => setOpen(false)}
              className="inline-flex w-full items-center justify-center gap-2.5 bg-ink px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.2em] text-white transition-colors hover:bg-brand hover:text-ink"
            >
              Order Now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-subtle underline underline-offset-4 hover:text-ink"
            >
              No thanks, continue browsing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
