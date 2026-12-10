import { useEffect, useMemo, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { z } from "zod";

import { ProductCard } from "@/components/jasda/ProductCard";
import { SiteLayout } from "@/components/jasda/SiteLayout";
import { loadCatalogueSafely, toItems } from "@/lib/catalogue";

const SORTS = {
  featured: "Featured",
  "price-asc": "Price: Low to High",
  "price-desc": "Price: High to Low",
  "size-asc": "Size: Small to Large",
} as const;
type SortKey = keyof typeof SORTS;

const searchSchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  size: z.string().max(20).optional().catch(undefined),
  category: z.string().max(60).optional().catch(undefined),
  sort: z
    .enum(Object.keys(SORTS) as [SortKey, ...SortKey[]])
    .optional()
    .catch(undefined),
  inStock: z.boolean().optional().catch(undefined),
  focus: z.literal("search").optional().catch(undefined),
});

export const Route = createFileRoute("/shop")({
  validateSearch: searchSchema,
  loader: () => loadCatalogueSafely(),
  head: () => ({
    meta: [
      { title: "Shop All — JASDA Stores" },
      {
        name: "description",
        content: "Shop cold-pressed coconut oil cards, coconut oil and Jasda SheaCoco.",
      },
    ],
  }),
  component: ShopPage,
});

function ShopPage() {
  const { products, unavailable } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/shop" });
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (search.focus === "search") searchInput.current?.focus();
  }, [search.focus]);

  const allItems = useMemo(() => toItems(products), [products]);
  const sizes = useMemo(
    () => [
      ...new Set(allItems.filter((i) => i.variant.sizeMl !== null).map((i) => i.variant.name)),
    ],
    [allItems],
  );
  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of products) if (p.category) seen.set(p.category.slug, p.category.name);
    return [...seen.entries()];
  }, [products]);

  const items = useMemo(() => {
    const q = search.q?.trim().toLowerCase();
    let list = allItems.filter((i) => {
      if (search.size && i.variant.name !== search.size) return false;
      if (search.category && i.product.category?.slug !== search.category) return false;
      if (search.inStock && i.variant.stock <= 0) return false;
      if (q) {
        const hay = `${i.product.name} ${i.variant.name} ${i.product.shortDescription} ${i.product.category?.name ?? ""}`;
        if (!hay.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    switch (search.sort) {
      case "price-asc":
        list = [...list].sort((a, b) => a.variant.priceKobo - b.variant.priceKobo);
        break;
      case "price-desc":
        list = [...list].sort((a, b) => b.variant.priceKobo - a.variant.priceKobo);
        break;
      case "size-asc":
        list = [...list].sort(
          (a, b) =>
            (a.variant.sizeMl ?? Number.MAX_SAFE_INTEGER) -
            (b.variant.sizeMl ?? Number.MAX_SAFE_INTEGER),
        );
        break;
    }
    return list;
  }, [allItems, search]);

  const update = (patch: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch, focus: undefined }), replace: true });

  const hasFilters = Boolean(search.q || search.size || search.category || search.inStock);

  return (
    <SiteLayout>
      <section className="bg-cream py-14 md:py-20">
        <div className="mx-auto max-w-[1360px] px-5 md:px-10">
          <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-brand-deep">
            Shop All
          </span>
          <h1 className="mt-3 font-display text-5xl uppercase tracking-[0.02em] text-ink md:text-6xl">
            Pure Cold-Pressed{" "}
            <span className="font-serif font-semibold lowercase tracking-normal text-brand-deep">
              coconut
            </span>{" "}
            Oil
          </h1>
        </div>
      </section>

      <section className="bg-background py-10 md:py-14">
        <div className="mx-auto max-w-[1360px] px-5 md:px-10">
          {/* Controls */}
          <div className="flex flex-col gap-4 border-b border-hairline pb-6 lg:flex-row lg:items-center lg:justify-between">
            <label className="relative block w-full lg:max-w-xs">
              <span className="sr-only">Search products</span>
              <Search className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                ref={searchInput}
                type="search"
                defaultValue={search.q ?? ""}
                placeholder="Search products"
                onChange={(e) => update({ q: e.target.value || undefined })}
                className="w-full border-b border-ink/20 bg-transparent py-2 pr-2 pl-7 text-[13px] text-ink placeholder:text-subtle focus:border-ink focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <FilterChip active={!search.size} onClick={() => update({ size: undefined })}>
                All sizes
              </FilterChip>
              {sizes.map((s) => (
                <FilterChip
                  key={s}
                  active={search.size === s}
                  onClick={() => update({ size: search.size === s ? undefined : s })}
                >
                  {s}
                </FilterChip>
              ))}
              {categories.length > 1
                ? categories.map(([slug, name]) => (
                    <FilterChip
                      key={slug}
                      active={search.category === slug}
                      onClick={() =>
                        update({ category: search.category === slug ? undefined : slug })
                      }
                    >
                      {name}
                    </FilterChip>
                  ))
                : null}
              <label className="ml-1 inline-flex cursor-pointer items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-ink">
                <input
                  type="checkbox"
                  checked={Boolean(search.inStock)}
                  onChange={(e) => update({ inStock: e.target.checked || undefined })}
                  className="h-3.5 w-3.5 accent-ink"
                />
                In stock
              </label>
            </div>

            <label className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-subtle">
              Sort
              <select
                value={search.sort ?? "featured"}
                onChange={(e) =>
                  update({
                    sort: e.target.value === "featured" ? undefined : (e.target.value as SortKey),
                  })
                }
                className="border border-hairline bg-background px-3 py-2 text-[12px] tracking-normal text-ink normal-case focus:border-ink focus:outline-none"
              >
                {Object.entries(SORTS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="mt-5 text-[12px] text-subtle" aria-live="polite">
            {items.length} {items.length === 1 ? "product" : "products"}
          </p>

          {items.length === 0 ? (
            <div className="py-20 text-center">
              <p className="font-serif text-2xl text-ink">
                {unavailable
                  ? "Our shop is being restocked — please check back shortly."
                  : "No products match your filters"}
              </p>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => navigate({ search: {}, replace: true })}
                  className="mt-4 inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-ink underline underline-offset-4"
                >
                  <X className="h-3.5 w-3.5" /> Clear filters
                </button>
              ) : null}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <ProductCard key={item.variant.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={
        "border px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors " +
        (active ? "border-ink bg-ink text-white" : "border-hairline text-ink hover:border-ink")
      }
    >
      {children}
    </button>
  );
}
