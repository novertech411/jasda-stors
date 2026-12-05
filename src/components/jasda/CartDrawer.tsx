import { Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useCart } from "@/lib/cart";
import { formatNaira } from "@/lib/money";

export function CartDrawer() {
  const { lines, isOpen, close, setQty, remove, clear, subtotalKobo, count } = useCart();

  return (
    <Sheet open={isOpen} onOpenChange={(o) => (o ? null : close())}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 bg-background p-0 sm:max-w-md"
      >
        <div className="border-b border-hairline px-6 py-5">
          <SheetTitle className="font-display text-2xl uppercase tracking-[0.02em] text-ink">
            Your Bag{count > 0 ? ` (${count})` : ""}
          </SheetTitle>
          <SheetDescription className="sr-only">Items in your shopping bag</SheetDescription>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <ShoppingBag className="h-8 w-8 text-subtle" strokeWidth={1.4} />
            <p className="font-serif text-2xl text-ink">Your bag is empty</p>
            <p className="max-w-xs text-[13px] text-subtle">
              Pure cold-pressed coconut oil in 30ml, 100ml and 500ml sizes.
            </p>
            <Link
              to="/shop"
              onClick={close}
              className="mt-2 bg-ink px-8 py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink"
            >
              Shop Now
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-hairline overflow-y-auto px-6">
              {lines.map((line) => (
                <li key={line.variantId} className="flex gap-4 py-5">
                  <div className="h-24 w-20 shrink-0 bg-cream">
                    {line.imageUrl ? (
                      <img
                        src={line.imageUrl}
                        alt=""
                        className="h-full w-full object-contain p-1.5"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold uppercase tracking-[0.04em] text-ink">
                          {line.productName}
                        </p>
                        <p className="mt-0.5 text-[12px] text-subtle">{line.variantName}</p>
                      </div>
                      <p className="shrink-0 text-[13px] font-medium text-ink">
                        {formatNaira(line.unitPriceKobo * line.qty)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center border border-hairline">
                        <button
                          type="button"
                          aria-label={`Decrease ${line.variantName} quantity`}
                          onClick={() => setQty(line.variantId, line.qty - 1)}
                          className="grid h-8 w-8 place-items-center text-ink hover:bg-sand"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span
                          className="w-8 text-center text-[13px] tabular-nums"
                          aria-live="polite"
                        >
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${line.variantName} quantity`}
                          disabled={line.qty >= line.maxQty}
                          onClick={() => setQty(line.variantId, line.qty + 1)}
                          className="grid h-8 w-8 place-items-center text-ink hover:bg-sand disabled:opacity-30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.variantId)}
                        className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-subtle hover:text-ink"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                    {line.qty >= line.maxQty ? (
                      <p className="mt-1 text-[11px] text-brand-deep">
                        Only {line.maxQty} in stock
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>

            <div className="border-t border-hairline bg-cream px-6 py-5">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                  Subtotal
                </span>
                <span className="text-lg font-medium text-ink">{formatNaira(subtotalKobo)}</span>
              </div>
              <p className="mt-1 text-[12px] text-subtle">
                Delivery and discounts are calculated at checkout.
              </p>
              <a
                href="/checkout"
                className="mt-4 block w-full bg-ink py-4 text-center text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink"
              >
                Checkout
              </a>
              <button
                type="button"
                onClick={clear}
                className="mt-3 w-full text-center text-[11px] uppercase tracking-[0.18em] text-subtle underline-offset-4 hover:text-ink hover:underline"
              >
                Clear bag
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
