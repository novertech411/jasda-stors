import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import { ProductDetails } from "@/components/admin/ProductDetails";
import { AdminError, PageSkeleton } from "@/components/admin/States";
import { listCategories } from "@/lib/admin/products";

export const Route = createFileRoute("/admin/products/new")({
  loader: ({ context }) =>
    context.me.permissions.includes("products.edit") ? listCategories() : [],
  pendingComponent: () => <PageSkeleton variant="detail" />,
  errorComponent: AdminError,
  component: NewProduct,
});

function NewProduct() {
  const categories = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader
        title="New product"
        actions={
          <Link to="/admin/products" className="text-sm underline">
            Back to products
          </Link>
        }
      />
      {me.permissions.includes("products.edit") ? (
        <ProductDetails
          categories={categories}
          editable
          onSave={(id) => navigate({ to: "/admin/products/$id", params: { id } })}
        />
      ) : (
        <Panel>You have read-only access to products.</Panel>
      )}
    </>
  );
}
