import { Link } from "@tanstack/react-router";

import type { CatalogueItem } from "@/lib/catalogue";
import { ProductCard } from "./ProductCard";

export function FeaturedProducts({ items }: { items: CatalogueItem[] }) {
  if (items.length === 0) return null;

  return (
    <section id="featured-products" className="bg-background py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-8 md:flex-row md:items-end">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-brand-deep">
              02 — Curated Essentials
            </span>
            <h2 className="mt-3 font-serif text-4xl font-normal text-ink md:text-5xl">
              Shop by Size
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-[11.5px] font-medium uppercase tracking-[0.2em] text-ink underline underline-offset-4 transition-colors hover:text-brand-deep"
          >
            View All Products
          </Link>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ProductCard key={item.variant.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
