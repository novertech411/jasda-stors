import { useState, type ChangeEvent } from "react";
import { useRouter } from "@tanstack/react-router";

import { bundledImageSlugs } from "@/lib/catalogue";
import { imageFormats } from "@/lib/admin/product-input";
import {
  addProductImage,
  createImageUpload,
  removeProductImage,
  reorderImages,
  updateImageAlt,
} from "@/lib/admin/products";
import { productImageUrl, supabase } from "@/lib/supabase";
import { Panel } from "./AdminShell";
import { Feedback, Field, fieldClass, secondaryClass } from "./Fields";
import { Spinner } from "./States";

export function ProductImages({
  productId,
  slug,
  images,
  editable,
}: {
  productId: string;
  slug: string;
  editable: boolean;
  images: { id: string; storage_path: string; alt: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update images.");
    } finally {
      try {
        await router.invalidate();
      } finally {
        setBusy("");
      }
    }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    void run("Uploading images…", async () => {
      for (const file of files) {
        const contentType = file.type as keyof typeof imageFormats;
        if (!Object.hasOwn(imageFormats, contentType) || file.size > 5 * 1024 * 1024 || !file.size)
          throw new Error("Choose a WebP, JPEG, PNG or AVIF image up to 5 MB.");
        const signed = await createImageUpload({
          data: { productId, fileName: file.name, contentType, size: file.size },
        });
        if (!signed.ok) throw new Error(signed.message);
        const { path, token } = signed.data;
        const { error } = await supabase.storage
          .from("product-images")
          .uploadToSignedUrl(path, token, file, { contentType });
        if (error) throw new Error(`Could not upload ${file.name}. ${error.message}`);
        const result = await addProductImage({ data: { productId, path, alt: uploadAlt } });
        if (!result.ok) throw new Error(result.message);
      }
      setUploadAlt("");
    });
  }

  function move(index: number, offset: number) {
    const orderedIds = images.map((image) => image.id);
    [orderedIds[index], orderedIds[index + offset]] = [
      orderedIds[index + offset],
      orderedIds[index],
    ];
    return run("Reordering images…", async () => {
      const result = await reorderImages({ data: { productId, orderedIds } });
      if (!result.ok) throw new Error(result.message);
    });
  }

  return (
    <Panel title="Photos" className="grid gap-3">
      {editable && (
        <div className="grid gap-3">
          <label
            className={
              secondaryClass + " w-fit cursor-pointer focus-within:ring-2 focus-within:ring-brand"
            }
          >
            Upload photos
            <input
              type="file"
              aria-label="Upload photos"
              multiple
              accept={Object.keys(imageFormats).join(",")}
              onChange={upload}
              disabled={!!busy}
              className="sr-only"
            />
          </label>
          <p className="text-sm text-subtle">
            JPG, PNG, WebP or AVIF, up to 5 MB. The first photo is the main one.
          </p>
          <Field label="Alt text for new photos">
            <input
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              maxLength={500}
              disabled={!!busy}
              className={fieldClass}
            />
          </Field>
        </div>
      )}
      {bundledImageSlugs.includes(slug) && (
        <p className="text-sm text-subtle">
          This product currently shows bundled images on the site.
        </p>
      )}
      {!images.length && <p className="text-sm text-subtle">No images yet.</p>}
      {images.map((image, index) => (
        <div
          key={image.id}
          className="grid gap-3 border border-hairline p-3 sm:grid-cols-[5rem_1fr]"
        >
          <img
            src={productImageUrl(image.storage_path)}
            alt={image.alt}
            className="size-20 bg-sand object-cover"
          />
          <div className="grid gap-2">
            {editable ? (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const alt = String(new FormData(event.currentTarget).get("alt") ?? "");
                  void run("Saving alt text…", async () => {
                    const result = await updateImageAlt({ data: { id: image.id, alt } });
                    if (!result.ok) throw new Error(result.message);
                  });
                }}
              >
                <div className="min-w-0 flex-1">
                  <Field label="Alt text">
                    <input
                      name="alt"
                      defaultValue={image.alt}
                      maxLength={500}
                      className={fieldClass}
                      disabled={!!busy}
                    />
                  </Field>
                </div>
                <button className={secondaryClass} disabled={!!busy}>
                  Save alt
                </button>
              </form>
            ) : (
              <p className="text-sm text-subtle">{image.alt || "No alt text"}</p>
            )}
            {editable && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!busy || index === 0}
                  className={secondaryClass}
                  onClick={() => move(index, -1)}
                >
                  Move up
                </button>
                <button
                  type="button"
                  disabled={!!busy || index === images.length - 1}
                  className={secondaryClass}
                  onClick={() => move(index, 1)}
                >
                  Move down
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  className={secondaryClass}
                  onClick={() => {
                    if (window.confirm("Delete this image?"))
                      void run("Deleting image…", async () => {
                        const result = await removeProductImage({ data: { id: image.id } });
                        if (!result.ok) throw new Error(result.message);
                      });
                  }}
                >
                  Delete image
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
      {busy && (
        <p className="flex items-center gap-2 text-sm">
          <Spinner />
          {busy}
        </p>
      )}
      <Feedback error={error} />
    </Panel>
  );
}
