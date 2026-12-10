import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { recordStockMovement } from "@/lib/admin/inventory";
import { movementLabels } from "@/lib/admin/operations-input";
import { actionClass, Feedback, Field, fieldClass, secondaryClass } from "./Fields";
import { Spinner } from "./States";

export function StockAdjust({
  row,
  initialReason,
  onClose,
  onSaved,
}: {
  row: { id: string; productName: string; name: string; stock: number };
  initialReason: "restock" | "damaged";
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [reason, setReason] = useState<keyof typeof movementLabels>(initialReason);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const router = useRouter();
  const add = reason === "restock" || reason === "return";
  const count = reason === "stock_count";
  const preview = count ? Number(quantity) : row.stock + (add ? 1 : -1) * Number(quantity);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    setError("");
    if (!add && !note.trim()) return setError("Please add a note explaining this change.");
    submitting.current = true;
    setBusy(true);
    try {
      const result = await recordStockMovement({
        data: { variantId: row.id, reason, quantity: Number(quantity), note },
      });
      if (!result.ok) return setError(result.message);
      onSaved(
        count && result.data === row.stock
          ? "Count matches, nothing changed."
          : `Stock updated: ${result.data}`,
      );
      await router.invalidate();
      onClose();
    } catch {
      setError("Could not confirm the adjustment. Check movement history before retrying.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <SheetContent
        side="bottom"
        className="max-h-[90dvh] overflow-y-auto rounded-none border-hairline sm:inset-y-0 sm:right-0 sm:left-auto sm:h-dvh sm:max-h-none sm:w-[26rem] sm:border-l"
      >
        <SheetHeader className="mb-4 pr-4 text-left">
          <SheetTitle>Adjust stock</SheetTitle>
          <SheetDescription>
            {row.productName} · {row.name}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="grid gap-3">
          <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
            <Field label="Type">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as typeof reason)}
                className={fieldClass}
              >
                {Object.entries(movementLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={count ? "Counted total" : "Quantity"}>
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                type="number"
                required
                min={count ? 0 : 1}
                max={2147483647}
                className={fieldClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label={add ? "Note (optional)" : "Note (required)"}>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  className={fieldClass}
                />
              </Field>
            </div>
          </fieldset>
          {quantity !== "" && (
            <p className="text-sm text-subtle">
              Stock will go from {row.stock} → {Math.max(0, preview)}
              {preview < 0 ? " · exceeds available stock" : ""}
            </p>
          )}
          <Feedback error={error} />
          <div className="flex flex-wrap gap-2">
            <button className={actionClass} disabled={busy}>
              {busy && <Spinner />} Save adjustment
            </button>
            <button type="button" className={secondaryClass} disabled={busy} onClick={onClose}>
              Close
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
