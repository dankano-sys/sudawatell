import Link from "next/link";
import { products, usedPhones, accessories, brands } from "@/lib/products";
import { asset } from "@/lib/paths";
import { DbGrid, DbHero } from "@/components/db-sections";
import WhatsAppChat from "@/components/whatsapp-chat";

const featured = products.filter((p) => p.featured);
const featuredIds = featured.slice(0, 4).map((p) => p.id);
const deals = products.filter((p) => p.oldPrice).slice(0, 3);
// The hero rotates ONLY phones tagged "hero" (sections) — featured no longer
// leaks in. Tag a phone in the admin inventory via "Hero carousel (homepage top)".
const heroPhones = products.filter((p) => p.sections?.includes("hero"));
const newest = products.filter((p) => p.isNew && !featuredIds.includes(p.id)).slice(0, 3);

const brandStyles: Record<string, string> = {
  Apple: "from-[#3a3a3c] to-[#1c1c1e]",
  Samsung: "from-[#1e3a8a] to-[#0b1020]",
  Google: "from-[#1f2937] to-[#0f172a]",
  Xiaomi: "from-[#f97316] to-[#7c2d12]",
  OnePlus: "from-[#dc2626] to-[#450a0a]",
  Nothing: "from-[#374151] to-[#111827]",
  Motorola: "from-[#2563eb] to-[#1e3a8a]",
  Sony: "from-[#111827] to-[#030712]",
};

export default function HomePage() {
  return (
    <div>
      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden">
        <div className="hero-grid absolute inset-0" />
        <div className="absolute left-1/2 top-[-20%] h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-accent/20 blur-[140px]" />
        <div className="absolute right-[-10%] top-[10%] h-[380px] w-[380px] rounded-full bg-accent-2/15 blur-[120px]" />

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:pb-28 lg:pt-24">
          <div className="fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-soft">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint" />
              New season · Up to ₦150,000 off flagship phones
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Your next phone,
              <br />
              <span className="text-gradient">without the wait.</span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted sm:text-lg">
              Shop the latest unlocked smartphones from the brands you love. Free 2-day shipping,
              a 1-year warranty and 30-day returns on every order.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/products" className="btn-primary rounded-full px-7 py-3 text-sm font-semibold">
                Shop phones
              </Link>
              <Link
                href="/products?deals=1"
                className="btn-ghost flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold"
              >
                Browse deals
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12l-7.5 7.5M21 12H3" />
                </svg>
              </Link>
            </div>

            <dl className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-line pt-8">
              {[
                ["48h", "Free delivery"],
                ["30", "Day returns"],
                ["1yr", "Warranty"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="text-2xl font-bold text-white">{value}</dt>
                  <dd className="mt-1 text-xs text-muted">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute inset-x-10 top-1/2 h-40 -translate-y-1/2 rounded-full bg-accent/25 blur-[90px]" />
            <DbHero staticPhones={heroPhones} />
          </div>
        </div>
      </section>

      {/* ============ BRAND MARQUEE ============ */}
      <section className="border-y border-line bg-surface/60 py-6">
        <div className="relative overflow-hidden">
          <div className="marquee flex w-max items-center gap-14 px-7">
            {[...brands, ...brands].map((brand, i) => (
              <span
                key={`${brand}-${i}`}
                className="whitespace-nowrap text-lg font-semibold tracking-widest text-muted/70"
              >
                {brand.toUpperCase()}
              </span>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-ink to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-ink to-transparent" />
        </div>
      </section>

      {/* ============ FEATURED ============ */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Hand-picked</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Featured this week</h2>
          </div>
          <Link href="/products" className="text-sm font-medium text-soft hover:text-accent">
            View all phones →
          </Link>
        </div>
        <div className="mt-10">
          <DbGrid
            section="featured"
            staticItems={featured.slice(0, 4)}
            limit={8}
            gridClass="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
          />
        </div>
      </section>

      {/* ============ PROMO BANNER ============ */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="card-glow relative overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-[#141b3a] via-[#12121c] to-[#1a1030] px-6 py-12 sm:px-12">
          <div className="absolute -right-20 -top-24 h-80 w-80 rounded-full bg-accent/20 blur-[100px]" />
          <div className="absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-accent-2/15 blur-[100px]" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_auto]">
            <div>
              <span className="rounded-full bg-mint/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-mint">
                Limited-time trade-in
              </span>
              <h2 className="mt-4 max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">
                Trade in your old phone. Save up to <span className="text-mint">₦450,000</span>.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                Get an instant credit toward any new device. Any brand, any condition — we handle the
                data wipe and recycling for you.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/products" className="btn-primary rounded-full px-6 py-2.5 text-sm font-semibold">
                  Upgrade now
                </Link>
                <Link href="/#faq" className="btn-ghost rounded-full px-6 py-2.5 text-sm font-semibold">
                  How it works
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {deals.map((product) => (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  className="group relative w-28 overflow-hidden rounded-2xl border border-line bg-white/[0.03] sm:w-32"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset(product.image)}
                    alt={product.name}
                    className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-mint backdrop-blur">
                    −{Math.round((1 - product.price / (product.oldPrice || product.price)) * 100)}%
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ============ SHOP BY BRAND ============ */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Top brands</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Shop by brand</h2>
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {brands.map((brand) => (
            <Link
              key={brand}
              href={`/products?brand=${encodeURIComponent(brand)}`}
              className={`group flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-gradient-to-b p-6 transition duration-300 hover:-translate-y-1 hover:border-line-2 ${
                brandStyles[brand] || "from-card to-surface"
              }`}
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-lg font-bold backdrop-blur">
                {brand[0]}
              </span>
              <span className="text-sm font-medium text-soft group-hover:text-white">{brand}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ============ NEW ARRIVALS ============ */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Just landed</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">New arrivals</h2>
          </div>
          <Link href="/products?new=1" className="text-sm font-medium text-soft hover:text-accent">
            See all new →
          </Link>
        </div>
        <div className="mt-10">
          <DbGrid
            section="new"
            staticItems={newest}
            limit={6}
            gridClass="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          />
        </div>
      </section>

      {/* ============ ACCESSORIES ============ */}
      <section className="border-y border-line bg-surface/60">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Complete the setup</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Accessories</h2>
              <p className="mt-3 max-w-xl text-sm text-muted">
                Chargers, cables, earbuds and cases that pair perfectly with your new phone.
              </p>
            </div>
            <Link href="/products?type=accessories" className="text-sm font-medium text-soft hover:text-accent">
              View all accessories →
            </Link>
          </div>
          <div className="mt-10">
            <DbGrid
              section="accessories"
              staticItems={accessories}
              gridClass="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            />
          </div>
        </div>
      </section>

      {/* ============ USED PHONES ============ */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Certified pre-owned</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Used phones, like new</h2>
            <p className="mt-3 max-w-xl text-sm text-muted">
              Fully tested pre-owned devices with up to 30% savings, a 6-month warranty and the same
              30-day returns as new.
            </p>
          </div>
          <Link href="/products?type=used" className="text-sm font-medium text-soft hover:text-accent">
            View all used phones →
          </Link>
        </div>
        <div className="mt-10">
          <DbGrid
            section="used"
            staticItems={usedPhones}
            limit={8}
            gridClass="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
          />
        </div>
      </section>

      {/* ============ WHY SUDATELL ============ */}
      <section id="why-sudatell" className="border-y border-line bg-surface/60">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Why Sudatell</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Buying a phone should feel this easy
            </h2>
            <p className="mt-4 text-muted">
              Every device we sell is unlocked, tested and backed by real human support.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Fully unlocked",
                text: "Works with any carrier worldwide. No contracts, no hidden activation fees.",
                icon: (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
                ),
              },
              {
                title: "Free 2-day shipping",
                text: "Every order ships free and arrives in two business days, tracked door to door.",
                icon: (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0 3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 3.213 3.213 0 0 0-3.213-2.13H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
                ),
              },
              {
                title: "1-year warranty",
                text: "Every phone is covered for 12 months. If something goes wrong, we fix or replace it.",
                icon: (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-2.254-8.25-3.25Z" />
                ),
              },
              {
                title: "30-day returns",
                text: "Not in love? Send it back within 30 days for a full refund — no restocking fees.",
                icon: (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                ),
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-line bg-card p-6 transition hover:border-accent/40"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/10 text-accent transition group-hover:bg-accent/20">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                    {feature.icon}
                  </svg>
                </span>
                <h3 className="mt-4 font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ TESTIMONIALS ============ */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Reviews</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Loved by 40,000+ customers</h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {[
            {
              quote:
                "Ordered a Galaxy S25 Ultra on a Tuesday, it arrived Thursday morning in perfect condition. The trade-in credit was applied instantly — easiest phone purchase I have ever made.",
              name: "Amara Okafor",
              role: "Lagos, NG",
              rating: 5,
            },
            {
              quote:
                "The product photos matched exactly what showed up. I appreciated that the site is honest about storage variants and colors — no surprise substitutions at checkout.",
              name: "Daniel Reyes",
              role: "Austin, US",
              rating: 5,
            },
            {
              quote:
                "Returned a Pixel 9a because I wanted the Pro instead. Refund hit my account in four days. Support replied in under an hour on a Sunday.",
              name: "Mei Lin Tan",
              role: "Singapore",
              rating: 5,
            },
          ].map((review) => (
            <figure
              key={review.name}
              className="flex flex-col rounded-2xl border border-line bg-card p-6"
            >
              <div className="flex gap-0.5 text-amber-400">
                {Array.from({ length: review.rating }).map((_, i) => (
                  <svg key={i} className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.29 3.96a1 1 0 0 0 .95.69h4.16c.97 0 1.37 1.24.59 1.81l-3.37 2.45a1 1 0 0 0-.36 1.12l1.28 3.95c.3.92-.75 1.69-1.54 1.12l-3.36-2.45a1 1 0 0 0-1.18 0l-3.36 2.45c-.79.57-1.84-.2-1.54-1.12l1.28-3.95a1 1 0 0 0-.36-1.12L2.06 9.39c-.78-.57-.38-1.81.59-1.81h4.16a1 1 0 0 0 .95-.69l1.29-3.96Z" />
                  </svg>
                ))}
              </div>
              <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-soft">
                “{review.quote}”
              </blockquote>
              <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-accent/30 to-accent-2/30 text-sm font-semibold">
                  {review.name[0]}
                </span>
                <div>
                  <p className="text-sm font-semibold">{review.name}</p>
                  <p className="text-xs text-muted">{review.role}</p>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ============ FAQ ============ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-24 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">FAQ</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Questions, answered</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {[
            {
              q: "Are the phones brand new and unlocked?",
              a: "Yes. Every device on Sudatell is brand new, sealed and factory unlocked, so it works with any carrier that supports the phone's network bands. No contracts or activation fees.",
            },
            {
              q: "How fast is shipping?",
              a: "Orders placed before 2pm local time ship the same business day and arrive within 2 business days in most regions. You receive a tracking link as soon as your order leaves our warehouse.",
            },
            {
              q: "What does the 1-year warranty cover?",
              a: "The warranty covers manufacturing defects for 12 months from delivery: screen, battery, camera, charging port and board-level faults. Accidental damage is not covered, but we offer affordable repair quotes.",
            },
            {
              q: "Can I return a phone if I change my mind?",
              a: "Absolutely. You have 30 days from delivery to return any phone in its original condition for a full refund. Returns are free, and there are no restocking fees.",
            },
            {
              q: "How does trade-in work?",
              a: "At checkout, choose Trade-in, tell us your current model and condition, and we apply an instant discount. We send a prepaid label; once your old phone arrives, we wipe and recycle it.",
            },
          ].map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {item.q}
                <span className="text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
