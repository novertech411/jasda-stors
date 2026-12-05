import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProductCard, type ProductItem } from "./ProductCard";
import one from "@/assets/1.webp";
import two from "@/assets/2.webp";
import three from "@/assets/3.webp";
import four from "@/assets/4.webp";

const featuredProducts: ProductItem[] = [
  {
    id: "virgin-250",
    name: "Pure Virgin Coconut Oil (250ml)",
    subtitle:
      "Cold-pressed in small batches for daily skin hydration, facial oil cleansing, and lightweight hair sheen without residue.",
    price: "₦6,500",
    image: one,
    badge: "Best Seller",
    reviews: 1240,
    aspectLabel: "PRODUCT · 250ML",
    tone: "sand",
  },
  {
    id: "virgin-500",
    name: "Pure Virgin Coconut Oil (500ml)",
    subtitle:
      "Our household essential for full-body moisture, post-shower glazing, and everyday family wellness.",
    price: "₦11,500",
    image: two,
    badge: "Most Popular",
    reviews: 890,
    aspectLabel: "PRODUCT · 500ML",
    tone: "cream",
  },
  {
    id: "cold-pressed-1l",
    name: "Cold-Pressed Coconut Oil (1L)",
    subtitle:
      "Generous apothecary size crafted for salons, spas, and daily ritualists who never want to run out.",
    price: "₦21,000",
    image: three,
    reviews: 412,
    aspectLabel: "PRODUCT · 1L",
    tone: "stone",
  },
  {
    id: "hair-growth-blend",
    name: "Botanical Hair Growth Blend",
    subtitle:
      "Infused with rosemary and castor botanicals to nourish dry scalp, reduce breakage, and strengthen curls.",
    price: "₦8,500",
    image: four,
    badge: "New Formula",
    reviews: 635,
    aspectLabel: "PRODUCT · HAIR BLEND",
    tone: "sand",
  },
];

export function FeaturedProducts({ onAddToBag }: { onAddToBag?: (p: ProductItem) => void }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const scrollByCard = (direction: "prev" | "next") => {
    if (!trackRef.current) return;
    const nextIdx =
      direction === "next"
        ? Math.min(featuredProducts.length - 1, activeIndex + 1)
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
          {featuredProducts.map((product) => (
            <div
              key={product.id}
              className="w-[82%] shrink-0 snap-start sm:w-[48%] lg:w-auto"
            >
              <ProductCard product={product} onAdd={onAddToBag} />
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
            {featuredProducts.map((p, idx) => (
              <span
                key={p.id}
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
