import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { CatalogueItem } from "./catalogue";

/**
 * The cart lives in localStorage. Prices here are for DISPLAY ONLY —
 * checkout re-reads prices and stock from the database on the server.
 */
export interface CartLine {
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  unitPriceKobo: number;
  imageUrl: string | null;
  maxQty: number;
  qty: number;
}

interface CartContextValue {
  lines: CartLine[];
  count: number;
  subtotalKobo: number;
  isOpen: boolean;
  ready: boolean;
  open: () => void;
  close: () => void;
  add: (item: CatalogueItem, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
}

const STORAGE_KEY = "jasda.cart.v1";
const MAX_PER_LINE = 99;

const CartContext = createContext<CartContextValue | null>(null);

function load(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    return Array.isArray(parsed)
      ? parsed.filter((l) => l && typeof l.variantId === "string" && l.qty > 0)
      : [];
  } catch {
    return [];
  }
}

function clampQty(qty: number, maxQty: number) {
  return Math.max(0, Math.min(Math.floor(qty), maxQty, MAX_PER_LINE));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Load after mount so server and client render the same first frame.
  useEffect(() => {
    setLines(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* private mode / storage full — cart still works for this visit */
    }
  }, [lines, ready]);

  // Keep tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setLines(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback((item: CatalogueItem, qty = 1) => {
    const { product, variant, image } = item;
    setLines((prev) => {
      const existing = prev.find((l) => l.variantId === variant.id);
      if (existing) {
        return prev.map((l) =>
          l.variantId === variant.id
            ? {
                ...l,
                maxQty: variant.stock,
                unitPriceKobo: variant.priceKobo,
                qty: clampQty(l.qty + qty, variant.stock),
              }
            : l,
        );
      }
      const next = clampQty(qty, variant.stock);
      if (next === 0) return prev;
      return [
        ...prev,
        {
          variantId: variant.id,
          productSlug: product.slug,
          productName: product.name,
          variantName: variant.name,
          unitPriceKobo: variant.priceKobo,
          imageUrl: image?.url ?? null,
          maxQty: variant.stock,
          qty: next,
        },
      ];
    });
    setIsOpen(true);
  }, []);

  const setQty = useCallback((variantId: string, qty: number) => {
    setLines((prev) =>
      prev
        .map((l) => (l.variantId === variantId ? { ...l, qty: clampQty(qty, l.maxQty) } : l))
        .filter((l) => l.qty > 0),
    );
  }, []);

  const remove = useCallback((variantId: string) => {
    setLines((prev) => prev.filter((l) => l.variantId !== variantId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      ready,
      isOpen,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotalKobo: lines.reduce((n, l) => n + l.qty * l.unitPriceKobo, 0),
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      add,
      setQty,
      remove,
      clear,
    }),
    [lines, ready, isOpen, add, setQty, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
