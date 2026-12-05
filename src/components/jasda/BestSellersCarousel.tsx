import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import type { CatalogueItem } from "@/lib/catalogue";
import { ProductCard } from "./ProductCard";

export function BestSellersCarousel({ items }: { items: CatalogueItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (direction: "prev" | "next") => {
    if (!trackRef.current) return;
    const offset = direction === "next" ? 360 : -360;
    trackRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  return (
    <section id="best-sellers" className="bg-background py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-brand-deep">
              04 — Community Favorites
            </span>
            <h2 className="mt-3 font-serif text-4xl font-normal text-ink md:text-5xl">
              Best Sellers
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous best sellers"
              onClick={() => scrollByAmount("prev")}
              className="grid h-10 w-10 place-items-center border border-hairline text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next best sellers"
              onClick={() => scrollByAmount("next")}
              className="grid h-10 w-10 place-items-center border border-hairline text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          className="mt-10 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item) => (
            <div
              key={item.variant.id}
              className="w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-[29%]"
            >
              <ProductCard item={item} badge="Best Seller" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
