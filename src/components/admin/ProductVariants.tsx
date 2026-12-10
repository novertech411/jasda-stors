import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";

import type { AdminVariant } from "@/server/admin-products";
import { formatNaira } from "@/lib/money";
import { koboToInput, parseNairaToKobo } from "@/lib/admin/money-input";
import { variantInput } from "@/lib/admin/product-input";
import { saveVariant } from "@/lib/admin/products";
import { Panel } from "./AdminShell";
import { actionClass, Feedback, Field, fieldClass, secondaryClass } from "./Fields";
import { StockButtons } from "./ProductControls";
import { Spinner } from "./States";

export function ProductVariants({
  productId,
  variants,
  editable,
  showCost,
  onAdjust,
}: {
  productId: string;
  variants: AdminVariant[];
  editable: boolean;
  showCost: boolean;
  onAdjust?: (id: string, reason: "restock" | "damaged") => void;
}) {
  const [adding, setAdding] = useState(false);
  const active = variants.filter((variant) => variant.is_active);
  const inactive = variants.filter((variant) => !variant.is_active);
  return (
    <Panel title="Variants">
      <div className="grid gap-4">
        {active.map((variant) => (
          <VariantRow key={variant.id} {...{ productId, variant, editable, showCost, onAdjust }} />
        ))}
        {!active.length && !adding && (
          <p className="text-sm text-subtle">
            {inactive.length ? "No active sizes." : "No sizes yet."}
          </p>
        )}
        {inactive.length > 0 && (
          <details className="border border-hairline p-3">
            <summary className="cursor-pointer text-sm font-semibold text-subtle">
              Inactive sizes ({inactive.length})
            </summary>
            <div className="mt-3 grid gap-4">
              {inactive.map((variant) => (
                <VariantRow
                  key={variant.id}
                  {...{ productId, variant, editable, showCost, onAdjust }}
                />
              ))}
            </div>
          </details>
        )}
        {adding && (
          <VariantRow {...{ productId, editable, showCost }} done={() => setAdding(false)} />
        )}
        {editable && (
          <button
            type="button"
            className={secondaryClass + " justify-self-start"}
            onClick={() => setAdding(!adding)}
          >
            {adding ? "Cancel adding size" : "Add size"}
          </button>
        )}
      </div>
    </Panel>
  );
}

function VariantRow({
  productId,
  variant,
  editable,
  showCost,
  onAdjust,
  done,
}: {
  productId: string;
  variant?: AdminVariant;
  editable: boolean;
  showCost: boolean;
  onAdjust?: (id: string, reason: "restock" | "damaged") => void;
  done?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const margin =
    variant?.cost_kobo != null
      ? (((variant.price_kobo - variant.cost_kobo) / variant.price_kobo) * 100).toFixed(1)
      : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editable) return;
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const compare = read("compare");
    const cost = read("cost");
    const compareKobo = parseNairaToKobo(compare);
    const costKobo = parseNairaToKobo(cost);
    setMessage("");
    if ((compare && compareKobo === null) || (cost && costKobo === null)) {
      setError("Enter valid naira amounts with up to two decimal places.");
      return;
    }
    const parsed = variantInput.safeParse({
      id: variant?.id,
      product_id: productId,
      sku: read("sku"),
      name: read("name"),
      size_ml: read("size_ml") ? Number(read("size_ml")) : null,
      price_kobo: parseNairaToKobo(read("price")),
      compare_at_kobo: compareKobo,
      ...(showCost ? { cost_kobo: costKobo } : {}),
      low_stock_threshold: Number(read("low")),
      sort_order: Number(read("sort")),
      is_active: form.has("active"),
      openingStock: variant ? undefined : Number(read("opening")),
    });
    if (!parsed.success) {
      setError(
        compare && compareKobo !== null && compareKobo <= (parseNairaToKobo(read("price")) ?? 0)
          ? "Compare-at price must be higher than price."
          : "Check the size fields. Price must be at least ₦1.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await saveVariant({ data: parsed.data });
      if (!result.ok) {
        setError(result.message);
        await router.invalidate();
        return;
      }
      await router.invalidate();
      setMessage("Size saved.");
      done?.();
    } catch {
      setError("Could not confirm the save. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 border border-hairline p-3">
      {variant && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <strong>{variant.name}</strong>
          <span>{variant.stock} in stock</span>
          {onAdjust && <StockButtons onAdjust={(reason) => onAdjust(variant.id, reason)} />}
          {showCost && (
            <span className="text-subtle">Margin {margin === null ? "—" : margin + "%"}</span>
          )}
        </div>
      )}
      {editable ? (
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
          <Field label="Size name">
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={variant?.name}
              className={fieldClass}
            />
          </Field>
          <Field label="SKU">
            <input
              name="sku"
              required
              maxLength={120}
              defaultValue={variant?.sku}
              className={fieldClass}
            />
          </Field>
          <Field label="Volume (ml)">
            <input
              name="size_ml"
              type="number"
              min={1}
              defaultValue={variant?.size_ml ?? ""}
              className={fieldClass}
            />
          </Field>
          <Field label="Price (₦)">
            <input
              name="price"
              required
              inputMode="decimal"
              defaultValue={variant ? koboToInput(variant.price_kobo) : ""}
              className={fieldClass}
            />
          </Field>
          <Field label="Compare at (₦)">
            <input
              name="compare"
              inputMode="decimal"
              defaultValue={
                variant?.compare_at_kobo != null ? koboToInput(variant.compare_at_kobo) : ""
              }
              className={fieldClass}
            />
          </Field>
          {showCost && (
            <Field label="Unit cost (₦)">
              <input
                name="cost"
                inputMode="decimal"
                defaultValue={variant?.cost_kobo != null ? koboToInput(variant.cost_kobo) : ""}
                className={fieldClass}
              />
            </Field>
          )}
          <Field label="Low stock at">
            <input
              name="low"
              type="number"
              required
              min={0}
              defaultValue={variant?.low_stock_threshold ?? 10}
              className={fieldClass}
            />
          </Field>
          <Field label="Sort order">
            <input
              name="sort"
              type="number"
              required
              defaultValue={variant?.sort_order ?? 0}
              className={fieldClass}
            />
          </Field>
          {!variant && (
            <Field label="Opening stock">
              <input
                name="opening"
                type="number"
                min={0}
                max={100000}
                defaultValue={0}
                className={fieldClass}
              />
            </Field>
          )}
          <label className="self-center text-sm">
            <input type="checkbox" name="active" defaultChecked={variant?.is_active ?? true} />{" "}
            Active
          </label>
        </fieldset>
      ) : (
        variant && (
          <p className="text-sm text-subtle">
            {variant.sku} · {variant.size_ml ? `${variant.size_ml} ml · ` : ""}
            {formatNaira(variant.price_kobo)} · Low stock at {variant.low_stock_threshold} ·{" "}
            {variant.is_active ? "Active" : "Inactive"} · Sort order {variant.sort_order}
            {variant.compare_at_kobo != null
              ? ` · Compare at ${formatNaira(variant.compare_at_kobo)}`
              : ""}
          </p>
        )
      )}
      <Feedback error={error} message={message} />
      {editable && (
        <button className={actionClass + " justify-self-start"} disabled={busy}>
          {busy && <Spinner />} Save size
        </button>
      )}
    </form>
  );
}
