"use client";

import Link from "next/link";
import { Product } from "@/lib/types";
import { formatPrice } from "@/lib/products";
import { productHref } from "@/lib/product-store";
import { asset } from "@/lib/paths";

export default function ProductCard({ product }: { product: Product }) {
  const off = product.oldPrice ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;

  return (
    <Link
      href={productHref(product)}
      className="card-glow group fade-up relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card transition duration-300 hover:-translate-y-1 hover:border-line-2"
    >
      <div className="relative aspect-square overflow-hidden bg-gradient-to-b from-[#1a1a24] to-[#101016]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset(product.image)}
          alt={product.name}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex gap-2">
          {product.badge && (
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                product.badge === "Deal"
                  ? "bg-mint/15 text-mint"
                  : product.badge === "New"
                    ? "bg-accent/15 text-[#9db1ff]"
                    : product.badge === "Used"
                      ? "bg-amber-400/15 text-amber-300"
                      : "bg-accent-2/15 text-[#d5a8ff]"
              }`}
            >
              {product.badge}
            </span>
          )}
          {off > 0 && (
            <span className="rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-300">
              −{off}%
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">{product.brand}</p>
        <h3 className="mt-1 font-semibold leading-snug group-hover:text-accent">{product.name}</h3>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <span className="flex items-center gap-0.5 text-amber-400">
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.96a1 1 0 0 0 .95.69h4.16c.97 0 1.37 1.24.59 1.81l-3.37 2.45a1 1 0 0 0-.36 1.12l1.28 3.95c.3.92-.75 1.69-1.54 1.12l-3.36-2.45a1 1 0 0 0-1.18 0l-3.36 2.45c-.79.57-1.84-.2-1.54-1.12l1.28-3.95a1 1 0 0 0-.36-1.12L2.06 9.39c-.78-.57-.38-1.81.59-1.81h4.16a1 1 0 0 0 .95-.69l1.29-3.96Z" />
            </svg>
            {product.rating.toFixed(1)}
          </span>
          <span>·</span>
          <span>{product.reviews.toLocaleString()} reviews</span>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-lg font-bold">{formatPrice(product.price)}</span>
          {product.oldPrice && (
            <span className="text-sm text-muted line-through">{formatPrice(product.oldPrice)}</span>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between pt-4">
          <div className="flex items-center gap-1.5">
            {product.colors.slice(0, 4).map((color) => (
              <span
                key={color.name}
                title={color.name}
                className="h-3.5 w-3.5 rounded-full border border-white/30"
                style={{ backgroundColor: color.hex }}
              />
            ))}
            {product.colors.length > 4 && (
              <span className="text-[11px] text-muted">+{product.colors.length - 4}</span>
            )}
          </div>
          <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-soft transition group-hover:border-accent/60 group-hover:text-accent">
            View →
          </span>
        </div>
      </div>
    </Link>
  );
}
