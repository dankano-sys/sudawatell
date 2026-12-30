"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Product } from "@/lib/types";
import { formatPrice, storagePrice } from "@/lib/products";
import { asset } from "@/lib/paths";
import { useCart } from "./cart-context";

export default function ProductDetail({ product }: { product: Product }) {
  const [storage, setStorage] = useState(product.storage[0]);
  const [color, setColor] = useState(product.colors[0].name);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);
  const { add, open } = useCart();
  const router = useRouter();

  const gallery = product.images && product.images.length > 0 ? product.images : [product.image];
  useEffect(() => {
    setImgIndex(0);
  }, [product.id]);

  const price = storagePrice(product, storage);
  const off = product.oldPrice ? Math.round((1 - price / (product.oldPrice + (price - product.price))) * 100) : 0;

  function handleAdd(goToCheckout = false) {
    add(product, storage, color, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
    if (goToCheckout) {
      router.push("/checkout");
    } else {
      open();
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      {/* Gallery */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="card-glow overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-[#191922] to-[#0d0d13] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={asset(gallery[Math.min(imgIndex, gallery.length - 1)])}
            alt={product.name}
            className="aspect-square w-full rounded-2xl object-cover"
          />
        </div>
        {gallery.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {gallery.map((src, i) => (
              <button
                key={`${src}-${i}`}
                onClick={() => setImgIndex(i)}
                aria-label={`Show photo ${i + 1}`}
                className={`overflow-hidden rounded-xl border transition ${
                  i === imgIndex ? "border-accent" : "border-line hover:border-line-2"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset(src)} alt={`Photo ${i + 1}`} className="h-16 w-16 object-cover" />
              </button>
            ))}
          </div>
        )}
        {product.specs && (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              [product.specs.display.split(",")[0], "Display"],
              [product.specs.battery.split(",")[0], "Battery"],
              [product.specs.os.split(",")[0], "Software"],
            ].map(([value, label]) => (
              <div
                key={label}
                className="rounded-2xl border border-line bg-white/[0.03] px-3 py-3 text-center"
              >
                <p className="truncate text-xs font-semibold text-soft" title={value}>
                  {value}
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-widest text-muted">{label}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{product.brand}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{product.name}</h1>
        <p className="mt-2 text-muted">{product.tagline}</p>

        <div className="mt-4 flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1 text-amber-400">
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.96a1 1 0 0 0 .95.69h4.16c.97 0 1.37 1.24.59 1.81l-3.37 2.45a1 1 0 0 0-.36 1.12l1.28 3.95c.3.92-.75 1.69-1.54 1.12l-3.36-2.45a1 1 0 0 0-1.18 0l-3.36 2.45c-.79.57-1.84-.2-1.54-1.12l1.28-3.95a1 1 0 0 0-.36-1.12L2.06 9.39c-.78-.57-.38-1.81.59-1.81h4.16a1 1 0 0 0 .95-.69l1.29-3.96Z" />
            </svg>
            {product.rating.toFixed(1)}
          </span>
          <a href="#reviews" className="text-muted underline-offset-4 hover:text-soft hover:underline">
            {product.reviews.toLocaleString()} reviews
          </a>
          <span className="text-muted">·</span>
          <span className={product.stock > 0 ? "text-mint" : "text-red-400"}>
            {product.stock > 0 ? `In stock · ${product.stock} left` : "Out of stock"}
          </span>
        </div>

        <div className="mt-6 flex items-baseline gap-3">
          <span className="text-4xl font-bold">{formatPrice(price)}</span>
          {product.oldPrice && (
            <>
              <span className="text-lg text-muted line-through">{formatPrice(price + (product.oldPrice - product.price))}</span>
              <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-300">
                Save {formatPrice(product.oldPrice - product.price)}
              </span>
            </>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">
          Or 12 monthly payments of {formatPrice(Math.round((price / 12) * 100) / 100)} with financing.
        </p>

        {/* Storage */}
        {product.category !== "accessory" && (
          <div className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Storage</h2>
              <span className="text-sm text-muted">{storage}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {product.storage.map((option) => {
                const active = option === storage;
                return (
                  <button
                    key={option}
                    onClick={() => setStorage(option)}
                    className={`rounded-xl border px-3 py-3 text-sm transition ${
                      active
                        ? "border-accent bg-accent/10 text-white"
                        : "border-line bg-white/[0.03] text-soft hover:border-line-2"
                    }`}
                  >
                    <span className="block font-semibold">{option}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {formatPrice(storagePrice(product, option))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Color */}
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Color</h2>
            <span className="text-sm text-muted">{color}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {product.colors.map((c) => {
              const active = c.name === color;
              return (
                <button
                  key={c.name}
                  onClick={() => setColor(c.name)}
                  aria-label={c.name}
                  className={`grid h-10 w-10 place-items-center rounded-full border-2 transition ${
                    active ? "border-accent" : "border-white/15 hover:border-white/40"
                  }`}
                >
                  <span
                    className="h-7 w-7 rounded-full border border-black/20"
                    style={{ backgroundColor: c.hex }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Qty + actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-full border border-line bg-white/[0.03]">
            <button
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="grid h-12 w-11 place-items-center text-lg text-muted hover:text-white"
              aria-label="Decrease quantity"
            >
              −
            </button>
            <span className="w-8 text-center font-semibold">{qty}</span>
            <button
              onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
              className="grid h-12 w-11 place-items-center text-lg text-muted hover:text-white"
              aria-label="Increase quantity"
            >
              +
            </button>
          </div>

          <button
            onClick={() => handleAdd(false)}
            disabled={product.stock === 0}
            className="btn-primary flex-1 rounded-full px-6 py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            {added ? "Added to cart ✓" : "Add to cart"}
          </button>
          <button
            onClick={() => handleAdd(true)}
            disabled={product.stock === 0}
            className="btn-ghost rounded-full px-6 py-3.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Buy now
          </button>
        </div>

        <div className="mt-6 grid gap-3 rounded-2xl border border-line bg-card p-4 sm:grid-cols-3">
          {[
            ["Free shipping", "Arrives in 2 business days"],
            product.condition === "Used"
              ? ["6-month warranty", "Covers this certified used device"]
              : ["1-year warranty", "Covers manufacturing defects"],
            ["30-day returns", "Full refund, no restocking fee"],
          ].map(([title, sub]) => (
            <div key={title} className="flex items-center gap-3">
              <svg className="h-5 w-5 shrink-0 text-mint" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 12.75 2.25 2.25L15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
              <div>
                <p className="text-xs font-semibold">{title}</p>
                <p className="text-[11px] text-muted">{sub}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Highlights */}
        <div className="mt-10">
          <h2 className="text-lg font-semibold">Why you&apos;ll love it</h2>
          <ul className="mt-4 space-y-3">
            {product.highlights.map((highlight) => (
              <li key={highlight} className="flex gap-3 text-sm text-soft">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                {highlight}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
