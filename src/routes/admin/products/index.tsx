import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader, Panel, StatusBadge } from "@/components/admin/AdminShell";
import {
  actionClass,
  Feedback,
  Field,
  fieldClass,
  secondaryClass,
} from "@/components/admin/Fields";
import { ProductBadges, ProductVisibility, StockButtons } from "@/components/admin/ProductControls";
import { StockAdjust } from "@/components/admin/StockAdjust";
import { StockHistory } from "@/components/admin/StockHistory";
import { AdminError, PageSkeleton } from "@/components/admin/States";
import { listStockMovements } from "@/lib/admin/inventory";
import { listProducts } from "@/lib/admin/products";
import { id, productViews, stockAction } from "@/lib/admin/product-input";
import { formatNaira } from "@/lib/money";

const labels = { on_site: "On site", hidden: "Hidden", low_stock: "Low stock", all: "All" };
const empty = {
  on_site: "No products on the site.",
  hidden: "No hidden products.",
  low_stock: "No low-stock products.",
  all: "No products yet.",
};

export const Route = createFileRoute("/admin/products/")({
  validateSearch: z.object({
    view: z.enum(productViews).optional().catch(undefined),
    q: z.string().trim().max(80).optional().catch(undefined),
    adjust: id.optional().catch(undefined),
    reason: stockAction.optional().catch(undefined),
    history: id.optional().catch(undefined),
    page: z.number().int().min(1).max(1000).optional().catch(undefined),
    deleted: z.literal(true).optional().catch(undefined),
  }),
  loaderDeps: ({ search: { view, q, adjust, history, page } }) => ({
    view,
    q,
    adjust,
    history,
    page,
  }),
  loader: async ({ deps }) => {
    const [catalogue, history] = await Promise.all([
      listProducts({ data: { view: deps.view ?? "on_site", q: deps.q, adjust: deps.adjust } }),
      deps.history
        ? listStockMovements({ data: { productId: deps.history, page: deps.page ?? 1 } })
        : null,
    ]);
    return { ...catalogue, history };
  },
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: Products,
});

function Products() {
  const { products, counts, selected, history } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const [message, setMessage] = useState("");
  const view = search.view ?? "on_site";
  const editable = me.permissions.includes("products.edit");
  const canAdjust = me.permissions.includes("inventory.adjust");

  return (
    <>
      <PageHeader
        title="Products"
        actions={
          editable && (
            <Link to="/admin/products/new" className={actionClass}>
              + New product
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Product views" className="flex flex-wrap gap-2">
          {productViews.map((tab) => (
            <Link
              key={tab}
              to="/admin/products"
              search={{ view: tab === "on_site" ? undefined : tab, q: search.q }}
              aria-current={view === tab ? "page" : undefined}
              className={view === tab ? actionClass : secondaryClass}
            >
              {labels[tab]} <span>{counts[tab]}</span>
            </Link>
          ))}
        </nav>
        <form
          key={search.q}
          className="flex min-w-0 flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
            void navigate({ search: { view: search.view, q: q || undefined } });
          }}
        >
          <Field label="Search products">
            <input
              name="q"
              defaultValue={search.q}
              maxLength={80}
              placeholder="Product, size or SKU"
              className={fieldClass}
            />
          </Field>
          <button className={secondaryClass}>Search</button>
        </form>
      </div>
      <div className="mb-3">
        <Feedback message={message || (search.deleted ? "Product deleted." : undefined)} />
      </div>
      {selected && canAdjust && (
        <StockAdjust
          key={`${selected.id}:${search.reason}`}
          row={selected}
          initialReason={search.reason ?? "restock"}
          onSaved={setMessage}
          onClose={() => {
            void navigate({
              search: { ...search, adjust: undefined, reason: undefined },
              replace: true,
            });
          }}
        />
      )}
      <div className="grid gap-3">
        {!products.length && <Panel>{search.q ? "No matching products." : empty[view]}</Panel>}
        {products.map((product) => (
          <Panel key={product.id} className="grid gap-4">
            <div className="flex min-w-0 items-start gap-3">
              {product.image && (
                <img
                  src={product.image.url}
                  alt={product.image.alt}
                  className="size-16 shrink-0 bg-sand object-cover"
                />
              )}
              <div className="grid min-w-0 gap-1">
                <h2 className="break-words font-semibold">{product.displayName}</h2>
                <ProductBadges visible={product.status === "active"} isNew={product.isNew} />
              </div>
            </div>
            <ul className="divide-y divide-hairline text-sm">
              {product.variants
                .filter((variant) => variant.is_active)
                .map((variant) => (
                  <li
                    key={variant.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2"
                  >
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                      <strong className="break-words">{variant.name}</strong>
                      <span>{formatNaira(variant.price_kobo)}</span>
                      <span>
                        Stock <strong>{variant.stock}</strong>
                      </span>
                      {(!variant.stock || variant.isLow) && (
                        <StatusBadge value="failed" label={variant.stock ? "Low" : "Out"} />
                      )}
                    </div>
                    {canAdjust && (
                      <StockButtons
                        onAdjust={(reason) => {
                          setMessage("");
                          void navigate({ search: { ...search, adjust: variant.id, reason } });
                        }}
                      />
                    )}
                  </li>
                ))}
              {!product.variants.some((variant) => variant.is_active) && (
                <li className="text-subtle">No active sizes.</li>
              )}
            </ul>
            <div className="flex flex-wrap gap-2">
              {editable && (
                <Link
                  to="/admin/products/$id"
                  params={{ id: product.id }}
                  className={secondaryClass}
                >
                  Edit
                </Link>
              )}
              <ProductVisibility product={product} editable={editable} />
              <Link
                to="/admin/products/$id"
                params={{ id: product.id }}
                search={{ tab: "stock" }}
                className={secondaryClass}
              >
                Stock history
              </Link>
            </div>
          </Panel>
        ))}
        {history && (
          <section aria-label="Stock history" className="grid gap-3">
            <StockHistory
              history={history}
              page={search.page ?? 1}
              onPage={(page) => {
                void navigate({ search: { ...search, page } });
              }}
            />
          </section>
        )}
      </div>
    </>
  );
}
