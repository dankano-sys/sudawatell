import Link from "next/link";
import { brands } from "@/lib/products";
import NewsletterForm from "@/components/newsletter-form";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex items-center gap-2 text-lg font-bold">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-sm text-white">
                S
              </span>
              SUDATELL<span className="text-accent">.</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              The smartest way to buy your next phone. Unlocked devices, fast shipping, and a 30-day
              money-back guarantee on every order.
            </p>
            <div className="mt-5 flex gap-3">
              {["X", "in", "▶"].map((s) => (
                <span
                  key={s}
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-line text-xs text-muted transition hover:border-accent hover:text-white"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-soft">Shop</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><Link href="/products" className="hover:text-white">All phones</Link></li>
              <li><Link href="/products?deals=1" className="hover:text-white">Deals</Link></li>
              <li><Link href="/products?new=1" className="hover:text-white">New arrivals</Link></li>
              <li><Link href="/products?type=accessories" className="hover:text-white">Accessories</Link></li>
              <li><Link href="/products?type=used" className="hover:text-white">Used phones</Link></li>
              {brands.slice(0, 4).map((brand) => (
                <li key={brand}>
                  <Link href={`/products?brand=${encodeURIComponent(brand)}`} className="hover:text-white">
                    {brand}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-soft">Support</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><Link href="/#why-sudatell" className="hover:text-white">Shipping & returns</Link></li>
              <li><Link href="/#why-sudatell" className="hover:text-white">Warranty</Link></li>
              <li><Link href="/#faq" className="hover:text-white">FAQ</Link></li>
              <li><Link href="/#faq" className="hover:text-white">Trade-in program</Link></li>
              <li><Link href="/#faq" className="hover:text-white">Contact us</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-widest text-soft">Stay in the loop</h3>
            <p className="mt-4 text-sm text-muted">Get launch news and exclusive offers.</p>
            <NewsletterForm />
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-line pt-6 text-xs text-muted sm:flex-row">
          <p>© {new Date().getFullYear()} Sudatell. Demo store — sample catalog and prices.</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <svg className="h-3.5 w-3.5 text-mint" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 12.75 2.25 2.25L15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
              Secure checkout
            </span>
            <span>·</span>
            <span>Free 2-day shipping</span>
            <span>·</span>
            <span>30-day returns</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
