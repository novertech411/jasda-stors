import { useState } from "react";
import { ChevronDown, Flame, Star } from "lucide-react";
import { PlaceholderVisual } from "./PlaceholderVisual";

export interface ProductItem {
  id: string;
  name: string;
  subtitle: string;
  price: string;
  image?: string;
  badge?: string;
  reviews?: number;
  aspectLabel?: string;
  tone?: "cream" | "sand" | "stone";
}

interface ProductCardProps {
  product: ProductItem;
  onAdd?: (product: ProductItem) => void;
}

export function ProductCard({ product, onAdd }: ProductCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article className="group flex flex-col border border-hairline bg-background">
      {/* Product Image Area */}
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-sand">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <PlaceholderVisual
            label={product.aspectLabel ?? "PRODUCT · 4:5"}
            sublabel={product.name}
            aspect="aspect-[4/5]"
            tone={product.tone ?? "sand"}
            className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        )}
        {product.badge ? (
          <span className="absolute top-3 left-0 inline-flex items-center gap-1.5 bg-ink px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white">
            <Flame className="h-3 w-3 text-brand" />
            {product.badge}
          </span>
        ) : null}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="font-sans text-[19px] leading-snug font-bold text-brand-deep">
            {product.name}
          </h3>

          {/* Star Rating + Reviews */}
          <div className="mt-2 flex items-center gap-2">
            <div className="flex items-center gap-0.5 text-brand">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3.5 w-3.5 fill-current" />
              ))}
            </div>
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-subtle">
              {product.reviews ?? 340} REVIEWS
            </span>
          </div>

          <p
            className={`mt-3 text-[13px] leading-relaxed text-ink/80 ${
              expanded ? "" : "line-clamp-3"
            }`}
          >
            {product.subtitle}
          </p>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-subtle hover:text-ink"
          >
            {expanded ? "Read Less" : "Read More"}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={() => onAdd?.(product)}
            className="w-full bg-ink py-3.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-brand hover:text-ink"
          >
            ADD TO CART — {product.price}
          </button>

          <a
            href="#featured-products"
            className="mt-3 block text-center text-[12px] font-medium text-brand-deep underline underline-offset-4 hover:text-ink"
          >
            View More Product Details
          </a>
        </div>
      </div>
    </article>
  );
}
