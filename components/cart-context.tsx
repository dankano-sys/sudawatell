"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CartItem, Product } from "@/lib/types";
import { storagePrice } from "@/lib/products";
import { resolveProductById, useRegistryVersion } from "@/lib/product-store";

type CartContextType = {
  items: CartItem[];
  count: number;
  subtotal: number;
  discount: number;
  total: number;
  promo: string | null;
  applyPromo: (code: string) => boolean;
  removePromo: () => void;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  add: (product: Product, storage: string, color: string, qty?: number) => void;
  remove: (index: number) => void;
  setQty: (index: number, qty: number) => void;
  clear: () => void;
  lastAdded: string | null;
};

const CartContext = createContext<CartContextType | null>(null);
const STORAGE_KEY = "sudatell-cart-v1";
const PROMO_KEY = "sudatell-promo-v1";

const VALID_PROMOS: Record<string, number> = {
  SUDATELL10: 0.1,
  WELCOME15: 0.15,
};

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [promo, setPromo] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const registryVersion = useRegistryVersion(); // totals recompute when products load

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const savedPromo = localStorage.getItem(PROMO_KEY);
      if (savedPromo && VALID_PROMOS[savedPromo]) setPromo(savedPromo);
    } catch {
      // ignore corrupt storage
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (hydrated) {
      if (promo) localStorage.setItem(PROMO_KEY, promo);
      else localStorage.removeItem(PROMO_KEY);
    }
  }, [promo, hydrated]);

  const add = useCallback((product: Product, storage: string, color: string, qty = 1) => {
    setItems((prev) => {
      const existing = prev.findIndex(
        (i) => i.productId === product.id && i.storage === storage && i.color === color
      );
      if (existing >= 0) {
        const next = [...prev];
        next[existing] = { ...next[existing], qty: next[existing].qty + qty };
        return next;
      }
      return [...prev, { productId: product.id, storage, color, qty }];
    });
    setLastAdded(product.id);
  }, []);

  const remove = useCallback((index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const setQty = useCallback((index: number, qty: number) => {
    setItems((prev) =>
      qty <= 0
        ? prev.filter((_, i) => i !== index)
        : prev.map((item, i) => (i === index ? { ...item, qty } : item))
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const applyPromo = useCallback((code: string) => {
    const normalized = code.trim().toUpperCase();
    if (!VALID_PROMOS[normalized]) return false;
    setPromo(normalized);
    return true;
  }, []);

  const removePromo = useCallback(() => setPromo(null), []);

  const { count, subtotal, discount } = useMemo(() => {
    let c = 0;
    let s = 0;
    for (const item of items) {
      const product = resolveProductById(item.productId);
      if (!product) continue;
      c += item.qty;
      s += storagePrice(product, item.storage) * item.qty;
    }
    const d = promo ? Math.round(s * VALID_PROMOS[promo] * 100) / 100 : 0;
    return { count: c, subtotal: s, discount: d };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, promo, registryVersion]);

  const value: CartContextType = {
    items,
    count,
    subtotal,
    discount,
    total: subtotal - discount,
    promo,
    applyPromo,
    removePromo,
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    add,
    remove,
    setQty,
    clear,
    lastAdded,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
