import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { setProductVisibility } from "@/lib/admin/products";
import { Feedback, secondaryClass } from "./Fields";
import { Spinner } from "./States";

export function ProductBadges({ visible, isNew }: { visible: boolean; isNew: boolean }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs font-semibold">
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-1 ${visible ? "bg-gold-tint text-ink" : "bg-sand text-subtle"}`}
      >
        <span
          aria-hidden
          className={`size-2 rounded-full ${visible ? "bg-brand-deep" : "bg-subtle"}`}
        />
        {visible ? "On site" : "Hidden"}
      </span>
      {isNew && <span className="bg-brand px-2 py-1 text-ink">NEW</span>}
    </div>
  );
}

export function StockButtons({ onAdjust }: { onAdjust: (reason: "restock" | "damaged") => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button className={secondaryClass} type="button" onClick={() => onAdjust("restock")}>
        + Add
      </button>
      <button className={secondaryClass} type="button" onClick={() => onAdjust("damaged")}>
        − Remove
      </button>
    </div>
  );
}

export function ProductVisibility({
  product,
  editable,
}: {
  product: { id: string; slug: string; status: string };
  editable: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const visible = product.status === "active";

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const result = await setProductVisibility({ data: { id: product.id, visible: !visible } });
      if (!result.ok) setError(result.message);
      else await router.invalidate();
    } catch {
      setError("Could not confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {editable && (
        <button type="button" className={secondaryClass} disabled={busy} onClick={toggle}>
          {busy && <Spinner />}
          {visible ? "Hide from site" : "Show on site"}
        </button>
      )}
      {visible && (
        <Link to="/products/$slug" params={{ slug: product.slug }} className={secondaryClass}>
          View on site
        </Link>
      )}
      {error && (
        <div className="basis-full">
          <Feedback error={error} />
        </div>
      )}
    </>
  );
}
