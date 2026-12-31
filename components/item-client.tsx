"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { catalog, formatPrice } from "@/lib/products";
import { resolveProductBySlug, productHref, useDbProducts, isRegistryLoaded, dedupeDbFirst } from "@/lib/product-store";
import ProductDetail from "@/components/product-detail";
import ProductCard from "@/components/product-card";
import { LoadingBlock } from "@/components/order-ui";

/**
 * Detail page for dashboard-managed products (static export can't create
 * new /products/<slug>/ pages at runtime, so admin products render here
 * at /item/?slug=...).
 *
 * Dashboard rows win: once the product registry has loaded, a slug managed
 * in the dashboard (e.g. an imported catalog product) renders HERE with live
 * stock and price. Only slugs that exist purely in the built-in catalog
 * redirect to their static page.
 */
export default function ItemClient() {
  const params = useSearchParams();
  const slug = params.get("slug") ?? "";
  const dbProducts = useDbProducts(); // subscribes + triggers the registry load
  const registryReady = isRegistryLoaded();

  const dbProduct = slug
    ? dbProducts.find((p) => p.slug === slug && p.active !== false)
    : undefined;
  const staticProduct = catalog.find((p) => p.slug === slug);

  if (dbProduct) {
    return <ItemDetail product={dbProduct} />;
  }

  // Registry still loading — wait for it before deciding; redirecting now
  // would bounce imported products to their stale static twin.
  if (!registryReady) {
    return <LoadingBlock />;
  }

  if (staticProduct && typeof window !== "undefined") {
    window.location.replace(productHref(staticProduct));
    return (
      <div className="py-32 text-center text-sm text-muted">Opening {staticProduct.name}…</div>
    );
  }

  if (!slug || !staticProduct) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <p className="text-sm text-muted">
          This item may have been removed, or the link is incomplete.
        </p>
        <Link href="/products" className="btn-primary mt-2 rounded-full px-8 py-3 text-sm font-semibold">
          Browse phones
        </Link>
      </div>
    );
  }

  // Static-only slug, prerendering context (no window) — render nothing.
  return <LoadingBlock />;
}

function ItemDetail({ product }: { product: NonNullable<ReturnType<typeof resolveProductBySlug>> }) {
  const related = dedupeDbFirst(
    catalog.filter((p) => p.slug !== product.slug && p.brand === product.brand)
  ).slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav className="mb-6 flex items-center gap-2 text-xs text-muted">
        <Link href="/" className="hover:text-soft">Home</Link>
        <span>/</span>
        <Link href="/products" className="hover:text-soft">Phones</Link>
        <span>/</span>
        <span className="text-soft">{product.name}</span>
      </nav>

      <ProductDetail product={product} />

      <div className="mt-16 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">
            About this {product.category === "accessory" ? "accessory" : "phone"}
          </h2>
          <p className="mt-4 leading-relaxed text-soft">
            {product.description || product.tagline}
          </p>

          {product.specs && (
            <>
              <h2 className="mt-10 text-xl font-semibold">Tech specs</h2>
              <div className="mt-4 overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-sm">
                  <tbody>
                    {[
                      ["Display", product.specs.display],
                      ["Chip", product.specs.chip],
                      ["Camera", product.specs.camera],
                      ["Battery", product.specs.battery],
                      ["Operating system", product.specs.os],
                      ["Weight", product.specs.weight],
                      ["Storage options", product.storage.join(", ")],
                      ["Colors", product.colors.map((c) => c.name).join(", ")],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value], i) => (
                        <tr key={label} className={i % 2 === 0 ? "bg-white/[0.02]" : ""}>
                          <th className="w-40 px-4 py-3 text-left align-top font-medium text-muted">{label}</th>
                          <td className="px-4 py-3 text-soft">{value}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h2 className="mt-10 text-xl font-semibold">What&apos;s in the box</h2>
          <ul className="mt-4 grid grid-cols-2 gap-3 text-sm text-soft">
            {(product.category === "accessory"
              ? [product.name, "Quick start guide", "Warranty card"]
              : [
                  `${product.name} (unlocked)`,
                  "USB-C charging cable",
                  "SIM ejector tool",
                  "Quick start guide",
                  product.condition === "Used" ? "6-month warranty card" : "1-year warranty card",
                  "Free protective case",
                ]
            ).map((item) => (
              <li key={item} className="rounded-xl border border-line bg-card px-4 py-3">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Why this price is right</h2>
          <div className="mt-4 rounded-2xl border border-line bg-card p-6">
            <div className="flex items-center gap-4">
              <span className="text-4xl font-bold">{product.rating.toFixed(1)}</span>
              <div>
                <div className="flex gap-0.5 text-amber-400">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <svg key={i} className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.96a1 1 0 0 0 .95.69h4.16c.97 0 1.37 1.24.59 1.81l-3.37 2.45a1 1 0 0 0-.36 1.12l1.28 3.95c.3.92-.75 1.69-1.54 1.12l-3.36-2.45a1 1 0 0 0-1.18 0l-3.36 2.45c-.79.57-1.84-.2-1.54-1.12l1.28-3.95a1 1 0 0 0-.36-1.12L2.06 9.39c-.78-.57-.38-1.81.59-1.81h4.16a1 1 0 0 0 .95-.69l1.29-3.96Z" />
                    </svg>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted">
                  Listed at {formatPrice(product.price)} · {product.stock > 0 ? `${product.stock} in stock` : "currently out of stock"}
                </p>
              </div>
            </div>
            {product.highlights.length > 0 && (
              <ul className="mt-6 space-y-3 border-t border-line pt-6">
                {product.highlights.map((h) => (
                  <li key={h} className="flex gap-3 text-sm text-soft">
                    <svg className="mt-0.5 h-4 w-4 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                    </svg>
                    {h}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="text-2xl font-bold tracking-tight">You may also like</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
