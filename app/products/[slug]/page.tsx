import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, catalog, formatPrice } from "@/lib/products";
import ProductDetail from "@/components/product-detail";
import ProductCard from "@/components/product-card";

export function generateStaticParams() {
  return catalog.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) return { title: "Phone not found — Sudatell" };
  return {
    title: `${product.name} — ${formatPrice(product.price)} | Sudatell`,
    description: product.description,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = getProduct(slug);
  if (!product) notFound();

  const related = catalog
    .filter((p) => p.id !== product.id && p.brand === product.brand)
    .slice(0, 3);
  const fallbackRelated = catalog
    .filter((p) => p.id !== product.id && p.brand !== product.brand)
    .slice(0, 3);
  const relatedList = related.length >= 3 ? related : [...related, ...fallbackRelated].slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav className="mb-6 flex items-center gap-2 text-xs text-muted">
        <Link href="/" className="hover:text-soft">Home</Link>
        <span>/</span>
        <Link href="/products" className="hover:text-soft">Phones</Link>
        <span>/</span>
        <Link href={`/products?brand=${encodeURIComponent(product.brand)}`} className="hover:text-soft">
          {product.brand}
        </Link>
        <span>/</span>
        <span className="text-soft">{product.name}</span>
      </nav>

      <ProductDetail product={product} />

      <div className="mt-16 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">About this {product.category === "accessory" ? "accessory" : "phone"}</h2>
          <p className="mt-4 leading-relaxed text-soft">{product.description}</p>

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
                    ].map(([label, value], i) => (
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

        <section id="reviews">
          <h2 className="text-xl font-semibold">Customer reviews</h2>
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
                  Based on {product.reviews.toLocaleString()} verified purchases
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-5 border-t border-line pt-6">
              {[
                {
                  name: "Verified buyer",
                  date: "2 weeks ago",
                  title: "Exactly as described",
                  text: "Phone arrived sealed with the correct storage and color. Setup took five minutes and it works perfectly on my carrier.",
                },
                {
                  name: "Verified buyer",
                  date: "1 month ago",
                  title: "Fast delivery, great price",
                  text: "Shipping was quick and the packaging was solid. The price beat every local store I checked.",
                },
                {
                  name: "Verified buyer",
                  date: "2 months ago",
                  title: "Battery life is impressive",
                  text: "Easily lasts a full day of heavy use. The display is bright enough to read outdoors without issues.",
                },
              ].map((review) => (
                <article key={review.title} className="text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{review.name}</span>
                    <span className="text-xs text-muted">{review.date}</span>
                  </div>
                  <p className="mt-1 font-medium">{review.title}</p>
                  <p className="mt-1 leading-relaxed text-muted">{review.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>

      {relatedList.length > 0 && (
        <section className="mt-20">
          <h2 className="text-2xl font-bold tracking-tight">You may also like</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {relatedList.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
