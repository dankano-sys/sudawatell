"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/cart-context";
import { useAuth } from "@/components/auth-context";
import { getSupabase, saveOrder, notifyOrderEmail, isSupabaseConfigured } from "@/lib/supabase";
import { storagePrice, formatPrice } from "@/lib/products";
import { resolveProductById } from "@/lib/product-store";
import { asset } from "@/lib/paths";
import {
  EMPTY_CUSTOMER,
  infoFromLastOrder,
  infoFromUser,
  loadCustomerInfo,
  mergeInfo,
  saveCustomerInfo,
  type CustomerInfo,
} from "@/lib/customer-info";

const TAX_RATE = 0.075;

export default function CheckoutPage() {
  const { items, subtotal, discount, total, promo, clear } = useCart();
  const { user } = useAuth();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "delivery">("card");
  const [form, setForm] = useState<CustomerInfo>(EMPTY_CUSTOMER);
  const [prefilled, setPrefilled] = useState(false);
  const dirty = useRef<Set<string>>(new Set());

  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  const grandTotal = total + tax;

  // Prefill contact + shipping details: last order → profile → this browser.
  useEffect(() => {
    let cancelled = false;
    async function prefill() {
      let info: CustomerInfo = mergeInfo(EMPTY_CUSTOMER, loadCustomerInfo());
      if (user) {
        info = mergeInfo(info, infoFromUser(user));
        const supabase = getSupabase();
        if (supabase) {
          const { data } = await supabase
            .from("orders")
            .select(
              "customer_name, email, phone, address, city, state, zip, country"
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1);
          if (data?.[0]) info = mergeInfo(info, infoFromLastOrder(data[0] as never));
        }
      }
      if (cancelled) return;
      setForm((prev) => {
        // Only fill fields the customer hasn't typed into yet.
        const next = { ...prev };
        for (const key of Object.keys(next) as (keyof CustomerInfo)[]) {
          if (!dirty.current.has(key) && !prev[key] && info[key]) next[key] = info[key];
        }
        return next;
      });
      setPrefilled(true);
    }
    void prefill();
    return () => {
      cancelled = true;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function setField(key: keyof CustomerInfo, value: string) {
    dirty.current.add(key);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function placeOrder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (items.length === 0 || submitting) return;
    const info = form;
    if (!info.name || !info.email || !info.address) return;

    setSubmitting(true);
    setOrderError(null);
    const orderId = "SD-" + Date.now().toString(36).toUpperCase().slice(-6);

    try {
      // Persist the order to Supabase when configured (demo mode otherwise)
      const savedId = await saveOrder({
        order_code: orderId,
        user_id: user?.id ?? null,
        customer_name: info.name,
        email: info.email,
        phone: info.phone,
        address: info.address,
        city: info.city,
        state: info.state,
        zip: info.zip,
        country: info.country || "Nigeria",
        payment_method: paymentMethod,
        promo_code: promo || null,
        subtotal,
        discount,
        tax,
        total: grandTotal,
        items: items.map((item) => {
          const product = resolveProductById(item.productId);
          return {
            product_id: item.productId,
            name: product?.name ?? "Phone",
            storage: item.storage,
            color: item.color,
            qty: item.qty,
            unit_price: product ? storagePrice(product, item.storage) : 0,
          };
        }),
      });

      // Remember the details so the next checkout is already filled in.
      saveCustomerInfo({ ...info, country: info.country || "Nigeria" });
      if (user) {
        void getSupabase()?.auth.updateUser({
          data: {
            full_name: info.name,
            phone: info.phone,
            address: info.address,
            city: info.city,
            state: info.state,
            zip: info.zip,
            country: info.country,
          },
        });
      }

      // Customer receipt + admin alert (idempotent on the function side).
      if (savedId) {
        void notifyOrderEmail("INSERT", {
          id: savedId,
          order_code: orderId,
          user_id: user?.id ?? null,
          customer_name: info.name,
          email: info.email,
          phone: info.phone,
          address: info.address,
          city: info.city,
          state: info.state,
          zip: info.zip,
          country: info.country || "Nigeria",
          payment_method: paymentMethod,
          promo_code: promo || null,
          subtotal,
          discount,
          tax,
          total: grandTotal,
          status: "new",
        });
      }

      try {
        sessionStorage.setItem(
          `sudatell-order-${orderId}`,
          JSON.stringify({
            id: orderId,
            name: info.name,
            email: info.email,
            total: grandTotal,
            count: items.length,
            items: items.map((item) => ({
              name: resolveProductById(item.productId)?.name ?? "Phone",
              storage: item.storage,
              color: item.color,
              qty: item.qty,
            })),
          })
        );
      } catch {
        // storage unavailable
      }
      clear();
      router.push(`/checkout/success?order=${orderId}`);
    } catch {
      setOrderError(
        "We couldn't save your order. Please check your connection and try again."
      );
      setSubmitting(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-4 py-32 text-center sm:px-6">
        <h1 className="text-2xl font-bold">Nothing to check out</h1>
        <p className="max-w-sm text-sm text-muted">Your cart is empty. Add a phone first.</p>
        <Link href="/products" className="btn-primary rounded-full px-8 py-3 text-sm font-semibold">
          Shop phones
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Checkout</h1>
      <p className="mt-2 text-sm text-muted">
        Demo checkout — no real payment is processed and no card data is stored.
      </p>

      <form onSubmit={placeOrder} className="mt-10 grid gap-10 lg:grid-cols-[1fr_400px]">
        <div className="space-y-8">
          <section className="rounded-2xl border border-line bg-card p-6">
            <h2 className="font-semibold">1. Contact information</h2>
            {prefilled && (form.name || form.address) && (
              <p className="mt-2 text-xs text-mint">Details filled from your last order — edit anything that changed.</p>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-muted">Full name</span>
                <input
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                  required
                  placeholder="Ada Lovelace"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">Email</span>
                <input
                  value={form.email}
                  onChange={(e) => setField("email", e.target.value)}
                  type="email"
                  required
                  placeholder="you@email.com"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-muted">Phone</span>
                <input
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  type="tel"
                  required
                  placeholder="+234 801 234 5678"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-card p-6">
            <h2 className="font-semibold">2. Shipping address</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-muted">Street address</span>
                <input
                  value={form.address}
                  onChange={(e) => setField("address", e.target.value)}
                  required
                  placeholder="123 Marina Boulevard, Apt 4B"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">City</span>
                <input
                  value={form.city}
                  onChange={(e) => setField("city", e.target.value)}
                  required
                  placeholder="Lagos"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">State / region</span>
                <input
                  value={form.state}
                  onChange={(e) => setField("state", e.target.value)}
                  required
                  placeholder="Lagos State"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">ZIP / postal code</span>
                <input
                  value={form.zip}
                  onChange={(e) => setField("zip", e.target.value)}
                  required
                  placeholder="101001"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-muted">Country</span>
                <select
                  value={form.country}
                  onChange={(e) => setField("country", e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-card px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                >
                  {["Nigeria", "United States", "United Kingdom", "Ghana", "Kenya", "Singapore", "Canada"].map(
                    (country) => (
                      <option key={country}>{country}</option>
                    )
                  )}
                </select>
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-card p-6">
            <h2 className="font-semibold">3. Payment</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { id: "card" as const, label: "Credit / debit card", sub: "Visa, Mastercard, Amex" },
                { id: "delivery" as const, label: "Pay on delivery", sub: "Cash or card at your door" },
              ].map((method) => (
                <button
                  type="button"
                  key={method.id}
                  onClick={() => setPaymentMethod(method.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    paymentMethod === method.id
                      ? "border-accent bg-accent/10"
                      : "border-line bg-white/[0.02] hover:border-line-2"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      className={`grid h-4 w-4 place-items-center rounded-full border ${
                        paymentMethod === method.id ? "border-accent" : "border-muted"
                      }`}
                    >
                      {paymentMethod === method.id && <span className="h-2 w-2 rounded-full bg-accent" />}
                    </span>
                    {method.label}
                  </span>
                  <span className="mt-1 block text-xs text-muted">{method.sub}</span>
                </button>
              ))}
            </div>

            {paymentMethod === "card" && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-muted">Card number (demo)</span>
                  <input
                    name="card"
                    inputMode="numeric"
                    placeholder="4242 4242 4242 4242"
                    className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-muted">Expiry</span>
                  <input
                    name="expiry"
                    placeholder="MM / YY"
                    className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-muted">CVC</span>
                  <input
                    name="cvc"
                    inputMode="numeric"
                    placeholder="123"
                    className="mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
                  />
                </label>
              </div>
            )}
          </section>
        </div>

        <aside>
          <div className="sticky top-24 rounded-2xl border border-line bg-card p-6">
            <h2 className="font-semibold">Order summary</h2>
            <ul className="mt-4 divide-y divide-line">
              {items.map((item) => {
                const product = resolveProductById(item.productId);
                if (!product) return null;
                return (
                  <li key={`${item.productId}-${item.storage}-${item.color}`} className="flex items-center gap-3 py-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset(product.image)}
                      alt={product.name}
                      className="h-14 w-14 rounded-lg border border-line object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{product.name}</p>
                      <p className="text-xs text-muted">
                        {item.storage} · {item.color} · ×{item.qty}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">
                      {formatPrice(storagePrice(product, item.storage) * item.qty)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd>{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd className="text-mint">Free</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Discount ({promo})</dt>
                  <dd className="text-mint">−{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">VAT (7.5%)</dt>
                <dd>{formatPrice(tax)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-base">
                <dt className="font-semibold">Total</dt>
                <dd className="font-bold">{formatPrice(grandTotal)}</dd>
              </div>
            </dl>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary mt-6 w-full rounded-full py-3.5 text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Placing order…" : `Place order · ${formatPrice(grandTotal)}`}
            </button>
            {orderError && (
              <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {orderError}
              </p>
            )}
            <p className="mt-3 text-center text-xs text-muted">
              {isSupabaseConfigured
                ? "Your order is saved securely to our database. No real payment is processed."
                : "By placing an order you agree to our demo terms. No charge will be made."}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
