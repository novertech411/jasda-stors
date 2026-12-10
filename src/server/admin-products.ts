import { bundledImages } from "@/lib/catalogue-images";
import { STOREFRONT_SUPABASE_URL } from "@/lib/supabase-public-config";
import type { z } from "zod";
import {
  imageFormats,
  type categoryInput,
  type imageInput,
  type productInput,
  type productListInput,
  type uploadInput,
  type variantInput,
} from "@/lib/admin/product-input";
import { AdminActionError } from "./admin-errors";
import { assertPermission, can, type AdminUser } from "./admin-auth";
import { getSupabaseAdmin } from "./supabase-admin";

const VARIANT_COLUMNS =
  "id, sku, name, size_ml, price_kobo, compare_at_kobo, stock, low_stock_threshold, is_active, sort_order";

export interface AdminVariant {
  id: string;
  sku: string;
  name: string;
  size_ml: number | null;
  price_kobo: number;
  compare_at_kobo: number | null;
  cost_kobo?: number | null;
  stock: number;
  low_stock_threshold: number;
  is_active: boolean;
  sort_order: number;
}

interface ProductImage {
  id: string;
  storage_path: string;
  alt: string;
  sort_order: number;
  variant_id: string | null;
}

type ProductRow = Omit<z.infer<typeof productInput>, "id" | "confirmSlugChange"> & {
  id: string;
  category: { id: string; name: string; slug: string } | null;
  variants: (AdminVariant & { sales: { id: string }[]; movements: { id: string }[] })[];
  images: ProductImage[];
};

function productQuery(admin: AdminUser, id?: string) {
  const cost = can(admin.role, "accounting.view") ? ", cost_kobo" : "";
  const query = getSupabaseAdmin().from("products").select(`
    id, name, slug, category_id, short_description, description, status, is_featured, is_best_seller,
    sort_order, seo_title, seo_description, new_until,
    category:product_categories(id, name, slug),
    variants:product_variants(${VARIANT_COLUMNS}${cost}, sales:order_items(id), movements:inventory_movements(id)),
    images:product_images(id, storage_path, alt, sort_order, variant_id)
  `);
  if (id) query.eq("id", id);
  return query
    .neq("variants.movements.reason", "initial")
    .limit(1, { referencedTable: "variants.sales" })
    .limit(1, { referencedTable: "variants.movements" })
    .order("sort_order", { referencedTable: "images" })
    .order("sort_order", { referencedTable: "variants" })
    .order("id", { referencedTable: "images" })
    .returns<ProductRow[]>();
}

function describeProduct(row: ProductRow) {
  const { variants, ...product } = row;
  const activeVariants = variants.filter((variant) => variant.is_active);
  const size =
    activeVariants.length === 1 && activeVariants[0].size_ml ? activeVariants[0].name : null;
  const displayName =
    size && !row.name.toLowerCase().startsWith(size.toLowerCase() + " ")
      ? `${size} ${row.name}`
      : row.name;
  return {
    ...product,
    displayName,
    isNew: Boolean(row.new_until && Date.parse(row.new_until) > Date.now()),
    hasHistory: variants.some((variant) => variant.sales.length || variant.movements.length),
    variants: variants.map(({ sales, movements, ...variant }) => ({
      ...variant,
      isLow: variant.stock <= variant.low_stock_threshold,
    })),
  };
}

export async function listProducts(
  admin: AdminUser,
  input: z.infer<typeof productListInput> = { view: "on_site" },
  adjust?: string,
) {
  assertPermission(admin, "orders.view");
  const { data, error } = await productQuery(admin)
    .limit(1, { referencedTable: "images" })
    .order("sort_order")
    .order("name");
  if (error) throw error;
  const products = data.map(describeProduct);
  const selectedProduct = adjust && products.find((p) => p.variants.some((v) => v.id === adjust));
  const selected = selectedProduct
    ? {
        ...selectedProduct.variants.find((v) => v.id === adjust)!,
        productName: selectedProduct.name,
      }
    : null;
  const q = input.q?.toLowerCase();
  const matching = q
    ? products.filter((product) =>
        [product.name, product.slug, ...product.variants.flatMap((v) => [v.name, v.sku])].some(
          (value) => value.toLowerCase().includes(q),
        ),
      )
    : products;
  const views = {
    on_site: matching.filter((product) => product.status === "active"),
    hidden: matching.filter((product) => product.status !== "active"),
    low_stock: matching.filter(
      (product) =>
        product.status !== "archived" &&
        product.variants.some((variant) => variant.is_active && variant.isLow),
    ),
    all: matching,
  };
  const imageBase = process.env.VITE_SUPABASE_URL || STOREFRONT_SUPABASE_URL;
  return {
    counts: {
      on_site: views.on_site.length,
      hidden: views.hidden.length,
      low_stock: views.low_stock.length,
      all: matching.length,
    },
    products: views[input.view].map(
      ({ id, slug, name, displayName, status, isNew, new_until, variants, hasHistory, images }) => {
        const image = images[0];
        return {
          id,
          slug,
          name,
          displayName,
          status,
          isNew,
          new_until,
          variants,
          hasHistory,
          image: image
            ? {
                url:
                  bundledImages[image.storage_path] ??
                  `${imageBase}/storage/v1/object/public/product-images/${image.storage_path}`,
                alt: image.alt,
              }
            : null,
        };
      },
    ),
    selected,
  };
}

export async function findProductForVariant(admin: AdminUser, id: string) {
  assertPermission(admin, "orders.view");
  const { data, error } = await getSupabaseAdmin()
    .from("product_variants")
    .select("product_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data?.product_id as string | undefined;
}

async function readCategories() {
  const { data, error } = await getSupabaseAdmin()
    .from("product_categories")
    .select("id, name, slug")
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data;
}

export async function listCategories(admin: AdminUser) {
  assertPermission(admin, "products.edit");
  return readCategories();
}

export async function getProduct(admin: AdminUser, id: string) {
  assertPermission(admin, "orders.view");
  const [{ data, error }, categories] = await Promise.all([
    productQuery(admin, id).maybeSingle(),
    readCategories(),
  ]);
  if (error) throw error;
  return data ? { product: describeProduct(data), categories } : null;
}

export async function saveProduct(admin: AdminUser, input: z.infer<typeof productInput>) {
  assertPermission(admin, "products.edit");
  const db = getSupabaseAdmin();
  const { id, confirmSlugChange, status: _status, ...fields } = input;
  let query;
  if (id) {
    const { data: current, error } = await db
      .from("products")
      .select("slug, status")
      .eq("id", id)
      .single();
    if (error) throw error;
    if (current.status === "active" && current.slug !== fields.slug && !confirmSlugChange)
      throw new AdminActionError("Confirm the change to this active product’s web address.");
    query = db
      .from("products")
      .update(fields)
      .eq("id", id)
      .eq("slug", current.slug)
      .eq("status", current.status);
  } else {
    query = db.from("products").insert({ ...fields, status: "draft" });
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23505")
    throw new AdminActionError("That web address is already used by another product.");
  if (error) throw error;
  if (!data) throw new AdminActionError("This product changed. Reload it and try again.");
  return data;
}

export async function saveVariant(admin: AdminUser, input: z.infer<typeof variantInput>) {
  assertPermission(admin, "products.edit");
  const db = getSupabaseAdmin();
  const { id, openingStock, product_id, ...fields } = input;
  const query = id
    ? db.from("product_variants").update(fields).eq("id", id).eq("product_id", product_id)
    : db
        .from("product_variants")
        .insert({ ...fields, product_id, is_active: openingStock ? false : fields.is_active });
  const { data, error } = await query.select("id").single();
  if (error?.code === "23505")
    throw new AdminActionError("That SKU is already used by another size.");
  if (error) throw error;
  if (!id && openingStock) {
    const { error: stockError } = await db.rpc("adjust_stock", {
      p_variant_id: data.id,
      p_delta: openingStock,
      p_reason: "initial",
      p_note: "Opening stock",
      p_order_id: null,
      p_actor: admin.id,
    });
    if (stockError) {
      console.error("[admin] Opening stock", stockError);
      throw new AdminActionError(
        "The size was saved as inactive, but opening stock could not be confirmed. Refresh and check inventory before activating it.",
      );
    }
    if (fields.is_active) {
      const { error: activateError } = await db
        .from("product_variants")
        .update({ is_active: true })
        .eq("id", data.id);
      if (activateError)
        throw new AdminActionError("Opening stock was recorded. Refresh and activate the size.");
    }
  }
  return data;
}

export async function setProductVisibility(admin: AdminUser, id: string, visible: boolean) {
  assertPermission(admin, "products.edit");
  const db = getSupabaseAdmin();
  const { data, error } = await productQuery(admin, id).maybeSingle();
  if (error) throw error;
  if (!data) throw new AdminActionError("This product could not be found.");
  const product = describeProduct(data);
  if (visible && !product.variants.some((variant) => variant.is_active && variant.price_kobo > 0))
    throw new AdminActionError(
      "Add an active size with a price before showing this product on the site.",
    );
  const status = visible ? "active" : product.hasHistory ? "archived" : "draft";
  const { error: updateError } = await db.from("products").update({ status }).eq("id", id);
  if (updateError) throw updateError;
  return null;
}

export async function deleteProduct(admin: AdminUser, id: string) {
  assertPermission(admin, "products.edit");
  const { data, error } = await getSupabaseAdmin().rpc("delete_product", { p_product_id: id });
  if (error?.message.startsWith("HAS_HISTORY"))
    throw new AdminActionError(
      "This product has been sold, so it can't be deleted. Hide it from the site instead.",
    );
  if (error?.message.startsWith("PRODUCT_NOT_FOUND"))
    throw new AdminActionError("This product could not be found.");
  if (error) throw error;
  await removeUnusedObjects(data as string[]);
  return null;
}

export async function saveCategory(admin: AdminUser, input: z.infer<typeof categoryInput>) {
  assertPermission(admin, "products.edit");
  const { data, error } = await getSupabaseAdmin()
    .from("product_categories")
    .insert(input)
    .select("id")
    .single();
  if (error?.code === "23505")
    throw new AdminActionError("That category web address is already used.");
  if (error) throw error;
  return data;
}

async function productSlug(id: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("products")
    .select("slug")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data.slug as string;
}

export async function createImageUpload(admin: AdminUser, input: z.infer<typeof uploadInput>) {
  assertPermission(admin, "products.edit");
  const slug = await productSlug(input.productId);
  const path = `${slug}/${crypto.randomUUID()}.${imageFormats[input.contentType]}`;
  const { data, error } = await getSupabaseAdmin()
    .storage.from("product-images")
    .createSignedUploadUrl(path);
  if (error) throw error;
  return { path, token: data.token };
}

export async function addProductImage(admin: AdminUser, input: z.infer<typeof imageInput>) {
  assertPermission(admin, "products.edit");
  const db = getSupabaseAdmin();
  const slug = await productSlug(input.productId);
  const [folder, file, extra] = input.path.split("/");
  if (folder !== slug || !file || extra !== undefined)
    throw new AdminActionError("Upload the image to this product first.");
  const { data: objects, error } = await db.storage
    .from("product-images")
    .list(folder, { search: file });
  if (error) throw error;
  if (!objects.some((object) => object.name === file && object.id))
    throw new AdminActionError("The uploaded image was not found.");
  if (input.variantId) {
    const { data, error } = await db
      .from("product_variants")
      .select("id")
      .eq("id", input.variantId)
      .eq("product_id", input.productId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new AdminActionError("Choose a size that belongs to this product.");
  }
  const { data: images, error: imageError } = await db
    .from("product_images")
    .select("sort_order, storage_path")
    .eq("product_id", input.productId)
    .order("sort_order", { ascending: false });
  if (imageError) throw imageError;
  if (images.some((image) => image.storage_path === input.path)) return null;
  const insert = await db.from("product_images").insert({
    product_id: input.productId,
    storage_path: input.path,
    alt: input.alt,
    variant_id: input.variantId ?? null,
    sort_order: (images[0]?.sort_order ?? -1) + 1,
  });
  if (insert.error) throw insert.error;
  return null;
}

export async function updateImageAlt(admin: AdminUser, id: string, alt: string) {
  assertPermission(admin, "products.edit");
  const { error } = await getSupabaseAdmin().from("product_images").update({ alt }).eq("id", id);
  if (error) throw error;
  return null;
}

async function removeUnusedObjects(paths: string[]) {
  paths = paths.filter((path) => !Object.hasOwn(bundledImages, path));
  if (!paths.length) return;
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("product_images")
    .select("storage_path")
    .in("storage_path", paths);
  if (error) throw error;
  const used = new Set(data.map((image) => image.storage_path));
  const unused = [...new Set(paths)].filter((path) => !used.has(path));
  if (!unused.length) return;
  const { error: storageError } = await db.storage.from("product-images").remove(unused);
  if (storageError) {
    console.error("[admin] Image cleanup", storageError);
    throw new AdminActionError(
      "The catalogue entry was deleted, but storage cleanup could not be confirmed.",
    );
  }
}

export async function removeProductImage(admin: AdminUser, id: string) {
  assertPermission(admin, "products.edit");
  const { data, error } = await getSupabaseAdmin()
    .from("product_images")
    .delete()
    .eq("id", id)
    .select("storage_path")
    .maybeSingle();
  if (error) throw error;
  if (data) await removeUnusedObjects([data.storage_path]);
  return null;
}

export async function reorderImages(admin: AdminUser, productId: string, orderedIds: string[]) {
  assertPermission(admin, "products.edit");
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("product_images")
    .select("id, product_id, storage_path, alt, variant_id, sort_order")
    .eq("product_id", productId);
  if (error) throw error;
  const images = new Map(data.map((image) => [image.id, image]));
  if (
    orderedIds.length !== images.size ||
    new Set(orderedIds).size !== images.size ||
    orderedIds.some((id) => !images.has(id))
  )
    throw new AdminActionError("The images have changed. Refresh and try again.");
  if (!orderedIds.length) return null;
  for (const [sort_order, id] of orderedIds.entries()) {
    const { error } = await db
      .from("product_images")
      .update({ sort_order })
      .eq("id", id)
      .eq("product_id", productId);
    if (error) throw error;
  }
  return null;
}
