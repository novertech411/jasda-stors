import { Link } from "@tanstack/react-router";

import type { CatalogueItem } from "@/lib/catalogue";
import { useCart } from "@/lib/cart";
import { formatNaira } from "@/lib/money";

interface ProductCardProps {
  item: CatalogueItem;
  badge?: string;
}

export function ProductCard({ item, badge }: ProductCardProps) {
  const { add } = useCart();
  const { product, variant, image } = item;
  const soldOut = variant.stock <= 0;
  const lowStock = !soldOut && variant.stock <= variant.lowStockThreshold;
  const label =
    badge ?? (soldOut ? "Sold Out" : lowStock ? `Only ${variant.stock} left` : undefined);

  return (
    <article className="group flex flex-col">
      <Link
        to="/products/$slug"
        params={{ slug: product.slug }}
        search={{ size: variant.name }}
        className="relative block overflow-hidden bg-cream"
      >
        <div className="aspect-[4/5]">
          {image ? (
            <img
              src={image.url}
              alt={image.alt}
              loading="lazy"
              className="h-full w-full object-contain p-6 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : null}
        </div>
        {label ? (
          <span className="absolute top-3 left-3 bg-ink px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.18em] text-white">
            {label}
          </span>
        ) : null}
      </Link>

      <div className="mt-3.5 flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[13.5px] font-bold uppercase tracking-[0.04em] text-ink">
              <Link
                to="/products/$slug"
                params={{ slug: product.slug }}
                search={{ size: variant.name }}
              >
                {product.name} ({variant.name})
              </Link>
            </h3>
            <span className="shrink-0 text-[13.5px] font-medium text-ink">
              {formatNaira(variant.priceKobo)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-subtle">
            {product.shortDescription}
          </p>
        </div>

        <button
          type="button"
          disabled={soldOut}
          onClick={() => add(item)}
          className="mt-4 w-full bg-ink py-3 text-[10.5px] font-bold uppercase tracking-[0.22em] text-white transition-colors duration-200 hover:bg-brand hover:text-ink disabled:cursor-not-allowed disabled:bg-subtle/40 disabled:text-white"
        >
          {soldOut ? "Sold Out" : "Add to Bag"}
        </button>
      </div>
    </article>
  );
}
