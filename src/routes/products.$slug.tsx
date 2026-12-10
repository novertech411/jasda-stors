import { useEffect, useMemo, useState } from "react";
import { Link, createFileRoute, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import { z } from "zod";

import { ProductCard } from "@/components/jasda/ProductCard";
import { SiteLayout } from "@/components/jasda/SiteLayout";
import { getProductBySlug, imageForVariant, toItems } from "@/lib/catalogue";
import { useCart } from "@/lib/cart";
import { formatNaira } from "@/lib/money";

export const Route = createFileRoute("/products/$slug")({
  validateSearch: z.object({ size: z.string().max(20).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ size: search.size }),
  loader: async ({ params, deps }) => {
    const product = await getProductBySlug({ data: { slug: params.slug } });
    if (!product) throw notFound();
    if (
      params.slug === "pure-virgin-coconut-oil" &&
      deps.size === "30ml" &&
      !product.variants.some((variant) => variant.name === "30ml")
    ) {
      throw redirect({
        to: "/products/$slug",
        params: { slug: "cold-pressed-coconut-oil-card" },
        search: { size: "30ml" },
      });
    }
    return product;
  },
  head: ({ loaderData }) => {
    const title =
      loaderData?.seoTitle ?? (loaderData ? `${loaderData.name} — JASDA Stores` : "JASDA Stores");
    const description = loaderData?.seoDescription ?? loaderData?.shortDescription ?? "";
    const image = loaderData?.images[0]?.url;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
    };
  },
  component: ProductPage,
});

function ProductPage() {
  const product = Route.useLoaderData();
  const { size } = Route.useSearch();
  const navigate = useNavigate({ from: "/products/$slug" });
  const { add } = useCart();

  const variant = product.variants.find((v) => v.name === size) ?? product.variants[0];
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  // Use the catalogue photo order until a size is explicitly selected.
  const gallery = useMemo(() => {
    if (!size || !variant) return product.images;
    const lead = imageForVariant(product, variant.id);
    return lead ? [lead, ...product.images.filter((i) => i !== lead)] : product.images;
  }, [product, size, variant]);

  useEffect(() => {
    setActiveImage(0);
    setQty(1);
  }, [size, variant?.id]);

  if (!variant) {
    return (
      <SiteLayout>
        <p className="px-5 py-24 text-center font-serif text-2xl">
          This product is currently unavailable.
        </p>
      </SiteLayout>
    );
  }

  const soldOut = variant.stock <= 0;
  const lowStock = !soldOut && variant.stock <= variant.lowStockThreshold;
  const otherSizes = toItems([product]).filter((i) => i.variant.id !== variant.id);
  const mainImage = gallery[activeImage] ?? gallery[0];

  return (
    <SiteLayout>
      <section className="bg-background py-8 md:py-14">
        <div className="mx-auto max-w-[1360px] px-5 md:px-10">
          <nav
            aria-label="Breadcrumb"
            className="mb-6 text-[11px] uppercase tracking-[0.18em] text-subtle"
          >
            <Link to="/" className="hover:text-ink">
              Home
            </Link>
            <span className="mx-2">/</span>
            <Link to="/shop" className="hover:text-ink">
              Shop
            </Link>
            <span className="mx-2">/</span>
            <span className="text-ink">{product.name}</span>
          </nav>

          <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
            {/* Gallery */}
            <div className="lg:col-span-7">
              <div className="aspect-[4/5] bg-cream">
                {mainImage ? (
                  <img
                    src={mainImage.url}
                    alt={mainImage.alt}
                    className="h-full w-full object-contain p-6 md:p-10"
                  />
                ) : null}
              </div>
              {gallery.length > 1 ? (
                <div className="mt-3 grid grid-cols-4 gap-3">
                  {gallery.map((img, i) => (
                    <button
                      key={img.url}
                      type="button"
                      aria-label={`Show image ${i + 1}`}
                      aria-current={i === activeImage}
                      onClick={() => setActiveImage(i)}
                      className={
                        "aspect-square bg-cream p-2 transition-[outline-color] outline outline-1 " +
                        (i === activeImage
                          ? "outline-ink"
                          : "outline-transparent hover:outline-hairline")
                      }
                    >
                      <img
                        src={img.url}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Details */}
            <div className="lg:col-span-5">
              {product.category ? (
                <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand-deep">
                  {product.category.name}
                </span>
              ) : null}
              {product.isNew && (
                <span className="ml-2 inline-block bg-brand px-2 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-ink">
                  New
                </span>
              )}
              <h1 className="mt-2 font-display text-4xl leading-[0.98] uppercase tracking-[0.02em] text-ink md:text-5xl">
                {product.name}
              </h1>
              <p className="mt-4 text-2xl font-medium text-ink">
                {formatNaira(variant.priceKobo)}
                {variant.compareAtKobo ? (
                  <span className="ml-3 text-base text-subtle line-through">
                    {formatNaira(variant.compareAtKobo)}
                  </span>
                ) : null}
              </p>
              <p className="mt-4 text-[14.5px] leading-relaxed text-subtle">
                {product.shortDescription}
              </p>

              {/* Size */}
              {variant.sizeMl !== null && (
                <fieldset className="mt-8">
                  <legend className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                    Size: <span className="font-medium text-subtle">{variant.name}</span>
                  </legend>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={v.id === variant.id}
                        onClick={() =>
                          navigate({ search: { size: v.name }, replace: true, resetScroll: false })
                        }
                        className={
                          "min-w-20 border px-4 py-3 text-[12px] font-medium uppercase tracking-[0.12em] transition-colors " +
                          (v.id === variant.id
                            ? "border-ink bg-ink text-white"
                            : "border-hairline text-ink hover:border-ink") +
                          (v.stock <= 0 ? " line-through opacity-50" : "")
                        }
                      >
                        {v.name}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}

              {/* Availability */}
              <p className="mt-5 text-[12.5px]" aria-live="polite">
                {soldOut ? (
                  <span className="text-ink">
                    Sold out — message us on WhatsApp to be notified.
                  </span>
                ) : lowStock ? (
                  <span className="text-brand-deep">Only {variant.stock} left in stock</span>
                ) : (
                  <span className="text-subtle">In stock</span>
                )}
              </p>

              {/* Quantity + add */}
              <div className="mt-6 flex gap-3">
                <div className="flex items-center border border-hairline">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={qty <= 1}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="grid h-full w-11 place-items-center text-ink hover:bg-sand disabled:opacity-30"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center text-[14px] tabular-nums">{qty}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={qty >= variant.stock}
                    onClick={() => setQty((q) => Math.min(variant.stock, q + 1))}
                    className="grid h-full w-11 place-items-center text-ink hover:bg-sand disabled:opacity-30"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={soldOut}
                  onClick={() =>
                    add(
                      {
                        product,
                        isNew: product.isNew,
                        variant,
                        image: imageForVariant(product, variant.id),
                      },
                      qty,
                    )
                  }
                  className="flex-1 bg-ink py-4 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink disabled:cursor-not-allowed disabled:bg-subtle/40"
                >
                  {soldOut ? "Sold Out" : `Add to Bag — ${formatNaira(variant.priceKobo * qty)}`}
                </button>
              </div>

              {/* Description */}
              {product.description ? (
                <div className="mt-10 border-t border-hairline pt-6">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                    About this oil
                  </h2>
                  <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-subtle">
                    {product.description.split(/\n{2,}/).map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mt-6 border-t border-hairline pt-6 text-[13px] leading-relaxed text-subtle">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                  Delivery
                </h2>
                <p className="mt-3">
                  ₦2,000 within Jos North and Jos South. Other locations are calculated at checkout.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {otherSizes.length > 0 ? (
        <section className="border-t border-hairline bg-cream py-16 md:py-20">
          <div className="mx-auto max-w-[1360px] px-5 md:px-10">
            <h2 className="font-serif text-3xl text-ink md:text-4xl">Other sizes</h2>
            <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {otherSizes.map((item) => (
                <ProductCard key={item.variant.id} item={item} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </SiteLayout>
  );
}
