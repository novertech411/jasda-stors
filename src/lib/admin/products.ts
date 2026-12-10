import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { adminMiddleware } from "./middleware";
import { guard } from "./guard";
import {
  categoryInput,
  id,
  imageInput,
  productInput,
  productListInput,
  uploadInput,
  variantInput,
} from "./product-input";

export const listProducts = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(productListInput.extend({ adjust: id.optional() }).default({}))
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-products");
    return server.listProducts(context.admin, data, data.adjust);
  });

export const getProduct = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(z.object({ id }))
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-products");
    return server.getProduct(context.admin, data.id);
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(productInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.saveProduct(context.admin, data);
    }),
  );

export const saveVariant = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(variantInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.saveVariant(context.admin, data);
    }),
  );

export const setProductVisibility = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id, visible: z.boolean() }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.setProductVisibility(context.admin, data.id, data.visible);
    }),
  );

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.deleteProduct(context.admin, data.id);
    }),
  );

export const listCategories = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const server = await import("@/server/admin-products");
    return server.listCategories(context.admin);
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(categoryInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.saveCategory(context.admin, data);
    }),
  );

export const createImageUpload = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(uploadInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.createImageUpload(context.admin, data);
    }),
  );

export const addProductImage = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(imageInput)
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.addProductImage(context.admin, data);
    }),
  );

export const updateImageAlt = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id, alt: z.string().trim().max(500) }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.updateImageAlt(context.admin, data.id, data.alt);
    }),
  );

export const removeProductImage = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ id }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.removeProductImage(context.admin, data.id);
    }),
  );

export const reorderImages = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator(z.object({ productId: id, orderedIds: z.array(id) }))
  .handler(async ({ data, context }) =>
    guard(async () => {
      const server = await import("@/server/admin-products");
      return server.reorderImages(context.admin, data.productId, data.orderedIds);
    }),
  );

export const findProductForVariant = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator(z.object({ id }))
  .handler(async ({ data, context }) => {
    const server = await import("@/server/admin-products");
    return server.findProductForVariant(context.admin, data.id);
  });
