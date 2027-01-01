"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart-context";
import { storagePrice, formatPrice } from "@/lib/products";
import { resolveProductById, productHref } from "@/lib/product-store";
import { asset } from "@/lib/paths";

export default function CartPage() {
  const { items, remove, setQty, subtotal, discount, total, promo, applyPromo, removePromo, clear } =
    useCart();
  const [code, setCode] = useState("");
  const [promoError, setPromoError] = useState("");

  function submitPromo(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    const ok = applyPromo(code);
    setPromoError(ok ? "" : "That code is not valid. Try SUDATELL10.");
    if (ok) setCode("");
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-4 py-32 text-center sm:px-6">
        <div className="grid h-20 w-20 place-items-center rounded-full border border-line bg-white/[0.03]">
          <svg className="h-9 w-9 text-muted" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold">Your cart is empty</h1>
        <p className="max-w-sm text-sm text-muted">
          Looks like you haven&apos;t added a phone yet. Explore the catalog and find your next device.
        </p>
        <Link href="/products" className="btn-primary rounded-full px-8 py-3 text-sm font-semibold">
          Shop phones
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Your cart</h1>
      <p className="mt-2 text-sm text-muted">
        {items.length} {items.length === 1 ? "item" : "items"} in your cart
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          <ul className="divide-y divide-line border-y border-line">
            {items.map((item, index) => {
              const product = resolveProductById(item.productId);
              if (!product) return null;
              const unit = storagePrice(product, item.storage);
              return (
                <li key={`${item.productId}-${item.storage}-${item.color}`} className="flex gap-5 py-6">
                  <Link href={productHref(product)} className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset(product.image)}
                      alt={product.name}
                      className="h-28 w-28 rounded-2xl border border-line object-cover"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-widest text-muted">{product.brand}</p>
                        <Link
                          href={productHref(product)}
                          className="mt-0.5 block font-semibold hover:text-accent"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-1 text-sm text-muted">
                          {item.storage} · {item.color}
                        </p>
                      </div>
                      <button
                        onClick={() => remove(index)}
                        className="text-sm text-muted transition hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-4">
                      <div className="flex items-center rounded-full border border-line">
                        <button
                          onClick={() => setQty(index, item.qty - 1)}
                          className="grid h-9 w-9 place-items-center text-muted hover:text-white"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="w-9 text-center text-sm font-semibold">{item.qty}</span>
                        <button
                          onClick={() => setQty(index, item.qty + 1)}
                          className="grid h-9 w-9 place-items-center text-muted hover:text-white"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{formatPrice(unit * item.qty)}</p>
                        {item.qty > 1 && (
                          <p className="text-xs text-muted">{formatPrice(unit)} each</p>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 flex items-center justify-between">
            <Link href="/products" className="text-sm font-medium text-soft hover:text-accent">
              ← Continue shopping
            </Link>
            <button
              onClick={() => {
                if (confirm("Remove all items from your cart?")) clear();
              }}
              className="text-sm text-muted transition hover:text-red-400"
            >
              Clear cart
            </button>
          </div>
        </div>

        <aside>
          <div className="sticky top-24 rounded-2xl border border-line bg-card p-6">
            <h2 className="font-semibold">Order summary</h2>

            <form onSubmit={submitPromo} className="mt-4">
              <label htmlFor="promo" className="text-xs font-medium text-muted">
                Promo code
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="promo"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setPromoError("");
                  }}
                  placeholder="SUDATELL10"
                  className="w-full rounded-full border border-line bg-white/[0.03] px-4 py-2.5 text-sm uppercase placeholder:normal-case placeholder:text-muted focus:border-accent/60 focus:outline-none"
                />
                <button type="submit" className="btn-ghost rounded-full px-5 py-2.5 text-sm font-medium">
                  Apply
                </button>
              </div>
              {promoError && <p className="mt-2 text-xs text-red-400">{promoError}</p>}
              {promo && (
                <p className="mt-2 flex items-center justify-between text-xs text-mint">
                  <span>
                    {promo} applied — {Math.round((discount / subtotal) * 100)}% off
                  </span>
                  <button type="button" onClick={removePromo} className="underline underline-offset-2">
                    Remove
                  </button>
                </p>
              )}
            </form>

            <dl className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium">{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd className="font-medium text-mint">Free</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Discount</dt>
                  <dd className="font-medium text-mint">−{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-3 text-base">
                <dt className="font-semibold">Total</dt>
                <dd className="font-bold">{formatPrice(total)}</dd>
              </div>
              <p className="text-xs text-muted">Tax calculated at checkout.</p>
            </dl>

            <Link
              href="/checkout"
              className="btn-primary mt-6 block rounded-full py-3 text-center font-semibold"
            >
              Proceed to checkout
            </Link>

            <div className="mt-5 space-y-2.5 border-t border-line pt-5 text-xs text-muted">
              {["Free 2-day shipping on every order", "30-day money-back returns", "Secure encrypted checkout"].map(
                (line) => (
                  <p key={line} className="flex items-center gap-2">
                    <svg className="h-3.5 w-3.5 text-mint" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                    </svg>
                    {line}
                  </p>
                )
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
