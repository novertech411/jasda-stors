import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Flame } from "lucide-react";
import type { CatalogueItem } from "@/lib/catalogue";
import { useCart } from "@/lib/cart";
import { formatNaira } from "@/lib/money";
import { PlaceholderVisual } from "./PlaceholderVisual";

interface ProductCardProps {
  item: CatalogueItem;
  badge?: string;
}

export function ProductCard({ item, badge }: ProductCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { product, variant, image } = item;
  const { add } = useCart();
  const soldOut = variant.stock <= 0;
  const name = variant.sizeMl ? `${variant.name} ${product.name}` : product.name;
  const writeUp = expanded
    ? product.description || product.shortDescription
    : product.shortDescription || product.description;

  return (
    <article className="group flex h-full flex-col border border-hairline bg-background">
      <Link
        to="/products/$slug"
        params={{ slug: product.slug }}
        search={{ size: variant.name }}
        aria-label={name}
        className="relative block aspect-[4/5] w-full overflow-hidden bg-sand"
      >
        {image ? (
          <img
            src={image.url}
            alt={image.alt}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <PlaceholderVisual
            label="PRODUCT · 4:5"
            sublabel={name}
            aspect="aspect-[4/5]"
            tone="sand"
            className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        )}
        {item.isNew ? (
          <span className="absolute top-3 left-0 bg-brand px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-ink">
            New
          </span>
        ) : (
          (soldOut || badge) && (
            <span className="absolute top-3 left-0 inline-flex items-center gap-1.5 bg-ink px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white">
              {!soldOut && <Flame className="h-3 w-3 text-brand" />}
              {soldOut ? "Out of stock" : badge}
            </span>
          )
        )}
      </Link>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="font-sans text-[19px] leading-snug font-bold text-brand-deep">{name}</h3>
          {writeUp && (
            <>
              <p
                className={`mt-3 whitespace-pre-line text-[13px] leading-relaxed text-ink/80 ${expanded ? "" : "line-clamp-3"}`}
              >
                {writeUp}
              </p>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((previous) => !previous)}
                className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-subtle hover:text-ink"
              >
                {expanded ? "Read Less" : "Read More"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                />
              </button>
            </>
          )}
        </div>

        <div className="mt-6">
          <button
            type="button"
            disabled={soldOut}
            onClick={() => add(item)}
            className="w-full bg-ink py-3.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white transition-colors enabled:hover:bg-brand enabled:hover:text-ink disabled:opacity-50"
          >
            {soldOut ? "Sold Out" : "Add to Cart"} — {formatNaira(variant.priceKobo)}
          </button>
          <Link
            to="/products/$slug"
            params={{ slug: product.slug }}
            search={{ size: variant.name }}
            className="mt-3 block text-center text-[12px] font-medium text-brand-deep underline underline-offset-4 hover:text-ink"
          >
            View More Product Details
          </Link>
        </div>
      </div>
    </article>
  );
}
