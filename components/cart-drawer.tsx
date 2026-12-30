"use client";

import Link from "next/link";
import { useCart } from "./cart-context";
import { storagePrice, formatPrice } from "@/lib/products";
import { resolveProductById, productHref } from "@/lib/product-store";
import { asset } from "@/lib/paths";

export default function CartDrawer() {
  const { items, isOpen, close, remove, setQty, subtotal } = useCart();

  return (
    <>
      <div
        onClick={close}
        className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl transition-transform duration-300 ease-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
        aria-label="Shopping cart"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">
            Your cart <span className="text-sm font-normal text-muted">({items.length})</span>
          </h2>
          <button
            onClick={close}
            aria-label="Close cart"
            className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-white/5"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="grid h-20 w-20 place-items-center rounded-full border border-line bg-white/[0.03]">
              <svg className="h-9 w-9 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z" />
              </svg>
            </div>
            <div>
              <p className="font-semibold">Your cart is empty</p>
              <p className="mt-1 text-sm text-muted">Add a phone or accessory and it will show up here.</p>
            </div>
            <Link
              href="/products"
              onClick={close}
              className="btn-primary rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              Browse phones
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-5">
              {items.map((item, index) => {
                const product = resolveProductById(item.productId);
                if (!product) return null;
                return (
                  <li key={`${item.productId}-${item.storage}-${item.color}`} className="flex gap-4 py-4">
                    <Link href={productHref(product)} onClick={close} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset(product.image)}
                        alt={product.name}
                        className="h-24 w-24 rounded-xl border border-line object-cover"
                      />
                    </Link>
                    <div className="flex flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={productHref(product)}
                          onClick={close}
                          className="text-sm font-semibold leading-snug hover:text-accent"
                        >
                          {product.name}
                        </Link>
                        <button
                          onClick={() => remove(index)}
                          aria-label={`Remove ${product.name}`}
                          className="text-muted transition hover:text-red-400"
                        >
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                          </svg>
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.storage} · {item.color}
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <div className="flex items-center rounded-full border border-line">
                          <button
                            onClick={() => setQty(index, item.qty - 1)}
                            className="grid h-7 w-7 place-items-center text-muted hover:text-white"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="w-7 text-center text-sm">{item.qty}</span>
                          <button
                            onClick={() => setQty(index, item.qty + 1)}
                            className="grid h-7 w-7 place-items-center text-muted hover:text-white"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-sm font-semibold">{formatPrice(storagePrice(product, item.storage) * item.qty)}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-line bg-card/60 px-5 py-4">
              <div className="flex items-center justify-between text-sm text-muted">
                <span>Subtotal</span>
                <span className="text-base font-semibold text-white">{formatPrice(subtotal)}</span>
              </div>
              <p className="mt-1 text-xs text-muted">Shipping and taxes calculated at checkout.</p>
              <Link
                href="/cart"
                onClick={close}
                className="btn-ghost mt-4 block rounded-full py-2.5 text-center text-sm font-semibold"
              >
                View cart
              </Link>
              <Link
                href="/checkout"
                onClick={close}
                className="btn-primary mt-2 block rounded-full py-2.5 text-center text-sm font-semibold"
              >
                Checkout · {formatPrice(subtotal)}
              </Link>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
