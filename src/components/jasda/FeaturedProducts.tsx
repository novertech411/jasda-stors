import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CatalogueItem } from "@/lib/catalogue";
import { ProductCard } from "./ProductCard";

export function FeaturedProducts({ items }: { items: CatalogueItem[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const scrollByCard = (direction: "prev" | "next") => {
    if (!trackRef.current) return;
    const nextIdx =
      direction === "next"
        ? Math.min(items.length - 1, activeIndex + 1)
        : Math.max(0, activeIndex - 1);
    setActiveIndex(nextIdx);
    const offset = direction === "next" ? 320 : -320;
    trackRef.current.scrollBy({ left: offset, behavior: "smooth" });
  };

  return (
    <section id="featured-products" className="bg-sand pb-16 pt-2 md:py-20">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        {/* Horizontal Carousel on Mobile, 4-Column Grid on Desktop */}
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-4 lg:gap-6 lg:overflow-visible lg:pb-0"
        >
          {items.map((item) => (
            <div
              key={item.variant.id}
              className="w-[82%] shrink-0 snap-start sm:w-[48%] lg:w-auto"
            >
              <ProductCard item={item} />
            </div>
          ))}
        </div>

        {/* Mobile Carousel Controls */}
        <div className="mt-6 flex items-center justify-center gap-4 lg:hidden">
          <button
            type="button"
            aria-label="Previous product"
            onClick={() => scrollByCard("prev")}
            className="grid h-8 w-8 place-items-center rounded-full bg-brand-deep text-white transition-opacity hover:opacity-90"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5">
            {items.map((p, idx) => (
              <span
                key={p.variant.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeIndex ? "w-5 bg-brand-deep" : "w-1.5 bg-brand-deep/30"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            aria-label="Next product"
            onClick={() => scrollByCard("next")}
            className="grid h-8 w-8 place-items-center rounded-full bg-brand-deep text-white transition-opacity hover:opacity-90"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
