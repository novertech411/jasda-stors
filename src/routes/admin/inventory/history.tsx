import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { id } from "@/lib/admin/product-input";
import { findProductForVariant } from "@/lib/admin/products";

export const Route = createFileRoute("/admin/inventory/history")({
  validateSearch: z.object({ variant: id.optional().catch(undefined) }),
  beforeLoad: async ({ search }) => {
    const product = search.variant
      ? await findProductForVariant({ data: { id: search.variant } })
      : undefined;
    if (product)
      throw redirect({
        to: "/admin/products/$id",
        params: { id: product },
        search: { tab: "stock" },
        replace: true,
      });
    throw redirect({ to: "/admin/products", replace: true });
  },
});
