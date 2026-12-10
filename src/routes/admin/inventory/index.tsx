import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { id } from "@/lib/admin/product-input";

export const Route = createFileRoute("/admin/inventory/")({
  validateSearch: z.object({
    low: z
      .union([z.literal(1), z.literal("1")])
      .optional()
      .catch(undefined),
    variant: id.optional().catch(undefined),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/admin/products",
      search: search.variant
        ? { view: "all", adjust: search.variant }
        : search.low
          ? { view: "low_stock" }
          : {},
      replace: true,
    });
  },
});
