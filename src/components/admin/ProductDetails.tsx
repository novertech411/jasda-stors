import { localDateTime } from "@/lib/admin/date-input";
import { useState, type FormEvent } from "react";

import { Panel } from "./AdminShell";
import { actionClass, Feedback, Field, fieldClass, secondaryClass } from "./Fields";
import { Spinner } from "./States";
import { productInput } from "@/lib/admin/product-input";
import { saveCategory, saveProduct } from "@/lib/admin/products";

type Details = Omit<ReturnType<typeof productInput.parse>, "confirmSlugChange">;
type Category = { id: string; name: string; slug: string };

export function ProductDetails({
  product,
  categories,
  editable,
  onSave,
}: {
  product?: Details;
  categories: Category[];
  editable: boolean;
  onSave: (id: string) => Promise<unknown>;
}) {
  const [newUntil, setNewUntil] = useState(
    product?.new_until ? localDateTime(new Date(product.new_until)) : "",
  );
  const [categoryId, setCategoryId] = useState(product?.category_id ?? "");
  const [addedCategories, setAddedCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [savedSlug, setSavedSlug] = useState(product?.slug);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editable) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const slug = read("slug");
    const needsConfirm = product?.status === "active" && savedSlug !== slug;
    if (
      needsConfirm &&
      !window.confirm("Change this active product’s web address? Existing links will stop working.")
    )
      return;
    const parsed = productInput.safeParse({
      id: product?.id,
      slug,
      name: read("name"),
      category_id: categoryId || null,
      short_description: read("short_description"),
      description: read("description"),
      status: product?.status ?? "draft",
      sort_order: Number(read("sort_order")),
      is_featured: form.has("is_featured"),
      is_best_seller: form.has("is_best_seller"),
      seo_title: read("seo_title") || null,
      seo_description: read("seo_description") || null,
      new_until: newUntil ? new Date(newUntil).toISOString() : null,
      confirmSlugChange: needsConfirm,
    });
    setError("");
    setMessage("");
    if (!parsed.success) {
      setError("Check the details. Use lowercase letters, numbers and hyphens in the web address.");
      return;
    }
    setBusy(true);
    try {
      const result = await saveProduct({ data: parsed.data });
      if (!result.ok) return setError(result.message);
      setSavedSlug(parsed.data.slug);
      setMessage("Product saved.");
      await onSave(result.data.id);
    } catch {
      setError("Could not confirm the save. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  async function addCategory() {
    const name = window.prompt("Category name")?.trim();
    if (!name) return;
    const slug = window
      .prompt(
        "Category web address",
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
      )
      ?.trim();
    if (!slug) return;
    setBusy(true);
    setError("");
    try {
      const result = await saveCategory({ data: { name, slug } });
      if (!result.ok) return setError(result.message);
      setAddedCategories((items) => [...items, { id: result.data.id, name, slug }]);
      setCategoryId(result.data.id);
    } catch {
      setError("Could not save the category. Check its name and web address.");
    } finally {
      setBusy(false);
    }
  }

  const allCategories = [
    ...categories,
    ...addedCategories.filter((item) => !categories.some((category) => category.id === item.id)),
  ];
  return (
    <form onSubmit={submit} className="grid gap-4">
      <Panel title="Details">
        <fieldset disabled={!editable || busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Field label="Name">
            <input
              name="name"
              required
              maxLength={200}
              defaultValue={product?.name}
              className={fieldClass}
            />
          </Field>
          <Field label="Web address (slug)">
            <input
              name="slug"
              required
              maxLength={120}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              defaultValue={product?.slug}
              className={fieldClass}
            />
          </Field>
          <div className="grid gap-2">
            <Field label="Category">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={fieldClass}
              >
                <option value="">None</option>
                {allCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            {editable && (
              <button
                type="button"
                className={secondaryClass + " justify-self-start"}
                onClick={addCategory}
              >
                Add category
              </button>
            )}
          </div>
          <div className="grid gap-4">
            <Field label="Sort order">
              <input
                name="sort_order"
                type="number"
                required
                defaultValue={product?.sort_order ?? 0}
                className={fieldClass}
              />
            </Field>
          </div>
          <Field label="Short description">
            <textarea
              name="short_description"
              defaultValue={product?.short_description ?? ""}
              className={fieldClass}
            />
          </Field>
          <Field label="Description">
            <textarea
              name="description"
              rows={3}
              defaultValue={product?.description ?? ""}
              className={fieldClass}
            />
          </Field>
          <Field label="SEO title">
            <input
              name="seo_title"
              defaultValue={product?.seo_title ?? ""}
              className={fieldClass}
            />
          </Field>
          <Field label="SEO description">
            <textarea
              name="seo_description"
              defaultValue={product?.seo_description ?? ""}
              className={fieldClass}
            />
          </Field>
          <label className="text-sm">
            <input type="checkbox" name="is_featured" defaultChecked={product?.is_featured} />{" "}
            Featured
          </label>
          <label className="text-sm">
            <input type="checkbox" name="is_best_seller" defaultChecked={product?.is_best_seller} />{" "}
            Best seller
          </label>
        </fieldset>
      </Panel>
      <Panel title="Mark as NEW">
        <fieldset disabled={!editable || busy} className="grid gap-3">
          <Field label="Show until">
            <input
              type="datetime-local"
              value={newUntil}
              onChange={(e) => setNewUntil(e.target.value)}
              className={fieldClass + " max-w-xs"}
            />
          </Field>
          {editable && (
            <div className="flex flex-wrap gap-2">
              {[7, 14, 30].map((days) => (
                <button
                  type="button"
                  className={secondaryClass}
                  key={days}
                  onClick={() => {
                    const date = new Date();
                    date.setDate(date.getDate() + days);
                    setNewUntil(localDateTime(date));
                  }}
                >
                  {days} days
                </button>
              ))}
              <button type="button" className={secondaryClass} onClick={() => setNewUntil("")}>
                Clear
              </button>
            </div>
          )}
        </fieldset>
      </Panel>
      <Feedback error={error} message={message} />
      {editable && (
        <button className={actionClass + " justify-self-start"} disabled={busy}>
          {busy && <Spinner />} Save product
        </button>
      )}
    </form>
  );
}
