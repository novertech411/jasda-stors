import { useState } from "react";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import { actionClass, Feedback, secondaryClass } from "@/components/admin/Fields";
import { ProductBadges, ProductVisibility } from "@/components/admin/ProductControls";
import { ProductDetails } from "@/components/admin/ProductDetails";
import { ProductImages } from "@/components/admin/ProductImages";
import { ProductVariants } from "@/components/admin/ProductVariants";
import { StockAdjust } from "@/components/admin/StockAdjust";
import { StockHistory } from "@/components/admin/StockHistory";
import { AdminError, PageSkeleton, Spinner } from "@/components/admin/States";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { listStockMovements } from "@/lib/admin/inventory";
import { deleteProduct, getProduct, setProductVisibility } from "@/lib/admin/products";
import { id as productId, productTabs, stockAction } from "@/lib/admin/product-input";

const labels = {
  details: "Details",
  sizes: "Sizes & prices",
  photos: "Photos",
  stock: "Stock",
  visibility: "Show on site",
};

export const Route = createFileRoute("/admin/products/$id")({
  validateSearch: z.object({
    tab: z.enum(productTabs).optional().catch(undefined),
    adjust: productId.optional().catch(undefined),
    reason: stockAction.optional().catch(undefined),
    page: z.number().int().min(1).max(1000).optional().catch(undefined),
  }),
  loaderDeps: ({ search: { tab, page } }) => ({ tab, page }),
  loader: async ({ params, deps }) => {
    if (!productId.safeParse(params.id).success) throw notFound();
    const [item, history] = await Promise.all([
      getProduct({ data: { id: params.id } }),
      deps.tab === "stock"
        ? listStockMovements({ data: { productId: params.id, page: deps.page ?? 1 } })
        : null,
    ]);
    if (!item) throw notFound();
    return { ...item, history };
  },
  pendingComponent: () => <PageSkeleton variant="detail" />,
  errorComponent: AdminError,
  component: EditProduct,
});

function EditProduct() {
  const { product } = Route.useLoaderData();
  return <ProductEditor key={product.id} />;
}

function ProductEditor() {
  const { product, categories, history } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const editable = me.permissions.includes("products.edit");
  const canAdjust = me.permissions.includes("inventory.adjust");
  const visible = product.status === "active";
  const tab = search.tab ?? "details";
  const selected = product.variants.find((variant) => variant.id === search.adjust);

  async function confirmDelete() {
    setBusy(true);
    setError("");
    try {
      if (product.hasHistory) {
        const result = await setProductVisibility({ data: { id: product.id, visible: false } });
        if (!result.ok) return setError(result.message);
        setDialog(false);
        await router.invalidate();
      } else {
        const result = await deleteProduct({ data: { id: product.id } });
        if (!result.ok) {
          await router.invalidate();
          return setError(result.message);
        }
        await router.navigate({ to: "/admin/products", search: { view: "all", deleted: true } });
      }
    } catch {
      setError("Could not confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={product.displayName}
        actions={
          <Link className="text-sm underline" to="/admin/products">
            Back to products
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ProductBadges visible={visible} isNew={product.isNew} />
        <ProductVisibility product={product} editable={editable} />
        {editable && (
          <button
            type="button"
            className={secondaryClass + " text-red-800"}
            onClick={() => {
              setError("");
              setDialog(true);
            }}
          >
            {product.hasHistory ? "Delete…" : "Delete"}
          </button>
        )}
      </div>
      {!visible && (
        <p className="mb-4 text-sm text-subtle">Hidden: customers can't see this yet.</p>
      )}
      <nav aria-label="Product editor" className="mb-4 flex flex-wrap gap-2">
        {productTabs.map((item) => (
          <Link
            key={item}
            to="/admin/products/$id"
            params={{ id: product.id }}
            search={{ tab: item === "details" ? undefined : item }}
            aria-current={item === tab ? "page" : undefined}
            className={item === tab ? actionClass : secondaryClass}
          >
            {labels[item]}
          </Link>
        ))}
      </nav>
      <Feedback message={message} />
      {tab === "details" && (
        <ProductDetails
          product={product}
          categories={categories}
          editable={editable}
          onSave={() => router.invalidate()}
        />
      )}
      {tab === "sizes" && (
        <ProductVariants
          productId={product.id}
          variants={product.variants}
          editable={editable}
          showCost={me.permissions.includes("accounting.view")}
          onAdjust={
            canAdjust
              ? (id, reason) => {
                  setMessage("");
                  void navigate({ search: { ...search, adjust: id, reason } });
                }
              : undefined
          }
        />
      )}
      {tab === "photos" && (
        <ProductImages
          productId={product.id}
          slug={product.slug}
          images={product.images}
          editable={editable}
        />
      )}
      {tab === "stock" && history && (
        <StockHistory
          history={history}
          page={search.page ?? 1}
          onPage={(page) => {
            void navigate({ search: { ...search, page } });
          }}
        />
      )}
      {tab === "visibility" && (
        <Panel title="Site visibility">
          <p className="text-sm text-subtle">
            {visible
              ? "Customers can see this product on the site."
              : "To show this product on the site, it needs at least one active size with a price."}
          </p>
        </Panel>
      )}
      {selected && canAdjust && (
        <StockAdjust
          key={`${selected.id}:${search.reason}`}
          row={{ ...selected, productName: product.name }}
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
      <AlertDialog
        open={dialog}
        onOpenChange={(open) => {
          if (!busy) setDialog(open);
        }}
      >
        <AlertDialogContent className="w-[calc(100%_-_2rem)] rounded-none border-hairline sm:rounded-none">
          <AlertDialogTitle>Delete product</AlertDialogTitle>
          <AlertDialogDescription>
            {product.hasHistory
              ? "This product has been sold, so it can't be deleted (your receipts and sales records need it). You can hide it from the site instead."
              : `Delete ${product.displayName} and its photos permanently?`}
          </AlertDialogDescription>
          <Feedback error={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialogCancel className={secondaryClass} disabled={busy}>
              Cancel
            </AlertDialogCancel>
            {(!product.hasHistory || visible) && (
              <button type="button" className={actionClass} disabled={busy} onClick={confirmDelete}>
                {busy && <Spinner />}
                {product.hasHistory ? "Hide from site" : "Delete"}
              </button>
            )}
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
